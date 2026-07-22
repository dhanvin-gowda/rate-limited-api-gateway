const { runHealthChecks } = require("../lib/health");

async function runScheduledHealthCheck() {
    return runHealthChecks();
}

module.exports = { runScheduledHealthCheck };
