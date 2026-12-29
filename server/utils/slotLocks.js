const Availability = require("../models/Availability");
const { check, checkId, checkFuture } = require("./clinic");

const holdFields = { "slots.$.heldBy": 1, "slots.$.holdUntil": 1 };
function available({ doctorId, date, slotTime }, userId) {
  checkId(doctorId);
  checkFuture({ date, slotTime });
  return {
    doctorId,
    date,
    slots: {
      $elemMatch: {
        time: slotTime,
        isBooked: false,
        $or: [
          { heldBy: null },
          { heldBy: userId },
          { holdUntil: { $lte: new Date() } },
        ],
      },
    },
  };
}

function notify(req, { doctorId, date }) {
  req.app
    .get("io")
    .emit("availabilityChanged", { doctorId: String(doctorId), date });
}

async function hold(req, res) {
  const until = new Date(Date.now() + 120000);
  const result = await Availability.updateOne(
    available(req.body, req.user.id),
    { $set: { "slots.$.heldBy": req.user.id, "slots.$.holdUntil": until } },
  );
  check(
    result.matchedCount,
    "Someone else has selected this time. Please choose another.",
    409,
  );
  notify(req, req.body);
  // Expiry is enforced by MongoDB queries, even after a restart.
  setTimeout(() => notify(req, req.body), 120100).unref();
  res.json({ until });
}

async function release(req, res) {
  const { doctorId, date, slotTime } = req.body;
  checkId(doctorId);
  check(
    typeof date === "string" && typeof slotTime === "string",
    "Choose a slot.",
  );
  const result = await Availability.updateOne(
    {
      doctorId,
      date,
      slots: {
        $elemMatch: {
          time: slotTime,
          heldBy: req.user.id,
          isBooked: false,
        },
      },
    },
    { $unset: holdFields },
  );
  if (result.modifiedCount) notify(req, req.body);
  res.sendStatus(204);
}

async function claim(slot, patientId, session) {
  const result = await Availability.updateOne(
    available(slot, patientId),
    { $set: { "slots.$.isBooked": true }, $unset: holdFields },
    { session },
  );
  check(result.modifiedCount, "This time is no longer available.", 409);
}

async function free({ doctorId, date, slotTime }, session) {
  const result = await Availability.updateOne(
    {
      doctorId,
      date,
      slots: { $elemMatch: { time: slotTime, isBooked: true } },
    },
    { $set: { "slots.$.isBooked": false }, $unset: holdFields },
    { session },
  );
  check(
    result.modifiedCount,
    "The clinic schedule has changed. Please contact reception.",
    409,
  );
}
module.exports = { hold, release, claim, free, notify };
