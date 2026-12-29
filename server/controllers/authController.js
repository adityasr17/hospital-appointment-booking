const User = require("../models/User");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { check, checkAccount } = require("../utils/clinic");

exports.register = async (req, res) => {
  const { name, email, password } = req.body;
  checkAccount(req.body);
  const user = await User.create({
    name: name.trim(),
    email: email.trim().toLowerCase(),
    password: await bcrypt.hash(password, 12),
    role: "patient",
  });
  res
    .status(201)
    .json({
      _id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    });
};

exports.login = async (req, res) => {
  const { email, password } = req.body;
  check(
    typeof email === "string" && typeof password === "string",
    "Enter your email and password.",
  );
  const normalized = email.trim();
  const user = await User.findOne({
    email: { $in: [normalized, normalized.toLowerCase()] },
  });
  check(
    user && (await bcrypt.compare(password, user.password)),
    "Email or password is incorrect.",
    401,
  );
  const token = jwt.sign(
    { id: user.id, role: user.role, name: user.name, email: user.email },
    process.env.JWT_SECRET,
    { expiresIn: "1d" },
  );
  res.json({ token });
};
