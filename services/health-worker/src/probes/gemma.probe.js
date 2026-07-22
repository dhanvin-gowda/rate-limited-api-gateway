async function checkHealth() {
    const apiKey = process.env.GOOGLE_GEMINI;
    if (!apiKey) {
        return {
            status: "degraded",
            details: { provider: "gemma", configured: false, reason: "missing API key" },
        };
    }

    return {
        status: "healthy",
        details: { provider: "gemma", configured: true },
    };
}

module.exports = { checkHealth };
