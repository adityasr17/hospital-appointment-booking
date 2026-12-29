const mongoose = require("mongoose");
const Appointment = require("../models/Appointment");
const { checkId, checkDate, check, today, time } = require("../utils/clinic");

async function list(req, res, date) {
  const filter = { doctorId: req.user.id };
  if (date) filter.date = date;
  res.json(
    await Appointment.find(filter)
      .populate("patientId", "name email")
      .sort(date ? { slotTime: 1 } : { date: -1, slotTime: 1 }),
  );
}
exports.getDoctorAppointments = (req, res) => list(req, res);
exports.getDoctorScheduleByDate = (req, res) => {
  checkDate(req.query.date);
  return list(req, res, req.query.date);
};
exports.getDoctorRevenue = async (req, res) => {
  const [result] = await Appointment.aggregate([
    {
      $match: {
        doctorId: new mongoose.Types.ObjectId(req.user.id),
        paymentStatus: "Paid",
      },
    },
    { $group: { _id: null, totalRevenue: { $sum: "$amount" } } },
  ]);
  res.json(result || { totalRevenue: 0 });
};

function update(status) {
  return async (req, res) => {
    checkId(req.body.appointmentId);
    const filter = {
      _id: req.body.appointmentId,
      doctorId: req.user.id,
      status: "Booked",
      $or: [
        { date: { $lt: today() } },
        { date: today(), slotTime: { $lte: time() } },
      ],
    };
    if (status === "Completed") filter.paymentStatus = "Paid";
    const appointment = await Appointment.findOneAndUpdate(
      filter,
      { status },
      { returnDocument: "after" },
    );
    check(
      appointment,
      "Check the appointment time, payment and current status.",
      409,
    );
    res.json({ message: "Appointment updated.", appointment });
  };
}
exports.completeAppointment = update("Completed");
exports.markNoShow = update("No Show");
exports.collect = async (req, res) => {
  checkId(req.body.appointmentId);
  const appointment = await Appointment.findOneAndUpdate(
    {
      _id: req.body.appointmentId,
      doctorId: req.user.id,
      status: "Booked",
      paymentMethod: "clinic",
      paymentStatus: "Pending",
    },
    { paymentStatus: "Paid" },
    { returnDocument: "after" },
  );
  check(appointment, "No clinic payment due.", 409);
  res.json({ message: "Payment recorded.", appointment });
};
