const { fork } = require("child_process");
const path = require("path");
const net = require("net");

const GATEWAY_PORTS = [8000, 8001, 8002];

function isPortAvailable(port) {
    return new Promise((resolve) => {
        const server = net.createServer();
        server.unref();
        server.on("error", () => resolve(false));
        server.listen(port, "127.0.0.1", () => {
            server.close(() => resolve(true));
        });
    });
}

function waitForPort(port, timeout = 15000) {
    return new Promise((resolve, reject) => {
        const start = Date.now();
        const check = () => {
            const socket = new net.Socket();
            socket.setTimeout(1000);
            socket.once("connect", () => {
                socket.destroy();
                resolve(true);
            });
            socket.once("error", () => {
                socket.destroy();
                if (Date.now() - start > timeout) {
                    reject(new Error(`Gateway on port ${port} failed to start within ${timeout}ms`));
                } else {
                    setTimeout(check, 300);
                }
            });
            socket.once("timeout", () => {
                socket.destroy();
                if (Date.now() - start > timeout) {
                    reject(new Error(`Gateway on port ${port} failed to start within ${timeout}ms`));
                } else {
                    setTimeout(check, 300);
                }
            });
            socket.connect(port, "127.0.0.1");
        };
        check();
    });
}

function startGatewayCluster(ports = GATEWAY_PORTS) {
    const indexFile = path.join(__dirname, "index.js");
    const children = [];

    const spawnGateway = (port) => {
        return new Promise((resolve, reject) => {
            const child = fork(indexFile, [], {
                env: { ...process.env, PORT: String(port) },
                stdio: "inherit",
            });

            child.on("error", (err) => {
                console.error(`[cluster] Gateway on port ${port} error:`, err.message);
            });

            child.on("exit", (code, signal) => {
                console.warn(`[cluster] Gateway on port ${port} exited (code=${code}, signal=${signal})`);
            });

            waitForPort(port)
                .then(() => {
                    console.log(`[cluster] Gateway on port ${port} ready`);
                    resolve(child);
                })
                .catch(reject);

            children.push({ port, process: child });
        });
    };

    const startAll = async () => {
        const results = [];
        for (const port of ports) {
            const available = await isPortAvailable(port);
            if (!available) {
                console.warn(`[cluster] Port ${port} is already in use, skipping`);
                continue;
            }
            const child = await spawnGateway(port);
            results.push({ port, process: child });
        }
        console.log(`[cluster] Started ${results.length} gateways on ports: ${results.map((r) => r.port).join(", ")}`);
        return results;
    };

    const stopAll = () => {
        children.forEach(({ port, process: child }) => {
            if (!child.killed) {
                console.log(`[cluster] Stopping gateway on port ${port}`);
                child.kill("SIGINT");
            }
        });
    };

    process.on("SIGINT", stopAll);
    process.on("SIGTERM", stopAll);

    return { startAll, stopAll, children };
}

module.exports = { startGatewayCluster, GATEWAY_PORTS };
