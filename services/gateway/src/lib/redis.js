const path = require("path");
const fs = require("fs");
const dotenv = require("dotenv");
const Redis = require("ioredis");

// Walk up the directory tree to find the .env file
let currentDir = __dirname;
let envPath = null;
while (currentDir) {
    const potentialPath = path.join(currentDir, ".env");
    if (fs.existsSync(potentialPath)) {
        envPath = potentialPath;
        break;
    }
    const parentDir = path.dirname(currentDir);
    if (parentDir === currentDir) break;
    currentDir = parentDir;
}

if (envPath) {
    dotenv.config({ path: envPath });
} else {
    dotenv.config();
}

const redis = new Redis(process.env.REDIS_URL || process.env.REDIS || "redis://127.0.0.1:6380", {
    lazyConnect: true,
    maxRetriesPerRequest: 1,
    reconnectOnError: () => false,
});

redis.on("error", (err) => {
    if (process.env.NODE_ENV !== "test") {
        console.warn("[Redis] Client warning:", err.message);
    }
});

const search_cache = async (model_name, prompt) => {
    try {
        const response = await fetch(
            "http://localhost:8080/v1/caches/3f8b524b826e4166aacf4d1e8a03d09e/entries/search",
            {
                method: "POST",
                headers: {
                    "Authorization": `Bearer ${process.env.REDIS}`,
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    prompt,
                    similarityThreshold: 0.9,
                    attributes: { model: model_name },
                    searchStrategies: ["semantic"],
                }),
            }
        );

        if (!response.ok) return null;

        const data = await response.json();
        console.log(data);
        return data?.data?.length ? data.data[0].response : null;
    } catch (err) {
        console.error("[Cache] search_cache error:", err.message);
        return null;
    }
};

const create_cache = async (model_name, prompt, ai_response) => {
    try {
        const response = await fetch(
            "http://localhost:8080/v1/caches/{3f8b524b826e4166aacf4d1e8a03d09e}/entries",
            {
                method: "POST",
                headers: {
                    "Authorization": `Bearer ${process.env.REDIS}`,
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    prompt,
                    response: ai_response,
                    attributes: { model: model_name },
                    ttlMillis: 60000,
                }),
            }
        );
        console.log(response);
        if (!response.ok) {
            console.error("[Cache] create_cache failed:", response.status);
        }
    } catch (err) {
        console.error("[Cache] create_cache error:", err.message);
    }
};

module.exports = { search_cache, create_cache, redis };
