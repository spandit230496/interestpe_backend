const express = require("express");
const router = express.Router();
const khataController = require("../controllers/khata.controller");
const authMiddleware = require("../../middleware/auth.middleware");

router.use(authMiddleware);

router.get("/", khataController.listKhatas);
router.post("/", khataController.createKhata);
router.get("/:id", khataController.getKhata);

module.exports = router;