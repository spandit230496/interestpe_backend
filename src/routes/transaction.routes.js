const express = require("express");
const router = express.Router();
const transactionController = require("../controllers/transaction.controller");
const transactionSpecController = require("../controllers/transactionSpec.controller");
const authMiddleware = require("../../middleware/auth.middleware");

router.use(authMiddleware);

// Spec Module E — paginated TransactionRecord list + detail.
// GET /api/transactions?search=&type=&customerId=&loanId=&from=&to=&sort=&page=&limit=
router.get("/", transactionSpecController.listTransactions);

// Legacy /recent MUST be registered before /:id, otherwise "recent" is captured
// as an id and the static segment never matches.
router.get("/recent", transactionController.recentTransactions);

// GET /api/transactions/:transactionId
router.get("/:id", transactionSpecController.getTransaction);
router.put("/:id", transactionController.updateTransaction);
router.delete("/:id", transactionController.deleteTransaction);

module.exports = router;
