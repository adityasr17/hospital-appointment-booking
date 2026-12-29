const { isObjectIdOrHexString } = require("mongoose");

const now = () => new Date(Date.now() + 330 * 60000).toISOString(); // Clinic local time (IST)
const today = () => now().slice(0, 10);
const time = () => now().slice(11, 16);

function check(ok, message, status = 400) {
  if (!ok) throw Object.assign(new Error(message), { status, public: true });
}
function checkId(id) {
  check(isObjectIdOrHexString(id), "Invalid identifier.");
}
function checkDate(date) {
  check(
    typeof date === "string" &&
      /^\d{4}-\d\d-\d\d$/.test(date) &&
      Number.isFinite(Date.parse(date)) &&
      new Date(date).toISOString().startsWith(date),
    "Choose a valid date.",
  );
}
function checkTime(value) {
  check(
    typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value),
    "Choose a valid time.",
  );
}
function checkFuture({ date, slotTime }) {
  checkDate(date);
  checkTime(slotTime);
  check(
    date + "T" + slotTime > now().slice(0, 16),
    "Please choose a future appointment time.",
  );
}
function checkAccount({ name, email, password }) {
  check(
    typeof name === "string" && name.trim() && name.length <= 100,
    "Enter a name.",
  );
  check(
    typeof email === "string" &&
      email.length <= 254 &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()),
    "Enter a valid email.",
  );
  checkPassword(password);
}
function checkPassword(password) {
  check(
    typeof password === "string" &&
      password.length >= 8 &&
      Buffer.byteLength(password) <= 72,
    "Use a password of at least 8 characters and at most 72 bytes.",
  );
}
module.exports = {
  check,
  checkId,
  checkDate,
  checkFuture,
  checkAccount,
  checkPassword,
  checkTime,
  today,
  time,
};
