// Authentication routes: sign up, log in and change password.
const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const auth = require("../middleware/auth");
const { isValidEmail, isStrongPassword, PASSWORD_RULE } = require("../utils/validate");

const router = express.Router();

// Creates a JWT token that is valid for eight hours
function createToken(user) {
  return jwt.sign({ id: user._id, version: user.sessionVersion ?? 0 }, process.env.JWT_SECRET, {
    expiresIn: "8h", algorithm: "HS256", audience: "tracker-web", issuer: "tracker-api",
  });
}

// POST /api/auth/signup
router.post("/signup", async (req, res) => {
  try {
    const { name, email, password, confirmPassword } = req.body || {};

    // Validation
    if (!name || !email || !password || !confirmPassword) {
      return res.status(400).json({ message: "All fields are required" });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ message: "Please enter a valid email address" });
    }
    if (!isStrongPassword(password)) {
      return res.status(400).json({ message: PASSWORD_RULE });
    }
    if (password !== confirmPassword) {
      return res.status(400).json({ message: "Passwords do not match" });
    }
    if (req.body.role !== undefined && req.body.role !== "user") {
      return res.status(400).json({ message: "Only student registration is available" });
    }

    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
      return res.status(400).json({ message: "This email is already registered" });
    }

    // Hash the password before saving
    const hashed = await bcrypt.hash(password, 10);
    await User.create({ name: name.trim(), email, password: hashed, role: "user" });

    res.status(201).json({ message: "Account created successfully. Please log in." });
  } catch (err) {
    res.status(err.code === 11000 ? 409 : 500).json({ message: err.code === 11000 ? "Account already exists" : "Request failed" });
  }
});

// POST /api/auth/login
router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body || {};

    if (!email || !password) {
      return res.status(400).json({ message: "Email and password are required" });
    }

    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      return res.status(400).json({ message: "Invalid email or password" });
    }

    const match = await bcrypt.compare(password, user.password);
    if (!match) {
      return res.status(400).json({ message: "Invalid email or password" });
    }

    // Send back the token and basic user info (never the password)
    res.json({
      token: createToken(user),
      user: { id: user._id, name: user.name, email: user.email, role: user.role },
    });
  } catch (err) {
    res.status(err.code === 11000 ? 409 : 500).json({ message: err.code === 11000 ? "Account already exists" : "Request failed" });
  }
});

// PUT /api/auth/change-password (any logged-in user)
router.put("/change-password", auth, async (req, res) => {
  try {
    const { oldPassword, newPassword } = req.body || {};

    if (!oldPassword || !newPassword) {
      return res.status(400).json({ message: "Old and new passwords are required" });
    }
    if (!isStrongPassword(newPassword)) {
      return res.status(400).json({ message: PASSWORD_RULE });
    }

    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const match = await bcrypt.compare(oldPassword, user.password);
    if (!match) {
      return res.status(400).json({ message: "Old password is incorrect" });
    }
    if (oldPassword === newPassword) {
      return res.status(400).json({ message: "New password must be different from the old one" });
    }

    user.password = await bcrypt.hash(newPassword, 10);
    user.$inc("sessionVersion", 1);
    await user.save();

    res.json({ token: createToken(user), message: "Password changed successfully" });
  } catch (err) {
    res.status(err.code === 11000 ? 409 : 500).json({ message: err.code === 11000 ? "Account already exists" : "Request failed" });
  }
});

module.exports = router;
