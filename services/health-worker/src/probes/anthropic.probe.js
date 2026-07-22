async function checkHealth() {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
        return {
            status: "degraded",
            details: { provider: "anthropic", configured: false, reason: "missing API key" },
        };
    }

    return {
        status: "healthy",
        details: { provider: "anthropic", configured: true },
    };
}

module.exports = { checkHealth };