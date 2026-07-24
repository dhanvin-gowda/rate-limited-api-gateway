jest.mock("../../../packages/shared/redisClient", () => ({
    client: {
        status: "ready",
        connect: jest.fn().mockResolvedValue(undefined),
        script: jest.fn().mockResolvedValue("sha-123"),
        evalsha: jest.fn().mockResolvedValue([1, 4, 0]),
    },
    loadScript: jest.fn().mockResolvedValue("sha-123"),
}));

const express = require("express");
const request = require("supertest");
const { rateLimiter } = require("../src/middleware/rateLimiter.middleware");
const { client } = require("../../../packages/shared/redisClient");

describe("rateLimiter middleware", () => {
    it("allows the request and sets rate-limit headers when Redis allows the token", async () => {
        const req = { headers: {}, ip: "127.0.0.1" };
        const res = {
            setHeader: jest.fn(),
            status: jest.fn().mockReturnThis(),
            json: jest.fn(),
        };
        const next = jest.fn();

        await rateLimiter(req, res, next);

        expect(res.setHeader).toHaveBeenCalledWith("X-RateLimit-Limit", expect.any(Number));
        expect(next).toHaveBeenCalledTimes(1);
        expect(res.status).not.toHaveBeenCalled();
    });

    it("queues and retries when Redis denies, then allows on refill", async () => {
        client.evalsha
            .mockResolvedValueOnce([0, 0, 2])
            .mockResolvedValueOnce([1, 3, 0]);

        const app = express();
        app.use(rateLimiter);
        app.get("/ping", (req, res) => {
            res.json({ ok: true });
        });

        const response = await request(app).get("/ping").set("x-api-key", "blocked");

        expect(response.status).toBe(200);
        expect(response.body.ok).toBe(true);
        expect(response.headers["x-ratelimit-queued"]).toBe("true");
    });
});
