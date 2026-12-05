const express = require("express");
const router = express.Router();
const khataApiController = require("../controllers/khataApi.controller");
const authMiddleware = require("../../middleware/auth.middleware");

// All /api/khata routes require auth.
router.use(authMiddleware);

// Doc: src/routes/khataApi.routes.js (mount /api/khata) -> khataApi.controller
// 14  GET  /dashboard/summary     dashboardSummary
router.get("/dashboard/summary", khataApiController.dashboardSummary);

// 15  GET  /dues                  getDues
router.get("/dues", khataApiController.getDues);

// 16  GET  /reports/summary       reportsSummary
router.get("/reports/summary", khataApiController.reportsSummary);

// 17  GET  /reports/transactions  reportsTransactions
router.get("/reports/transactions", khataApiController.reportsTransactions);

// 18  GET  /reports/export        reportsExport   (PDF via src/utils/pdf.js)
router.get("/reports/export", khataApiController.reportsExport);

// 19  POST /interests/calculate   calculateInterest
router.post("/interests/calculate", khataApiController.calculateInterest);

module.exports = router;
