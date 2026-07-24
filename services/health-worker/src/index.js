const app = require("./app");
const cron = require("node-cron");
const { runHealthChecks } = require("./lib/health");
const { redis } = require("./lib/redis");

const PORT = process.env.HEALTH_PORT || 3001;

let lastReport = null;

async function runAndStore() {
    try {
        const report = await runHealthChecks();
        lastReport = report;

        if (redis.status === "ready") {
            await redis.set("health:report", JSON.stringify(report), "EX", 60);
            await redis.rpush("health:history", JSON.stringify({ ...report, savedAt: new Date().toISOString() }));
            await redis.ltrim("health:history", -99, -1);
        }

        const gw = report.checks.gateways;
        console.log(
            `[health] overall=${report.overallStatus} | gateways=${gw.details.healthyCount}/${gw.details.totalCount} healthy`
        );
    } catch (err) {
        console.error("[health] Check failed:", err.message);
    }
}

function start() {
    // Run immediately on startup
    runAndStore();

    // Run every 15 seconds for gateway health, every 60s for providers
    cron.schedule("*/15 * * * * *", runAndStore);

    const server = app.listen(PORT, () => {
        console.log(`[health-worker] Express server listening on port ${PORT}`);
    });

    const shutdown = () => {
        console.log("[health-worker] Shutting down...");
        server.close(() => process.exit(0));
    };

    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
}

if (require.main === module) {
    start();
}

module.exports = { start, lastReport: () => lastReport };
