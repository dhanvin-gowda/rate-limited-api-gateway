async function checkHealth() {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
        return {
            status: "degraded",
            details: { provider: "openai", configured: false, reason: "missing API key" },
        };
    }

    return {
        status: "healthy",
        details: { provider: "openai", configured: true },
    };
}

module.exports = { checkHealth };