const express = require("express");
const router = express.Router();
const loanController = require("../controllers/loan.controller");
const authMiddleware = require("../../middleware/auth.middleware");

router.use(authMiddleware);

// GET /api/dues?status=overdue|upcoming|all&sort=dueDate_asc|dueDate_desc&page=&limit=
// Spec Module F — pending dues and due dates.
router.get("/", loanController.getDues);

module.exports = router;
