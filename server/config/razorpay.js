const Razorpay = require("razorpay");
const { RAZORPAY_KEY_ID: key_id, RAZORPAY_KEY_SECRET: key_secret } =
  process.env;

if (Boolean(key_id) !== Boolean(key_secret)) {
  throw new Error(
    "Configure both Razorpay keys, or omit both for payment at the clinic.",
  );
}
module.exports = key_id ? new Razorpay({ key_id, key_secret }) : null;
