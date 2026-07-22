async function checkHealth() {
    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!apiKey) {
        return {
            status: "degraded",
            details: { provider: "openrouter", configured: false, reason: "missing API key" },
        };
    }

    return {
        status: "healthy",
        details: { provider: "openrouter", configured: true },
    };
}

module.exports = { checkHealth };