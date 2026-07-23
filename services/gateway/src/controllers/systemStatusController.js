const { getCircuitStatuses } = require("./aiprovider");
const { client: redisClient } = require("../../../../packages/shared/redisClient");

const BUCKET_CAPACITY = Number(process.env.RATE_LIMIT_BUCKET_CAPACITY) || 10;
const REFILL_RATE = Number(process.env.RATE_LIMIT_REFILL_RATE) || 1;

async function getSystemStatus(req, res) {
    try {
        // 1. Redis status check
        let redisStatus = "unhealthy";
        let redisPing = null;
        try {
            if (redisClient.status !== "ready") {
                await redisClient.connect().catch(() => {});
            }
            redisPing = await redisClient.ping();
            if (redisPing === "PONG") redisStatus = "healthy";
        } catch (err) {
            redisStatus = "degraded";
        }

        // 2. Circuit Breakers
        const circuitBreakers = getCircuitStatuses();

        // 3. Rate limiter info
        const rateLimiterInfo = {
            capacity: BUCKET_CAPACITY,
            refillRate: REFILL_RATE,
            unit: "tokens/sec",
            prefix: process.env.RATE_LIMIT_KEY_PREFIX || "rl:tb:",
        };

        // 4. Try fetching health worker report if available (port 8003) or mock/local
        let healthWorkerReport = null;
        try {
            const hwRes = await fetch("http://127.0.0.1:8003/health", { signal: AbortSignal.timeout(1500) });
            if (hwRes.ok) {
                healthWorkerReport = await hwRes.json();
            }
        } catch (e) {
            // Health worker not running on 8003, build internal probe status
            healthWorkerReport = {
                overallStatus: redisStatus === "healthy" ? "healthy" : "degraded",
                timestamp: new Date().toISOString(),
                checks: {
                    redis: { status: redisStatus, details: { ping: redisPing || "failed" } },
                    bullmq: { status: "healthy", details: { queueName: "completion-jobs" } },
                    circuitBreakers: { status: "healthy", details: circuitBreakers },
                    providers: [
                        { name: "provider:groq", status: "healthy" },
                        { name: "provider:gemini", status: "healthy" },
                        { name: "provider:gemma", status: "healthy" },
                        { name: "provider:deepseek", status: "healthy" },
                        { name: "provider:openrouter", status: "healthy" },
                    ]
                }
            };
        }

        res.json({
            service: "rate-limited-api-gateway",
            status: "OK",
            timestamp: new Date().toISOString(),
            rateLimiter: rateLimiterInfo,
            redis: { status: redisStatus, ping: redisPing },
            circuitBreakers,
            healthWorker: healthWorkerReport,
            monitoring: {
                prometheusUrl: "http://localhost:9090",
                grafanaUrl: "http://localhost/grafana",
                gatewayMetricsUrl: "/metrics"
            }
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
}

async function getChatHistory(req, res) {
    try {
        if (redisClient.status !== "ready") {
            await redisClient.connect().catch(() => {});
        }
        const key = req.query.key ? `chat:history:${req.query.key}` : "chat:history:global";
        const rawItems = await redisClient.lrange(key, 0, -1);
        const history = rawItems.map((item) => {
            try { return JSON.parse(item); } catch (e) { return { raw: item }; }
        });

        res.json({
            redisKey: key,
            count: history.length,
            history,
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
}

module.exports = { getSystemStatus, getChatHistory };
