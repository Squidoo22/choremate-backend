const express = require("express");
const { requireAuth } = require("../middleware/auth.middleware");
const { createAttentionRelay } = require("../controllers/attentionRelay.controller");

const router = express.Router();

router.use(requireAuth);

router.post("/", createAttentionRelay);

module.exports = router;
