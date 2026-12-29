const mongoose = require("mongoose");
const Appointment = require("../models/Appointment");
const { check, checkId, checkFuture, today, time } = require("../utils/clinic");
const { free, claim, notify } = require("../utils/slotLocks");

function list(upcoming) {
  return async (req, res) => {
    const day = today(),
      clock = time();
    const future = {
      status: "Booked",
      $or: [{ date: { $gt: day } }, { date: day, slotTime: { $gt: clock } }],
    };
    const direction = upcoming ? 1 : -1;
    res.json(
      await Appointment.find({
        patientId: req.user.id,
        ...(upcoming ? future : { $nor: [future] }),
      })
        .populate("doctorId", "name specialization consultationFee")
        .sort({ date: direction, slotTime: direction }),
    );
  };
}
exports.getUpcomingAppointments = list(true);
exports.getPastAppointments = list(false);

exports.getInvoice = async (req, res) => {
  checkId(req.params.appointmentId);
  const a = await Appointment.findOne({
    _id: req.params.appointmentId,
    patientId: req.user.id,
    paymentStatus: "Paid",
  })
    .populate("doctorId", "name specialization")
    .populate("patientId", "name email");
  check(a, "Paid invoice not found.", 404);
  res.json({
    invoiceId: "INV-" + a.id.slice(-8).toUpperCase(),
    patientName: a.patientId?.name,
    patientEmail: a.patientId?.email,
    doctorName: a.doctorId?.name,
    specialization: a.doctorId?.specialization,
    date: a.date,
    slotTime: a.slotTime,
    amount: a.amount,
    paymentStatus: a.paymentStatus,
    status: a.status,
    createdAt: a.createdAt,
  });
};

exports.rescheduleAppointment = async (req, res) => {
  const { appointmentId, newDate: date, newSlotTime: slotTime } = req.body;
  checkId(appointmentId);
  checkFuture({ date, slotTime });
  const patientId = req.user.id;
  const { previous, appointment } = await mongoose.connection.transaction(
    async (session) => {
      const appt = await Appointment.findOne({
        _id: appointmentId,
        patientId,
        status: "Booked",
      }).session(session);
      check(appt, "This appointment cannot be rescheduled.", 409);
      checkFuture(appt);
      const previous = {
        doctorId: appt.doctorId,
        date: appt.date,
        slotTime: appt.slotTime,
      };
      await claim(
        { doctorId: appt.doctorId, date, slotTime },
        patientId,
        session,
      );
      await free(previous, session);
      appt.date = date;
      appt.slotTime = slotTime;
      return { previous, appointment: await appt.save({ session }) };
    },
  );
  notify(req, previous);
  notify(req, appointment);
  res.json({ message: "Appointment rescheduled.", appointment });
};
