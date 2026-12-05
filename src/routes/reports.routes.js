const express = require("express");
const router = express.Router();
const khataApiController = require("../controllers/khataApi.controller");
const authMiddleware = require("../../middleware/auth.middleware");

router.use(authMiddleware);

// /api/reports/* — mounted under /api/reports so all three share the prefix.
router.get("/summary", khataApiController.reportsSummary);
router.get("/transactions", khataApiController.reportsTransactions);
router.get("/export", khataApiController.reportsExport);

module.exports = router;