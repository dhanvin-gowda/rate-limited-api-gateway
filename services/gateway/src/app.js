const express = require("express");
const { router: completionRouter } = require("./routes/completion.routes");
const { rateLimiter } = require("./middleware/rateLimiter.middleware");
const { metricsMiddleware, metricsHandler } = require("./metrics");

const app = express();

app.set("trust proxy", 1);
app.use(express.json());
app.use(metricsMiddleware);

// Rate limit all API routes
app.use("/api", rateLimiter, completionRouter);

// Basic health check route
app.get("/health", (req, res) => {
    res.json({ status: "OK", service: "gateway" });
});

app.get("/metrics", metricsHandler);

module.exports = app;