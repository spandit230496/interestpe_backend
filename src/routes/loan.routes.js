const express = require("express");
const router = express.Router();
const loanController = require("../controllers/loan.controller");
const authMiddleware = require("../../middleware/auth.middleware");

router.use(authMiddleware);

// Module D — Khata / Loans & Interest.
// GET  /api/loans                         list with filters/pagination
// POST /api/loans                         create khata (give money new)
// GET  /api/loans/:loanId                 details + customer + tx + interest
// PATCH /api/loans/:loanId                edit khata
// PATCH /api/loans/:loanId/interest-settings
// POST /api/loans/:loanId/disbursements   give money to existing khata
// POST /api/loans/:loanId/payments        payment allocation
// POST /api/loans/:loanId/reminders       optional reminder
router.get("/", loanController.listLoans);
router.post("/", loanController.createLoan);
router.get("/:loanId", loanController.getLoan);
router.patch("/:loanId", loanController.updateLoan);
router.patch("/:loanId/interest-settings", loanController.updateInterestSettings);
router.post("/:loanId/disbursements", loanController.addDisbursement);
router.post("/:loanId/payments", loanController.addPayment);
router.post("/:loanId/reminders", loanController.sendReminder);

module.exports = router;
