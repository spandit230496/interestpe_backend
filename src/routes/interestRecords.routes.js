const express = require("express");
const router = express.Router();
const loanController = require("../controllers/loan.controller");
const authMiddleware = require("../../middleware/auth.middleware");

router.use(authMiddleware);

// GET /api/interest-records?loanId=&customerId=&from=&to=&page=&limit=
// Spec Module F — paginated immutable InterestCalculationRecord list.
router.get("/", loanController.listInterestRecords);

module.exports = router;
