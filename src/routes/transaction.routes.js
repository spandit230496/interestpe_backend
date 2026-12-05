const express = require("express");
const router = express.Router();
const transactionController = require("../controllers/transaction.controller");
const authMiddleware = require("../../middleware/auth.middleware");

router.use(authMiddleware);

// /recent MUST be registered before /:id, otherwise "recent" is captured as an
// id and the static segment never matches.
router.get("/", transactionController.listTransactions);
router.get("/recent", transactionController.recentTransactions);
router.get("/:id", transactionController.getTransaction);
router.put("/:id", transactionController.updateTransaction);
router.delete("/:id", transactionController.deleteTransaction);

module.exports = router;