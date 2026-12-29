const mongoose = require("mongoose");
const Availability = require("../models/Availability");
const Appointment = require("../models/Appointment");
const User = require("../models/User");
const generateSlots = require("../utils/slotGenerator");
const { claim, free, notify } = require("../utils/slotLocks");
const {
  check,
  checkDate,
  checkId,
  checkFuture,
  today,
  time,
} = require("../utils/clinic");
const razorpay = require("../config/razorpay");

exports.createAvailability = async (req, res) => {
  const { date, startTime, endTime, breakStart, breakEnd } = req.body;
  const doctorId = req.user.role === "admin" ? req.body.doctorId : req.user.id;
  checkId(doctorId);
  checkDate(date);
  check(date >= today(), "Choose today or a future date.");
  check(
    await User.exists({ _id: doctorId, role: "doctor" }),
    "Doctor not found.",
    404,
  );
  const slots = generateSlots(startTime, endTime, breakStart, breakEnd).filter(
    (s) => date > today() || s.time > time(),
  );
  check(slots.length, "Choose hours with future appointments.");
  const availability = await Availability.create({ doctorId, date, slots });
  notify(req, availability);
  res
    .status(201)
    .json({
      message: slots.length + " appointment times published.",
      availability,
    });
};

exports.getAvailability = async (req, res) => {
  const { doctorId, date } = req.params;
  checkId(doctorId);
  checkDate(date);
  const schedule = await Availability.findOne({ doctorId, date }).lean();
  const slots = (schedule?.slots || []).filter(
    (s) =>
      !s.isBooked &&
      (date > today() || (date === today() && s.time > time())) &&
      !(s.holdUntil > new Date()),
  );
  res.json(slots.map(({ time }) => ({ time })));
};

exports.nextDate = async (req, res) => {
  const { doctorId, date } = req.params;
  checkId(doctorId);
  checkDate(date);
  const next = await Availability.findOne({
    doctorId,
    date: { $gt: date, $gte: today() },
    slots: {
      $elemMatch: {
        isBooked: false,
        $or: [{ heldBy: null }, { holdUntil: { $lte: new Date() } }],
      },
    },
  })
    .select("date")
    .sort({ date: 1 });
  res.json({ date: next?.date || null });
};

exports.bookAppointment = async (req, res) => {
  const { doctorId, date, slotTime } = req.body;
  checkId(doctorId);
  checkFuture(req.body);
  const patientId = req.user.id;
  const doctor = await User.findOne({ _id: doctorId, role: "doctor" });
  check(doctor, "Doctor not found.", 404);
  const amount = doctor.consultationFee ?? 500;
  const paymentMethod = razorpay && amount > 0 ? "online" : "clinic";
  const appointment = await mongoose.connection.transaction(async (session) => {
    await claim(req.body, patientId, session);
    return new Appointment({
      patientId,
      doctorId,
      date,
      slotTime,
      amount,
      paymentMethod,
      paymentStatus: amount === 0 ? "Paid" : "Pending",
    }).save({ session });
  });
  notify(req, appointment);
  res.status(201).json({ message: "Appointment booked.", appointment });
};

// The status transition and release must succeed together. A stale request can
// never free a different patient's subsequent booking.
exports.cancel = async (req, res, revert = false) => {
  const { appointmentId } = req.body;
  checkId(appointmentId);
  const filter = {
    _id: appointmentId,
    patientId: req.user.id,
    status: "Booked",
  };
  if (revert)
    Object.assign(filter, {
      paymentStatus: "Pending",
      paymentMethod: "online",
    });
  const previous = await mongoose.connection.transaction(async (session) => {
    const appt = revert
      ? await Appointment.findOneAndDelete(filter, { session })
      : await Appointment.findOneAndUpdate(
          filter,
          { status: "Cancelled" },
          { session },
        );
    check(appt, "This appointment cannot be cancelled.", 409);
    if (!revert) checkFuture(appt);
    await free(appt, session);
    return appt;
  });
  notify(req, previous);
  res.json({
    message:
      previous.paymentStatus === "Paid" && previous.amount > 0
        ? "Appointment cancelled. Contact reception about your refund."
        : "Appointment cancelled.",
  });
};
exports.cancelAppointment = (req, res) => exports.cancel(req, res);
