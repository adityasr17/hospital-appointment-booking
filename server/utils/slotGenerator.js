const { checkTime, check } = require("./clinic");

function minutes(value) {
  checkTime(value);
  const [h, m] = value.split(":").map(Number);
  return h * 60 + m;
}

module.exports = function generateSlots(
  startTime,
  endTime,
  breakStart,
  breakEnd,
) {
  const start = minutes(startTime),
    end = minutes(endTime);
  check(end > start, "End time must be after start time.");
  const pause = Boolean(breakStart || breakEnd);
  if (pause) {
    check(breakStart && breakEnd, "Provide both break times.");
    check(
      minutes(breakStart) >= start &&
        minutes(breakEnd) <= end &&
        breakEnd > breakStart,
      "The break must be within working hours.",
    );
  }
  const slots = [];
  for (let t = start; t + 15 <= end; t += 15) {
    if (pause && t < minutes(breakEnd) && t + 15 > minutes(breakStart))
      continue;
    const time = [Math.floor(t / 60), t % 60]
      .map((n) => String(n).padStart(2, "0"))
      .join(":");
    slots.push({ time, isBooked: false });
  }
  check(slots.length, "Allow at least one full 15-minute slot.");
  return slots;
};
