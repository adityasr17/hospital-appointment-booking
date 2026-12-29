const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { MongoMemoryReplSet } = require("mongodb-memory-server-core");
const jwt = require("jsonwebtoken");
const generateSlots = require("../utils/slotGenerator");
const { checkDate, today } = require("../utils/clinic");
const User = require("../models/User");
const Appointment = require("../models/Appointment");
const { io } = require("socket.io-client");
const { once } = require("node:events");

test("schedule validation and partial break overlap", () => {
  assert.throws(() => checkDate("2026-02-29"));
  assert.throws(() => generateSlots("09:00", "25:00"));
  assert.throws(() => generateSlots("09:00", "11:00", "10:00"));
  assert.throws(() => generateSlots("09:00", "08:00"));
  assert.deepEqual(
    generateSlots("09:00", "10:00", "09:13", "09:17").map((s) => s.time),
    ["09:30", "09:45"],
  );
});

test("authenticated booking lifecycle", { timeout: 90000 }, async (t) => {
  const db = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  t.after(() => db.stop());
  process.env.MONGO_URI = db.getUri("tests");
  process.env.JWT_SECRET = crypto.randomBytes(32).toString("hex");
  process.env.RAZORPAY_KEY_ID = "rzp_test_mock";
  process.env.RAZORPAY_KEY_SECRET = crypto.randomBytes(32).toString("hex");
  const gateway = require("../config/razorpay");
  const app = require("../server");
  const port = await app.start(0, "127.0.0.1");
  t.after(() => app.stop());
  const url = "http://127.0.0.1:" + port;
  async function request(path, token, body, expected = 200) {
    const result = await fetch(url + "/api/" + path, {
      method: body ? "POST" : "GET",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = result.status === 204 ? null : await result.json();
    if (expected)
      assert.equal(
        result.status,
        expected,
        path + ": " + (data?.message || result.status),
      );
    return expected ? data : result.status;
  }
  const admin = await User.create({
    name: "Admin",
    role: "admin",
    email: "admin@example.test",
    password: "unused",
  });
  const administrator = jwt.sign(
    { id: admin.id, role: admin.role },
    process.env.JWT_SECRET,
  );
  const password = crypto.randomBytes(16).toString("hex");
  const register = {
    name: "Guest",
    email: "person@example.test",
    password,
    role: "admin",
  };
  let patient, other, doctor, doctorId;
  const date = new Date(Date.parse(today()) + 86400000)
    .toISOString()
    .slice(0, 10);
  const slot = { date, slotTime: "10:00" };
  await t.test("health, protected endpoints and account limits", async () => {
    assert.equal((await request("health")).status, "ok");
    await request("unknown", null, null, 404);
    await request("doctor/revenue", null, null, 401);
    const person = await request("auth/register", null, register, 201);
    assert.equal(person.role, "patient");
    assert.equal(person.password, undefined);
    await request("auth/register", null, register, 409);
    await request("auth/login", null, { email: {}, password }, 400);
    patient = (await request("auth/login", null, register)).token;
    await request("admin/all-appointments", patient, null, 403);
    const another = { ...register, email: "other@example.test" };
    await request("auth/register", null, another, 201);
    other = (await request("auth/login", null, another)).token;
    const fields = {
      ...register,
      email: "doctor@example.test",
      name: "Doctor",
      specialization: "General",
      consultationFee: 600,
    };
    doctorId = (
      await request("admin/register-doctor", administrator, fields, 201)
    ).doctor._id;
    doctor = (await request("auth/login", null, fields)).token;
    slot.doctorId = doctorId;
  });
  await t.test("doctor schedules, realtime holds and release", async () => {
    const schedule = { date, startTime: "10:00", endTime: "11:00" };
    await request("availability", doctor, schedule, 201);
    await request("availability", doctor, schedule, 409);
    await request(
      "availability",
      doctor,
      { ...schedule, date: "2000-01-01" },
      400,
    );
    const socket = io(url, { transports: ["websocket"] });
    await once(socket, "connect", { signal: AbortSignal.timeout(4000) });
    try {
      const change = once(socket, "availabilityChanged", {
        signal: AbortSignal.timeout(4000),
      });
      await request("availability/hold", patient, slot);
      assert.deepEqual((await change)[0], { doctorId, date });
      await request("availability/hold", other, slot, 409);
      await request("availability/book", other, slot, 409);
      await request("availability/release", other, slot, 204);
      assert.equal(
        (await request("availability/" + doctorId + "/" + date)).length,
        3,
      );
      await request("availability/release", patient, slot, 204);
    } finally {
      socket.close();
    }
  });
  await t.test("competing patients cannot book one slot twice", async () => {
    const codes = await Promise.all(
      [patient, other].map((token) =>
        request("availability/book", token, slot, 0),
      ),
    );
    assert.deepEqual(codes.sort(), [201, 409]);
    assert.equal(await Appointment.countDocuments(), 1);
  });
  let id;
  await t.test(
    "failed reschedule preserves original slot, successful move releases it",
    async () => {
      const a = (
        await request(
          "availability/book",
          patient,
          { ...slot, slotTime: "10:15" },
          201,
        )
      ).appointment;
      id = a._id;
      const move = { appointmentId: id, newDate: date, newSlotTime: "10:00" };
      await request("patient/reschedule", patient, move, 409);
      const slots = () => request("availability/" + doctorId + "/" + date);
      assert.deepEqual(
        (await slots()).map((x) => x.time),
        ["10:30", "10:45"],
      );
      await request("patient/reschedule", patient, {
        ...move,
        newSlotTime: "10:30",
      });
      assert.deepEqual(
        (await slots()).map((x) => x.time),
        ["10:15", "10:45"],
      );
      await request("availability/cancel", other, { appointmentId: id }, 409);
      await request("doctor/complete", doctor, { appointmentId: id }, 409);
    },
  );
  await t.test(
    "gateway uses stored fee, rejects mismatched orders, protects paid reservations",
    async () => {
      const body = { appointmentId: id, amount: 1 };
      gateway.orders.create = async (options) => {
        assert.equal(options.amount, 60000);
        return { id: "order_mock" };
      };
      const order = await request("payment/create-order", patient, body);
      assert.equal(order.amount, 60000);
      const verify = {
        ...body,
        razorpay_order_id: order.id,
        razorpay_payment_id: "pay_mock",
        razorpay_signature: "0".repeat(64),
      };
      await request("payment/verify", patient, verify, 400);
      await request(
        "payment/verify",
        patient,
        { ...verify, razorpay_order_id: "wrong" },
        409,
      );
      verify.razorpay_signature = crypto
        .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
        .update("order_mock|pay_mock")
        .digest("hex");
      const captured = {
        status: "captured",
        amount: 60000,
        currency: "INR",
        id: "pay_mock",
        order_id: order.id,
      };
      gateway.payments.fetch = async () => ({
        ...captured,
        status: "authorized",
      });
      await request("payment/verify", patient, verify, 409);
      gateway.payments.fetch = async () => captured;
      await request("payment/verify", patient, verify);
      gateway.orders.fetchPayments = async () => ({ items: [captured] });
      await request("payment/reconcile", patient, body);
      await request("payment/revert", patient, body, 409);
      await request("patient/invoice/" + id, other, null, 404);
      assert.equal(
        (await request("patient/invoice/" + id, patient)).amount,
        600,
      );
      assert.equal(
        (await request("admin/total-revenue", administrator)).totalRevenue,
        600,
      );
      await request("availability/cancel", patient, body);
      const replacement = (
        await request(
          "availability/book",
          other,
          { ...slot, slotTime: "10:30" },
          201,
        )
      ).appointment;
      await request("availability/cancel", patient, body, 409);
      await request(
        "availability/book",
        patient,
        { ...slot, slotTime: "10:30" },
        409,
      );
      await request("payment/revert", other, {
        appointmentId: replacement._id,
      });
      assert.equal(
        (await request("patient/history", patient))[0].status,
        "Cancelled",
      );
    },
  );
  await t.test("password changes invalidate active sessions", async () => {
    const newPassword = crypto.randomBytes(16).toString("hex");
    await request(
      "auth/change-password",
      patient,
      { currentPassword: "incorrect", newPassword },
      400,
    );
    await request(
      "auth/change-password",
      patient,
      { currentPassword: password, newPassword },
      204,
    );
    await request("patient/upcoming", patient, null, 401);
    await request("auth/login", null, register, 401);
    const { token } = await request("auth/login", null, {
      email: register.email,
      password: newPassword,
    });
    await request("patient/upcoming", token);
  });
});
