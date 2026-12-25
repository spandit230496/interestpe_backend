const express = require("express");
const router = express.Router();
const khataApiController = require("../controllers/khataApi.controller");
const reportsSpecController = require("../controllers/reportsSpec.controller");
const authMiddleware = require("../../middleware/auth.middleware");

router.use(authMiddleware);

// Spec Module G — /api/reports.
// GET  /api/reports/summary?preset=&start=&end=&customerId=&transactionType=
router.get("/summary", reportsSpecController.reportsSummary);
// POST /api/reports/pdf  { type, customerId, loanId, startDate, endDate }
router.post("/pdf", reportsSpecController.reportsPdf);

// Legacy report endpoints (old shape, kept for /api/khata consumers).
router.get("/transactions", khataApiController.reportsTransactions);
router.get("/export", khataApiController.reportsExport);

module.exports = router;
