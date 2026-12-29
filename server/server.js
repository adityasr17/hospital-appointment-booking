const path = require("node:path");
require("dotenv").config({ path: path.join(__dirname, ".env"), quiet: true });
const fs = require("node:fs");
const http = require("node:http");
const express = require("express");
const helmet = require("helmet");
const mongoose = require("mongoose");
const { Server } = require("socket.io");
const connectDB = require("./config/db");
const razorpay = require("./config/razorpay");

const app = express();
const server = http.createServer(app);
const io = new Server(server);
app.set("io", io);
if (process.env.RENDER === "true") app.set("trust proxy", 1);

app.use(
  helmet({
    crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
    contentSecurityPolicy: {
      directives: {
        "script-src": ["'self'", "https://checkout.razorpay.com"],
        "frame-src": [
          "'self'",
          "https://*.razorpay.com",
          "https://*.razorpay.in",
        ],
        "connect-src": [
          "'self'",
          "https://*.razorpay.com",
          "https://*.razorpay.in",
        ],
        "img-src": ["'self'", "data:", "https://*.razorpay.com"],
        "upgrade-insecure-requests": process.env.RENDER ? [] : null,
      },
    },
  }),
);
app.use(express.json({ limit: "16kb" }));
app.use("/api", (req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (
    req.method === "POST" &&
    (!req.body || typeof req.body !== "object" || Array.isArray(req.body))
  )
    return res
      .status(400)
      .json({ message: "A JSON request body is required." });
  next();
});
app.get("/api/health", (req, res) => {
  const ready = mongoose.connection.readyState === 1;
  res.status(ready ? 200 : 503).json({ status: ready ? "ok" : "unavailable" });
});
app.get("/api/config", (req, res) =>
  res.json({ onlinePayment: Boolean(razorpay) }),
);
app.use("/api/auth", require("./routes/authRoutes"));
app.use("/api/availability", require("./routes/availabilityRoutes"));
app.use("/api/payment", require("./routes/paymentRoutes"));
app.use("/api/admin", require("./routes/adminRoutes"));
app.use("/api/doctor", require("./routes/doctorRoutes"));
app.use("/api/patient", require("./routes/patientRoutes"));
app.use("/api", (req, res) =>
  res.status(404).json({ message: "API route not found." }),
);

const build = path.resolve(__dirname, "../client/build");
const index = path.join(build, "index.html");
app.use(express.static(build));
app.get("/{*path}", (req, res, next) => {
  if (!req.accepts("html") || path.extname(req.path) || !fs.existsSync(index))
    return next();
  res.sendFile(index);
});
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err.code === 11000)
    return res.status(409).json({
      message: err.keyPattern?.email
        ? "An account already uses that email."
        : "This doctor already has a schedule on that date.",
    });
  if (err.public) return res.status(err.status).json({ message: err.message });
  if (
    err.type === "entity.parse.failed" ||
    err.name === "CastError" ||
    err.name === "ValidationError"
  )
    return res
      .status(400)
      .json({ message: "Please check the information you entered." });
  console.error(
    "Request failed:",
    req.method,
    req.baseUrl,
    err.name || "Error",
    err.code || err.statusCode || 500,
  );
  res
    .status(500)
    .json({ message: "Unable to complete your request. Please try again." });
});

async function start(
  port = Number(process.env.PORT || 5000),
  host = "0.0.0.0",
) {
  if (process.env.RENDER && !fs.existsSync(index))
    throw Error("Frontend build missing.");
  await connectDB();
  await Promise.all(
    Object.values(mongoose.models).map((model) => model.init()),
  );
  await new Promise((resolve, reject) =>
    server.once("error", reject).listen(port, host, resolve),
  );
  return server.address().port;
}
async function stop() {
  await io.close();
  await mongoose.disconnect();
}
if (require.main === module) {
  start()
    .then((port) => console.log("MedBook listening on port", port))
    .catch((err) => {
      console.error(
        "Startup failed:",
        err.name === "Error" &&
          /^(Set MONGO_URI|Booking transactions|Frontend build)/.test(
            err.message,
          )
          ? err.message
          : err.name,
        err.code || "",
        "Check database access and server settings.",
      );
      process.exit(1);
    });
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
}
module.exports = { start, stop };
