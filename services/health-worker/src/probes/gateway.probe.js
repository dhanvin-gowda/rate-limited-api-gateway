const net = require("net");

const GATEWAY_PORTS = [8000, 8001, 8002];

async function checkPort(port, timeout = 2000) {
    return new Promise((resolve) => {
        const socket = new net.Socket();
        let settled = false;

        const done = (status, details) => {
            if (settled) return;
            settled = true;
            socket.destroy();
            resolve({ port, status, details });
        };

        socket.setTimeout(timeout);

        socket.on("connect", () => {
            done("healthy", { port, reachable: true });
        });

        socket.on("timeout", () => {
            done("unhealthy", { port, reachable: false, reason: "timeout" });
        });

        socket.on("error", (err) => {
            done("unhealthy", { port, reachable: false, reason: err.code || err.message });
        });

        socket.connect(port, "127.0.0.1");
    });
}

async function checkGatewayHealth() {
    const results = await Promise.all(GATEWAY_PORTS.map((port) => checkPort(port)));

    const gateways = results.map((r) => ({
        name: `gateway:${r.port}`,
        status: r.status,
        details: r.details,
        checkedAt: new Date().toISOString(),
    }));

    const healthyCount = gateways.filter((g) => g.status === "healthy").length;

    return {
        gateways,
        healthyCount,
        totalCount: gateways.length,
        overallStatus: healthyCount === 0 ? "unhealthy" : healthyCount < gateways.length ? "degraded" : "healthy",
    };
}

module.exports = { checkGatewayHealth };
