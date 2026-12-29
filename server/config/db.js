const mongoose = require("mongoose");

module.exports = async function connectDB() {
  if (!process.env.MONGO_URI || !process.env.JWT_SECRET) {
    throw new Error(
      "Set MONGO_URI and JWT_SECRET in server/.env or the hosting environment.",
    );
  }
  await mongoose.connect(process.env.MONGO_URI, {
    serverSelectionTimeoutMS: 15000,
  });
  const topology = await mongoose.connection.db.admin().command({ hello: 1 });
  if (!topology.setName && topology.msg !== "isdbgrid") {
    throw new Error(
      "Booking transactions require MongoDB Atlas or a replica set. Try npm run demo locally.",
    );
  }
};
