const express = require("express");
const router = express.Router();
const khataApiController = require("../controllers/khataApi.controller");
const authMiddleware = require("../../middleware/auth.middleware");

router.use(authMiddleware);

// POST /api/interests/calculate — interest calculator
router.post("/calculate", khataApiController.calculateInterest);

module.exports = router;