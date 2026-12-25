const express = require("express");
const router = express.Router();
const dashboardController = require("../controllers/dashboard.controller");
const authMiddleware = require("../../middleware/auth.middleware");

router.use(authMiddleware);

// GET /api/activity?category=all|given|received|loans|customers&page=&limit=
router.get("/", dashboardController.activity);

module.exports = router;
