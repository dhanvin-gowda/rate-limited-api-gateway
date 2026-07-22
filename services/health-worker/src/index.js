const { runHealthChecks } = require("./lib/health");

async function start() {
    const report = await runHealthChecks();
    console.log(JSON.stringify(report, null, 2));
}

if (require.main === module) {
    start().catch((error) => {
        console.error("Health worker failed", error);
        process.exitCode = 1;
    });
}

module.exports = { start };
