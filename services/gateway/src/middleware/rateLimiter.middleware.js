
const { client, TOKEN_BUCKET_SCRIPT, loadScript, strings, zsets } = require("../../../../packages/shared/redisClient");

const BUCKET_CAPACITY = Number(process.env.RATE_LIMIT_BUCKET_CAPACITY) || 10;
const REFILL_RATE = Number(process.env.RATE_LIMIT_REFILL_RATE) || 1;
const KEY_PREFIX = process.env.RATE_LIMIT_KEY_PREFIX || "rl:tb:";
const MAX_QUEUE_WAIT_MS = Number(process.env.RATE_LIMIT_MAX_QUEUE_WAIT_MS) || 30000;
const POLL_INTERVAL_MS = 200;

let scriptSha = null;

async function ensureScriptLoaded() {
        if (scriptSha) return scriptSha;
        scriptSha = await loadScript();
        return scriptSha;
}

function getClientKey(req) {
    const apiKey = req.headers["x-api-key"];
    if (apiKey) return String(apiKey);

    const auth = req.headers.authorization;
    if (auth) return auth;

    return req.ip || req.socket?.remoteAddress || "anonymous";
}

async function consumeToken(clientKey, cost = 1) {
    const key = `${KEY_PREFIX}${clientKey}`;
    const now = Date.now() / 1000;
    const args = [BUCKET_CAPACITY, REFILL_RATE, now, cost];

    let result;
    try {
        const sha = await ensureScriptLoaded();
        result = await client.evalsha(sha, 1, key, ...args);
    } catch (err) {
        if (!err.message?.includes("NOSCRIPT")) throw err;
        scriptSha = null;
        const sha = await ensureScriptLoaded();
        result = await client.evalsha(sha, 1, key, ...args);
    }

    const allowed = Number(result[0]) === 1;
    const remaining = Number(result[1]);
    const retryAfter = Number(result[2]);

    return { allowed, remaining, retryAfter };
}

const rateLimiter = async (req, res, next) => {
    try {
        if (client.status !== "ready") {
            await client.connect();
        }

        const clientKey = getClientKey(req);
        const { allowed, remaining, retryAfter } = await consumeToken(clientKey);

        res.setHeader("X-RateLimit-Limit", BUCKET_CAPACITY);
        res.setHeader("X-RateLimit-Remaining", Math.max(0, remaining));

        if (allowed) {
            return next();
        }

        res.setHeader("X-RateLimit-Queued", "true");
        res.setHeader("Retry-After", retryAfter);

        const queueStart = Date.now();
        let lastRemaining = remaining;
        let lastRetryAfter = retryAfter;

        while (Date.now() - queueStart < MAX_QUEUE_WAIT_MS) {
            await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));

            const result = await consumeToken(clientKey);
            lastRemaining = result.remaining;
            lastRetryAfter = result.retryAfter;

            res.setHeader("X-RateLimit-Remaining", Math.max(0, result.remaining));
            res.setHeader("Retry-After", result.retryAfter);

            if (result.allowed) {
                return next();
            }
        }

        res.setHeader("X-RateLimit-Remaining", Math.max(0, lastRemaining));
        return res.status(429).json({
            error: "Too many requests",
            message: "Request queued but rate limit still exceeded. Try again later.",
            retryAfter: lastRetryAfter,
            queuedMs: Date.now() - queueStart,
        });
    } catch (err) {
        console.error("[RateLimiter] Redis unavailable — allowing request:", err.message);
        next();
    }
};

module.exports = { rateLimiter, consumeToken, getClientKey };
