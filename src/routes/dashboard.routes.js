const express = require("express");
const router = express.Router();
const dashboardController = require("../controllers/dashboard.controller");
const authMiddleware = require("../../middleware/auth.middleware");

router.use(authMiddleware);

// Module B — Dashboard.
// GET /api/dashboard/summary?months=6
router.get("/summary", dashboardController.dashboardSummary);
// GET /api/dashboard/receivables
router.get("/receivables", dashboardController.dashboardReceivables);
// GET /api/dashboard/interest-summary?from=&to=
router.get("/interest-summary", dashboardController.dashboardInterestSummary);

// GET /api/activity?category=&page=&limit=  (spec: top-level, separate prefix)
module.exports = router;
