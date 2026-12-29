const express = require("express");
const router = express.Router();

const {
  createOrder,
  verifyPayment,
  reconcile,
  revertBooking,
} = require("../controllers/paymentController");
const { protect, authorize } = require("../middleware/authMiddleware");

router.use(protect, authorize("patient"));
router.post("/create-order", createOrder);
router.post("/verify", verifyPayment);
router.post("/reconcile", reconcile);
router.post("/revert", revertBooking);

module.exports = router;
