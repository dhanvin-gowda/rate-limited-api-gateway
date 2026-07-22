// Minimal router to dispatch jobs to provider handlers.
const providers = {};

// Lazy-load provider modules if available
try {
    providers.openai = require("./providers/openai.provider");
} catch (err) {}
try {
    providers.anthropic = require("./providers/anthropic.provider");
} catch (err) {}
try {
    providers.gemini = require("./providers/gemini.provider");
} catch (err) {}
try {
    providers.groq = require("./providers/groq.provider");
} catch (err) {}
try {
    providers.openrouter = require("./providers/openrouter.provider");
} catch (err) {}

async function handle(name, data, progressCb = () => {}) {
    progressCb(20);
    // Choose provider based on data.provider or fallback
    const providerKey = (data.provider || "openai").toLowerCase();
    const provider = providers[providerKey];
    if (provider && typeof provider.send === "function") {
        const res = await provider.send(data);
        progressCb(80);
        return res;
    }

    // Fallback: simulate work
    await new Promise((r) => setTimeout(r, 100));
    progressCb(100);
    return { result: "processed", input: data };
}

module.exports = { handle };
