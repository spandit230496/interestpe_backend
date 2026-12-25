const express = require("express");
const router = express.Router();
const profileController = require("../controllers/profile.controller");
const settingsController = require("../controllers/settings.controller");
const authMiddleware = require("../../middleware/auth.middleware");

router.use(authMiddleware);

// /api/profile — mounted under /api/profile.
router.get("/", profileController.getProfile);
router.put("/", profileController.updateProfile);

// Spec Module H — GET/PATCH /api/profile/me (spec Profile object, {success, data}).
router.get("/me", settingsController.getMe);
router.patch("/me", settingsController.updateMe);

module.exports = router;
