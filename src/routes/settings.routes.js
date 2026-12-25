const express = require("express");
const router = express.Router();
const settingsController = require("../controllers/settings.controller");
const authMiddleware = require("../../middleware/auth.middleware");

router.use(authMiddleware);

// Module H — Settings (top-level /api/settings).
// GET/PATCH /api/settings
router.get("/", settingsController.getSettings);
router.patch("/", settingsController.updateSettings);

module.exports = router;
