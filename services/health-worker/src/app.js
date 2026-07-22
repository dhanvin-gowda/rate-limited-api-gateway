const express = require("express");
const { runHealthChecks } = require("./lib/health");

const app = express();

app.get("/health", async (req, res) => {
    try {
        const report = await runHealthChecks();
        res.json(report);
    } catch (error) {
        res.status(500).json({ overallStatus: "unhealthy", error: error.message });
    }
});

module.exports = app;
