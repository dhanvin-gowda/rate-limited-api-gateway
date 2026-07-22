const promClient = require("prom-client");

promClient.collectDefaultMetrics({ prefix: "gateway_" });

const httpRequestsTotal = new promClient.Counter({
    name: "gateway_http_requests_total",
    help: "Total HTTP requests received by the gateway",
    labelNames: ["method", "route", "status"],
});

const httpRequestDurationMs = new promClient.Histogram({
    name: "gateway_http_request_duration_ms",
    help: "HTTP request latency in milliseconds",
    labelNames: ["method", "route", "status"],
});

const activeConnections = new promClient.Gauge({
    name: "gateway_active_connections",
    help: "Current number of active gateway connections",
});

function metricsMiddleware(req, res, next) {
    const start = Date.now();
    activeConnections.inc();

    res.on("finish", () => {
        const duration = Date.now() - start;
        const route = req.route?.path || req.path || "unknown";
        const status = res.statusCode.toString();

        httpRequestsTotal.inc({ method: req.method, route, status });
        httpRequestDurationMs.observe({ method: req.method, route, status }, duration);
        activeConnections.dec();
    });

    next();
}

function metricsHandler(req, res) {
    res.set("Content-Type", promClient.register.contentType);
    promClient.register.metrics().then((metrics) => res.end(metrics)).catch((err) => {
        res.status(500).end(err.message);
    });
}

module.exports = { metricsMiddleware, metricsHandler };
