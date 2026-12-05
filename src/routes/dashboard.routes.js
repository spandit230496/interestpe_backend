const express = require("express");
const router = express.Router();
const khataApiController = require("../controllers/khataApi.controller");
const authMiddleware = require("../../middleware/auth.middleware");

router.use(authMiddleware);

// GET /api/dashboard/summary
router.get("/summary", khataApiController.dashboardSummary);

module.exports = router;