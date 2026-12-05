const express = require("express");
const router = express.Router();
const authExtraController = require("../controllers/authExtra.controller");
const authMiddleware = require("../../middleware/auth.middleware");

// /api/account — separate prefix so /api/account/deletion-request resolves exactly
// as the API list specifies (it cannot live under /api/auth or /api/profile).
router.post("/deletion-request", authMiddleware, authExtraController.accountDeletionRequest);

module.exports = router;