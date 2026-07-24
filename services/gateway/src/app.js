const express = require("express");
const { router: completionRouter } = require("./routes/completion.routes");
const { rateLimiter } = require("./middleware/rateLimiter.middleware");
const { metricsMiddleware, metricsHandler } = require("./metrics");
const { getSystemStatus, getChatHistory } = require("./controllers/systemStatusController");

const app = express();

app.set("trust proxy", 1);
app.use(express.json());

// Enable CORS for frontend client
app.use((req, res, next) => {
    res.header("Access-Control-Allow-Origin", "*");
    res.header("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept, Authorization, x-api-key");
    res.header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
    res.header("Access-Control-Expose-Headers", "X-RateLimit-Limit, X-RateLimit-Remaining, Retry-After, X-Cache");
    if (req.method === "OPTIONS") {
        return res.sendStatus(200);
    }
    next();
});

app.use(metricsMiddleware);

// System Status & Chat History endpoints (unlimited)
app.get("/api/system-status", getSystemStatus);
app.get("/api/chat-history", getChatHistory);

// Rate limit all other completion API routes
app.use("/api", rateLimiter, completionRouter);

// Basic health check route
app.get("/health", (req, res) => {
    res.json({ status: "OK", service: "gateway" });
});

app.get("/metrics", metricsHandler);

module.exports = app;