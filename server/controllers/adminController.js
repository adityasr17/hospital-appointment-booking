const Appointment = require("../models/Appointment");
const User = require("../models/User");
const { check, checkAccount } = require("../utils/clinic");
const bcrypt = require("bcryptjs");
const { createAvailability } = require("./availabilityController");

// 1️⃣ Total Revenue
exports.getTotalRevenue = async (req, res) => {
  const result = await Appointment.aggregate([
    { $match: { paymentStatus: "Paid" } },
    {
      $group: {
        _id: null,
        totalRevenue: { $sum: "$amount" },
      },
    },
  ]);

  res.json(result[0] || { totalRevenue: 0 });
};

// 2️⃣ Paid vs Pending
exports.getPaymentStats = async (req, res) => {
  const result = await Appointment.aggregate([
    {
      $group: {
        _id: "$paymentStatus",
        count: { $sum: 1 },
      },
    },
  ]);

  res.json(result);
};

// 3️⃣ Monthly Revenue
exports.getMonthlyRevenue = async (req, res) => {
  const result = await Appointment.aggregate([
    { $match: { paymentStatus: "Paid" } },
    {
      $group: {
        _id: {
          $dateToString: {
            format: "%Y-%m",
            date: "$createdAt",
            timezone: "Asia/Kolkata",
          },
        },
        totalRevenue: { $sum: "$amount" },
      },
    },
    { $sort: { _id: 1 } },
  ]);

  res.json(result);
};

// 4️⃣ Top 5 Most Booked Doctors
exports.getTopDoctors = async (req, res) => {
  const result = await Appointment.aggregate([
    {
      $group: {
        _id: "$doctorId",
        totalAppointments: { $sum: 1 },
      },
    },
    { $sort: { totalAppointments: -1 } },
    { $limit: 5 },
    {
      $lookup: {
        from: "users",
        localField: "_id",
        foreignField: "_id",
        as: "doctor",
      },
    },
    { $unwind: "$doctor" },
    {
      $project: {
        _id: 1,
        totalAppointments: 1,
        doctorName: "$doctor.name",
        specialization: "$doctor.specialization",
      },
    },
  ]);

  res.json(result);
};

// 5️⃣ User Growth Over Time (monthly patient registrations)
exports.getUserGrowth = async (req, res) => {
  const result = await User.aggregate([
    { $match: { role: "patient", createdAt: { $type: "date" } } },
    {
      $group: {
        _id: {
          year: { $year: "$createdAt" },
          month: { $month: "$createdAt" },
        },
        count: { $sum: 1 },
      },
    },
    { $sort: { "_id.year": 1, "_id.month": 1 } },
  ]);

  res.json(result);
};

// 6️⃣ Get All Appointments (with patient & doctor names)
exports.getAllAppointments = async (req, res) => {
  const appointments = await Appointment.find()
    .populate("patientId", "name email")
    .populate("doctorId", "name specialization")
    .sort({ createdAt: -1 });

  res.json(appointments);
};

// 5️⃣ Register a new doctor (admin only)
exports.registerDoctor = async (req, res) => {
  checkAccount(req.body);
  const name = req.body.name.trim(),
    email = req.body.email.trim().toLowerCase();
  const { password, specialization, consultationFee } = req.body;
  check(
    typeof specialization === "string" && specialization.trim(),
    "Enter a specialty.",
  );
  check(
    Number.isSafeInteger(consultationFee) &&
      consultationFee >= 0 &&
      consultationFee <= 100000,
    "Enter a valid fee in whole rupees.",
  );
  const existingUser = await User.findOne({ email });
  if (existingUser) {
    return res
      .status(400)
      .json({ message: "A user with this email already exists" });
  }

  const hashedPassword = await bcrypt.hash(password, 12);

  const doctor = await User.create({
    name,
    email,
    password: hashedPassword,
    role: "doctor",
    specialization,
    consultationFee,
  });

  res.status(201).json({
    message: "Doctor registered successfully",
    doctor: {
      _id: doctor._id,
      name: doctor.name,
      email: doctor.email,
      specialization: doctor.specialization,
      consultationFee: doctor.consultationFee,
    },
  });
};

exports.adminCreateAvailability = createAvailability;
