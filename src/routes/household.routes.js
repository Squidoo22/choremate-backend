const express = require("express");
const { requireAuth } = require("../middleware/auth.middleware");
const {
  createHousehold,
  joinHousehold,
  getHousehold,
} = require("../controllers/household.controller");
const { listTasks } = require("../controllers/task.controller");
const { getStatistics } = require("../controllers/statistics.controller");

const router = express.Router();

router.use(requireAuth);

router.post("/", createHousehold);
router.post("/join", joinHousehold);
router.get("/:id", getHousehold);
router.get("/:householdId/tasks", listTasks);
router.get("/:householdId/statistics", getStatistics);

module.exports = router;
