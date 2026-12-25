const express = require("express");
const router = express.Router();
const authController = require("../controllers/auth.controller");

// Spec auth endpoints (public, no bearer header).
router.post("/send-otp", authController.sendOtp);
router.post("/verify-otp", authController.verifyOtp);
router.post("/signup", authController.signup);
router.post("/refresh-token", authController.refreshToken);
// Legacy password login (kept for backward compatibility).
router.post("/login", authController.login);

module.exports = router;
