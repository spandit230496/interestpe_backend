const express = require("express");
const router = express.Router();
const profileController = require("../controllers/profile.controller");
const authMiddleware = require("../../middleware/auth.middleware");

router.use(authMiddleware);

// /api/profile — mounted under /api/profile.
router.get("/", profileController.getProfile);
router.put("/", profileController.updateProfile);

module.exports = router;