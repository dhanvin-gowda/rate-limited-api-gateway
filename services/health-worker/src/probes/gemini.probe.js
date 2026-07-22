async function checkHealth() {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
        return {
            status: "degraded",
            details: { provider: "gemini", configured: false, reason: "missing API key" },
        };
    }

    return {
        status: "healthy",
        details: { provider: "gemini", configured: true },
    };
}

module.exports = { checkHealth };