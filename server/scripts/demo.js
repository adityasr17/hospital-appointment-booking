// Standalone, loopback-only demo. Never connect to the configured application database.
const { MongoMemoryReplSet } = require("mongodb-memory-server-core");
const { randomBytes } = require("node:crypto");
const bcrypt = require("bcryptjs");
const User = require("../models/User");
const Availability = require("../models/Availability");
const generateSlots = require("../utils/slotGenerator");
const { today } = require("../utils/clinic");

async function run() {
  const db = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.MONGO_URI = db.getUri("demo");
  process.env.JWT_SECRET = randomBytes(32).toString("hex");
  process.env.RAZORPAY_KEY_ID = "";
  process.env.RAZORPAY_KEY_SECRET = "";
  const { start, stop } = require("../server");
  const port = await start(Number(process.env.DEMO_PORT || 5000), "127.0.0.1");
  const password = randomBytes(12).toString("base64url");
  const digest = await bcrypt.hash(password, 10);
  const accounts = [
    ["patient", "Alex Patel"],
    ["admin", "Asha Rao"],
    ["doctor", "Dr. Mira Shah", "General medicine", 500],
    ["doctor", "Dr. Arjun Mehta", "Cardiology", 800],
    ["doctor", "Dr. Priya Kapoor", "Dermatology", 600],
    ["doctor", "Dr. Kabir Singh", "Orthopedics", 700],
  ];
  for (const [
    i,
    [role, name, specialization, consultationFee],
  ] of accounts.entries()) {
    const email = role + (i > 2 ? i : "") + "@example.test";
    const user = await User.create({
      name,
      email,
      password: digest,
      role,
      specialization,
      consultationFee,
    });
    if (role === "doctor") {
      for (let j = 0; j < 7; j++) {
        const date = new Date(Date.parse(today()) + j * 86400000)
          .toISOString()
          .slice(0, 10);
        await Availability.create({
          doctorId: user.id,
          date,
          slots: generateSlots("09:00", "18:00", "13:00", "14:00"),
        });
      }
    }
  }
  console.log("Local demo: http://127.0.0.1:" + port);
  console.log(
    "Use patient@example.test, doctor@example.test or admin@example.test",
  );
  console.log("Temporary demo password: " + password);
  async function close() {
    await stop();
    await db.stop();
  }
  process.on("message", (msg) => {
    if (msg === "stop") close().then(() => process.exit(0));
  });
  process.once("SIGINT", close);
  process.once("SIGTERM", close);
}
run().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
