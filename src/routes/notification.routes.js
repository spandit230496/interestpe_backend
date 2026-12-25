const express = require("express");
const router = express.Router();
const settingsController = require("../controllers/settings.controller");
const authMiddleware = require("../../middleware/auth.middleware");

router.use(authMiddleware);

// GET /api/notifications?page=&limit=&unreadOnly=
router.get("/", settingsController.listNotifications);
// PATCH /api/notifications/:id/read
router.patch("/:id/read", settingsController.markNotificationRead);
// PATCH /api/notifications/read-all
router.patch("/read-all", settingsController.markAllNotificationsRead);

module.exports = router;
