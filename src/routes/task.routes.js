const express = require("express");
const { requireAuth } = require("../middleware/auth.middleware");
const { createTask, completeTask } = require("../controllers/task.controller");

const router = express.Router();

router.use(requireAuth);

router.post("/", createTask);
router.patch("/:id/complete", completeTask);

module.exports = router;
