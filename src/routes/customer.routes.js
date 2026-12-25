const express = require("express");
const router = express.Router();
const customerController = require("../controllers/customer.controller");
const authMiddleware = require("../../middleware/auth.middleware");

router.use(authMiddleware);

// NOTE: /:id/ledger is registered before /:id so the more specific path wins.
router.get("/", customerController.listCustomers);
router.post("/", customerController.addCustomer);
router.get("/:id/ledger", customerController.getCustomerLedger);
router.get("/:id", customerController.getCustomer);
router.put("/:id", customerController.updateCustomer);
router.patch("/:id", customerController.updateCustomer);

module.exports = router;
