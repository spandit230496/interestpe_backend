const express = require("express");
const router = express.Router();
const syncController = require("../controllers/sync.controller");
const authMiddleware = require("../../middleware/auth.middleware");

router.use(authMiddleware);

// /api/sync — mounted under /api/sync.
// POST /api/sync        upload local changes
// GET  /api/sync/changes  download server changes
router.post("/", syncController.uploadChanges);
router.get("/changes", syncController.getServerChanges);

module.exports = router;