async function checkHealth() {
    const apiKey = process.env.GROQ;
    if (!apiKey) {
        return {
            status: "degraded",
            details: { provider: "groq", configured: false, reason: "missing API key" },
        };
    }

    return {
        status: "healthy",
        details: { provider: "groq", configured: true },
    };
}

module.exports = { checkHealth };