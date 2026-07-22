const { runHealthChecks } = require("../src/lib/health");

describe("health-worker health checks", () => {
    it("returns a complete report with provider, redis, bullmq, and circuit breaker checks", async () => {
        const report = await runHealthChecks({
            redis: { ping: async () => "PONG" },
            bullmq: { available: true },
            circuitBreaker: { status: "closed" },
        });

        expect(report).toHaveProperty("overallStatus");
        expect(report).toHaveProperty("timestamp");
        expect(report.checks).toEqual(
            expect.objectContaining({
                redis: expect.any(Object),
                bullmq: expect.any(Object),
                providers: expect.any(Array),
                circuitBreaker: expect.any(Object),
            })
        );
        expect(report.checks.providers).toEqual(
            expect.arrayContaining([
                expect.objectContaining({ name: "provider:deepseek" }),
                expect.objectContaining({ name: "provider:gemini" }),
                expect.objectContaining({ name: "provider:gemma" }),
                expect.objectContaining({ name: "provider:groq" }),
                expect.objectContaining({ name: "provider:openrouter" }),
            ])
        );
        expect(report.checks.redis.status).toBe("healthy");
        expect(report.checks.bullmq.status).toBe("healthy");
        expect(report.checks.circuitBreaker.status).toBe("healthy");
    });
});
