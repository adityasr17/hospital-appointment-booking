const jwt = require("jsonwebtoken");

const User = require("../models/User");
exports.protect = async (req, res, next) => {
  const token = req.headers.authorization?.split(" ")[1];

  if (!token) return res.status(401).json({ message: "Not authorized" });

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
  } catch {
    return res.status(401).json({ message: "Invalid token" });
  }
  const account = await User.findById(req.user.id)
    .select("role sessionVersion")
    .lean();
  if (
    !account ||
    account.role !== req.user.role ||
    (account.sessionVersion ?? 0) !== (req.user.version ?? 0)
  ) {
    return res
      .status(401)
      .json({ message: "Session expired. Please sign in again." });
  }
  next();
};

exports.authorize = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role))
      return res.status(403).json({ message: "Access denied" });
    next();
  };
};
