const express = require("express");
const router = express.Router();
const settingsController = require("../controllers/settings.controller");
const authMiddleware = require("../../middleware/auth.middleware");

router.use(authMiddleware);

// GET /api/backup/export — spec Module H.
router.get("/export", settingsController.exportBackup);

module.exports = router;
