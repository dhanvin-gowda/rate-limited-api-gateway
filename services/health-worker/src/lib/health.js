const { redis } = require("../lib/redis");
const { checkHealth: checkDeepSeekHealth } = require("../probes/deepseek.probe");
const { checkHealth: checkGeminiHealth } = require("../probes/gemini.probe");
const { checkHealth: checkGemmaHealth } = require("../probes/gemma.probe");
const { checkHealth: checkGroqHealth } = require("../probes/groq.probe");
const { checkHealth: checkOpenRouterHealth } = require("../probes/openrouter.probe");
const { checkGatewayHealth } = require("../probes/gateway.probe");

function createCheck(name, status, details = {}) {
    return {
        name,
        status,
        details,
        checkedAt: new Date().toISOString(),
    };
}

async function runHealthChecks(options = {}) {
    const providerChecks = await Promise.all([
        (async () => {
            const result = await checkDeepSeekHealth();
            return createCheck("provider:deepseek", result.status, result.details);
        })(),
        (async () => {
            const result = await checkGeminiHealth();
            return createCheck("provider:gemini", result.status, result.details);
        })(),
        (async () => {
            const result = await checkGemmaHealth();
            return createCheck("provider:gemma", result.status, result.details);
        })(),
        (async () => {
            const result = await checkGroqHealth();
            return createCheck("provider:groq", result.status, result.details);
        })(),
        (async () => {
            const result = await checkOpenRouterHealth();
            return createCheck("provider:openrouter", result.status, result.details);
        })(),
    ]);

    const redisClient = options.redis || redis;
    const bullmqClient = options.bullmq || { available: true };
    const breaker = options.circuitBreaker || { status: "closed" };

    const redisCheck = await (async () => {
        try {
            const result = await redisClient.ping?.();
            return createCheck("redis", result === "PONG" ? "healthy" : "degraded", {
                result: result || "unavailable",
            });
        } catch (error) {
            return createCheck("redis", "unhealthy", { error: error.message });
        }
    })();

    const bullmqCheck = await (async () => {
        try {
            const available = bullmqClient.available !== false;
            return createCheck("bullmq", available ? "healthy" : "degraded", {
                available,
                queueName: process.env.JOB_QUEUE_NAME || "completion-jobs",
            });
        } catch (error) {
            return createCheck("bullmq", "unhealthy", { error: error.message });
        }
    })();

    const circuitBreakerCheck = await (async () => {
        try {
            const state = breaker.status || "closed";
            const status = state === "closed" ? "healthy" : "degraded";
            return createCheck("circuitBreaker", status, { state });
        } catch (error) {
            return createCheck("circuitBreaker", "unhealthy", { error: error.message });
        }
    })();

    let gatewayCheck = createCheck("gateways", "healthy", { note: "skipped" });
    try {
        const gwResult = await checkGatewayHealth();
        gatewayCheck = createCheck("gateways", gwResult.overallStatus, {
            healthyCount: gwResult.healthyCount,
            totalCount: gwResult.totalCount,
            gateways: gwResult.gateways,
        });
    } catch (error) {
        gatewayCheck = createCheck("gateways", "unhealthy", { error: error.message });
    }

    const checks = {
        redis: redisCheck,
        bullmq: bullmqCheck,
        gateways: gatewayCheck,
        providers: providerChecks,
        circuitBreaker: circuitBreakerCheck,
    };

    const statuses = Object.values(checks)
        .flatMap((value) => Array.isArray(value) ? value : [value])
        .map((check) => check.status);

    const overallStatus = statuses.includes("unhealthy") ? "unhealthy" : statuses.includes("degraded") ? "degraded" : "healthy";

    return {
        overallStatus,
        timestamp: new Date().toISOString(),
        checks,
    };
}

module.exports = { runHealthChecks, createCheck };
