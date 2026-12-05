const express = require("express");
const router = express.Router();
const khataApiController = require("../controllers/khataApi.controller");
const authMiddleware = require("../../middleware/auth.middleware");

router.use(authMiddleware);

// GET /api/dues — pending dues and due dates
router.get("/", khataApiController.getDues);

module.exports = router;