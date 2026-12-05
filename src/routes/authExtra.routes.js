const express = require("express");
const router = express.Router();
const authExtraController = require("../controllers/authExtra.controller");
const authMiddleware = require("../../middleware/auth.middleware");

// Mounted at /api/auth (BEFORE the existing auth.routes router) so these two
// paths join the same prefix. The existing auth.routes.js already owns
// /signup, /verify-otp, /login, /refresh-token — those are untouched.
router.post("/reset-pin", authMiddleware, authExtraController.resetPin);
router.post("/logout", authExtraController.logout);

module.exports = router;