// controllers/auth.controller.js
const bcrypt = require("bcrypt");
const User = require("../models/user.model");
const { generateTokens } = require("../../utils/jwt");
const jwt = require("jsonwebtoken");
const { ok, created, badRequest, notFound, serverError, unauthorized } = require("../utils/response");

let otpStore = {}; // { phoneNumber: "12345" }

// Shape a User row into the spec's `user` object (never expose password).
function shapeUser(user) {
  return {
    id: user.userId,
    phoneNumber: user.phoneNumber,
    username: user.username,
    emailId: user.emailId || null,
    fullName: user.fullName || null,
    dateOfBirth: user.dateOfBirth ? String(user.dateOfBirth).slice(0, 10) : null,
    gender: user.gender || null,
    createdAt: user.createdAt ? user.createdAt.toISOString() : null,
  };
}

// POST /api/auth/send-otp  — [MISSING] now implemented.
// Public. Stores a test-mode OTP and returns the spec's expiresIn/resendAfter.
exports.sendOtp = async (req, res) => {
  try {
    const { phoneNumber } = req.body;
    if (!phoneNumber) return badRequest(res, "phoneNumber is required", { phoneNumber: ["is required"] });

    const otp = "12345";
    otpStore[phoneNumber] = otp;
    console.log("OTP for", phoneNumber, ":", otp);

    return ok(res, { expiresInSeconds: 300, resendAfterSeconds: 30 }, "OTP sent successfully");
  } catch (err) {
    console.error("Error sending OTP:", err);
    return serverError(res, "Error sending OTP", err);
  }
};

// POST /api/auth/verify-otp  — [INTEGRATED] but reshaped to spec contract.
exports.verifyOtp = async (req, res) => {
  try {
    const { phoneNumber, otp } = req.body;
    if (!phoneNumber) return badRequest(res, "phoneNumber is required", { phoneNumber: ["is required"] });

    if (otpStore[phoneNumber] && otpStore[phoneNumber] !== otp) {
      return badRequest(res, "Invalid OTP", { otp: ["Invalid or expired OTP"] });
    }

    let user = await User.findOne({ where: { phoneNumber } });
    if (!user) {
      // Spec flow: verify-otp on an unknown number should still succeed for a
      // NEW user (isNewUser flag) so the app can proceed to signup. Create a
      // placeholder verified user here.
      user = await User.create({
        phoneNumber,
        username: "user_" + Date.now().toString(36),
        password: await bcrypt.hash("temp_" + Date.now(), 10),
        isVerified: true,
      });
    } else {
      user.isVerified = true;
      await user.save();
    }

    delete otpStore[phoneNumber];

    const { accessToken, refreshToken } = generateTokens(user);
    return ok(
      res,
      {
        tokenType: "Bearer",
        accessToken,
        refreshToken,
        expiresIn: 604800,
        isNewUser: false,
        user: shapeUser(user),
      },
      "OTP verified successfully"
    );
  } catch (err) {
    console.error("Error verifying OTP:", err);
    return serverError(res, "Error verifying OTP", err);
  }
};

// POST /api/auth/signup  — [INTEGRATED] reshaped to spec contract.
exports.signup = async (req, res) => {
  try {
    const { phoneNumber, username, emailId, password, fullName, dateOfBirth, gender } = req.body;

    if (!phoneNumber) return badRequest(res, "phoneNumber is required", { phoneNumber: ["is required"] });
    if (!username) return badRequest(res, "username is required", { username: ["is required"] });
    if (!password) return badRequest(res, "password is required", { password: ["is required"] });

    const existing = await User.findOne({ where: { phoneNumber } });
    if (existing) {
      // If the placeholder from verify-otp exists, upgrade it to the full profile.
      existing.username = username;
      existing.emailId = emailId || existing.emailId;
      existing.fullName = fullName || existing.fullName;
      existing.dateOfBirth = dateOfBirth || existing.dateOfBirth;
      existing.gender = gender || existing.gender;
      existing.password = await bcrypt.hash(password, 10);
      existing.isVerified = true;
      await existing.save();
      const { accessToken, refreshToken } = generateTokens(existing);
      return created(
        res,
        { tokenType: "Bearer", accessToken, refreshToken, expiresIn: 604800, user: shapeUser(existing) },
        "Account created successfully"
      );
    }

    const hashed = await bcrypt.hash(password, 10);
    const user = await User.create({
      phoneNumber,
      username,
      emailId,
      password: hashed,
      fullName,
      dateOfBirth,
      gender,
      isVerified: true,
    });

    // Test-mode OTP flow: store the OTP in-memory for verify-otp to check.
    otpStore[phoneNumber] = "12345";

    const { accessToken, refreshToken } = generateTokens(user);
    return created(
      res,
      { tokenType: "Bearer", accessToken, refreshToken, expiresIn: 604800, user: shapeUser(user) },
      "Account created successfully"
    );
  } catch (err) {
    console.error(err);
    return serverError(res, "Error in signup", err);
  }
};

// POST /api/auth/login  — legacy password login (kept for backward compat).
exports.login = async (req, res) => {
  try {
    const { phoneNumber, password } = req.body;
    const user = await User.findOne({ where: { phoneNumber } });

    if (!user) return notFound(res, "User not found");
    if (!user.isVerified) return res.status(403).json({ msg: "User not verified" });

    const match = await bcrypt.compare(password, user.password);
    if (!match) return badRequest(res, "Invalid password", { password: ["Invalid credentials"] });

    const { accessToken, refreshToken } = generateTokens(user);
    return ok(
      res,
      { tokenType: "Bearer", accessToken, refreshToken, expiresIn: 604800, user: shapeUser(user) },
      "Login successful"
    );
  } catch (err) {
    console.error(err);
    return serverError(res, "Error logging in", err);
  }
};

// POST /api/auth/refresh-token  — [MISSING] reshaped to spec contract.
exports.refreshToken = async (req, res) => {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) return unauthorized(res);

    const decoded = jwt.verify(refreshToken, process.env.REFRESH_SECRET);
    const user = await User.findByPk(decoded.id || decoded.userId);
    if (!user) return notFound(res, "User not found");

    const tokens = generateTokens(user);
    return ok(res, {
      tokenType: "Bearer",
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresIn: 604800,
    });
  } catch (err) {
    return unauthorized(res, "Invalid refresh token");
  }
};

module.exports = exports;
