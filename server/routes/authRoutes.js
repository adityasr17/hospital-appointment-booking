const router = require("express").Router();
const { rateLimit } = require("express-rate-limit");
const User = require("../models/User");
const { protect } = require("../middleware/authMiddleware");
const {
  register,
  login,
  changePassword,
} = require("../controllers/authController");

const limit = rateLimit({
  windowMs: 15 * 60000,
  limit: 30,
  skipSuccessfulRequests: true,
  message: { message: "Too many attempts. Try again in 15 minutes." },
});
router.post("/register", limit, register);
router.post("/login", limit, login);
router.post("/change-password", limit, protect, changePassword);
router.get("/doctors", async (req, res) => {
  res.json(
    await User.find({ role: "doctor" })
      .select("name consultationFee specialization")
      .sort({ name: 1 }),
  );
});
module.exports = router;
