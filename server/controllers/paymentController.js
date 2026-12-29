const crypto = require("crypto");
const razorpay = require("../config/razorpay");
const Appointment = require("../models/Appointment");
const { check, checkId, checkFuture } = require("../utils/clinic");
const { cancel } = require("./availabilityController");

const criteria = (req) => {
  check(razorpay, "Online payments are unavailable.", 503);
  checkId(req.body.appointmentId);
  return {
    _id: req.body.appointmentId,
    patientId: req.user.id,
    status: "Booked",
    paymentMethod: "online",
  };
};

exports.createOrder = async (req, res) => {
  const filter = { ...criteria(req), paymentStatus: "Pending" };
  const appointment = await Appointment.findOne(filter);
  check(appointment, "No unpaid appointment found.", 404);
  checkFuture(appointment);
  const options = {
    amount: Math.round(appointment.amount * 100),
    currency: "INR",
    receipt: appointment.id,
  };
  let id = appointment.razorpayOrderId;
  if (!id) {
    const order = await razorpay.orders.create(options);
    const saved = await Appointment.findOneAndUpdate(
      { ...filter, razorpayOrderId: null },
      { razorpayOrderId: order.id },
      { returnDocument: "after" },
    );
    check(saved, "Checkout already started or booking changed.", 409);
    id = saved.razorpayOrderId;
  }
  res.json({ id, ...options, key: process.env.RAZORPAY_KEY_ID });
};

exports.verifyPayment = async (req, res) => {
  const filter = criteria(req);
  const {
    razorpay_order_id: order,
    razorpay_payment_id: payment,
    razorpay_signature: signature,
  } = req.body;
  check(
    typeof order === "string" &&
      order &&
      typeof payment === "string" &&
      payment &&
      typeof signature === "string" &&
      /^[a-f0-9]{64}$/.test(signature),
    "Invalid payment details.",
  );
  const appointment = await Appointment.findOne({
    ...filter,
    razorpayOrderId: order,
  });
  check(appointment, "Order does not match this appointment.", 409);
  const expected = crypto
    .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
    .update(order + "|" + payment)
    .digest();
  check(
    crypto.timingSafeEqual(expected, Buffer.from(signature, "hex")),
    "Invalid payment signature.",
  );
  const details = await razorpay.payments.fetch(payment);
  await confirm(filter, appointment, details);
  res.json({ message: "Payment verified." });
};

async function confirm(filter, appointment, details) {
  check(
    details.status === "captured" &&
      details.order_id === appointment.razorpayOrderId &&
      details.amount === Math.round(appointment.amount * 100) &&
      details.currency === "INR",
    "The payment has not been confirmed. Check payment status before trying again.",
    409,
  );
  const updated = await Appointment.updateOne(
    {
      ...filter,
      razorpayOrderId: details.order_id,
      $or: [{ paymentStatus: "Pending" }, { razorpayPaymentId: details.id }],
    },
    { paymentStatus: "Paid", razorpayPaymentId: details.id },
  );
  check(
    updated.matchedCount,
    "Booking changed. Contact reception with your payment reference.",
    409,
  );
}

// Recovery if checkout succeeded but the tab closed before the callback.
exports.reconcile = async (req, res) => {
  const filter = criteria(req);
  const appointment = await Appointment.findOne(filter);
  check(
    appointment?.razorpayOrderId,
    "No online order found. Contact reception for help.",
    404,
  );
  const payments = await razorpay.orders.fetchPayments(
    appointment.razorpayOrderId,
  );
  const captured = payments.items.find((p) => p.status === "captured");
  check(
    captured,
    "No confirmed payment yet. If you paid, check again later or contact reception.",
    409,
  );
  await confirm(filter, appointment, captured);
  res.json({ message: "Payment confirmed." });
};
exports.revertBooking = (req, res) => cancel(req, res, true);
