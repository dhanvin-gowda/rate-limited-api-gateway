const express = require("express");
const { runHealthChecks } = require("./lib/health");
const { redis } = require("./lib/redis");

const app = express();

app.get("/health", async (req, res) => {
    try {
        // Try cached report first (faster, no provider pings)
        if (redis.status === "ready") {
            const cached = await redis.get("health:report");
            if (cached) {
                res.header("X-Cache", "HIT");
                return res.json(JSON.parse(cached));
            }
        }

        // Fallback to live check
        res.header("X-Cache", "MISS");
        const report = await runHealthChecks();
        res.json(report);
    } catch (error) {
        res.status(500).json({ overallStatus: "unhealthy", error: error.message });
    }
});

app.get("/health/live", async (req, res) => {
    try {
        const report = await runHealthChecks();
        const gw = report.checks.gateways;
        res.json({
            healthy: report.overallStatus !== "unhealthy",
            gateways: gw.details,
            checkedAt: new Date().toISOString(),
        });
    } catch (error) {
        res.status(500).json({ healthy: false, error: error.message });
    }
});

module.exports = app;
