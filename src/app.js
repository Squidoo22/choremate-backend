const express = require("express");
const cors = require("cors");

const authRoutes = require("./routes/auth.routes");
const householdRoutes = require("./routes/household.routes");
const taskRoutes = require("./routes/task.routes");
const attentionRelayRoutes = require("./routes/attentionRelay.routes");
const { errorHandler } = require("./middleware/error.middleware");

const app = express();

app.use(cors({ origin: process.env.CLIENT_URL || "*" }));
app.use(express.json());

app.get("/api/health", (req, res) => res.json({ status: "ok" }));

app.use("/api/auth", authRoutes);
app.use("/api/households", householdRoutes);
app.use("/api/tasks", taskRoutes);
app.use("/api/attention-relay", attentionRelayRoutes);

app.use(errorHandler);

module.exports = app;
