async function checkHealth() {
    const apiKey = process.env.DEEPSEEK;
    if (!apiKey) {
        return {
            status: "degraded",
            details: { provider: "deepseek", configured: false, reason: "missing API key" },
        };
    }

    return {
        status: "healthy",
        details: { provider: "deepseek", configured: true },
    };
}

module.exports = { checkHealth };
