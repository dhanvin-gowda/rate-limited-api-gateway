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

    it("returns 429 with retry headers when Redis denies the request", async () => {
        client.evalsha.mockResolvedValueOnce([0, 0, 2]);

        const app = express();
        app.use(rateLimiter);
        app.get("/ping", (req, res) => {
            res.json({ ok: true });
        });

        const response = await request(app).get("/ping").set("x-api-key", "blocked");

        expect(response.status).toBe(429);
        expect(response.body.error).toBe("Too many requests");
        expect(response.headers["retry-after"]).toBe("2");
    });
});
