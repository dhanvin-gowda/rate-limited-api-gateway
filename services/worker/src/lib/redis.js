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

module.exports = { redis };
