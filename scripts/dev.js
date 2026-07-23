const { spawn } = require("child_process");
const net = require("net");

const rootDir = process.cwd();
const services = [
  { name: "gateway", command: "pnpm --filter @gateway/gateway run dev" },
  { name: "worker", command: "pnpm --filter @gateway/worker run dev" },
  { name: "health-worker", command: "pnpm --filter @gateway/health-worker run dev" },
  { name: "frontend", command: "pnpm --filter @gateway/frontend run dev" },
];

function run(command, options = {}) {
  const env = {
    ...process.env,
    ...(options.env || {}),
  };

  return spawn(command, {
    cwd: rootDir,
    stdio: "inherit",
    shell: true,
    env,
    ...options,
  });
}

function findAvailablePort(startPort = 8001) {
  return new Promise((resolve, reject) => {
    const tryPort = (port) => {
      const server = net.createServer();
      server.unref();
      server.on("error", (err) => {
        if (err.code === "EADDRINUSE") {
          tryPort(port + 1);
        } else {
          reject(err);
        }
      });

      server.listen(port, "127.0.0.1", () => {
        server.close(() => resolve(port));
      });

      server.on("error", (err) => {
        if (err.code === "EADDRINUSE") {
          tryPort(port + 1);
        }
      });
    };

    tryPort(startPort);
  });
}

async function startDockerRedis() {
  const cleanup = run("docker rm -f rlpg_redis", { stdio: "ignore" });
  cleanup.on("exit", () => {
    const docker = run("docker compose up --build -d redis");
    docker.on("exit", (code) => {
      if (code !== 0) {
        console.error("Redis startup failed.");
        process.exit(code || 1);
      }
      startServices();
    });
  });
}

async function startServices() {
  const gatewayPort = await findAvailablePort(8001);

  const children = services.map(({ name, command }) => {
    const env = name === "gateway"
      ? { ...process.env, GATEWAY_PORT: String(gatewayPort), PORT: String(gatewayPort) }
      : process.env;

    console.log(`[dev] starting ${name} on port ${name === "gateway" ? gatewayPort : "default"}`);
    const child = run(`${command}`, { env });
    child.on("exit", (code) => {
      if (code !== 0 && code !== null) {
        console.error(`[dev] ${name} exited with code ${code}`);
      }
    });
    return child;
  });

  const stop = () => {
    children.forEach((child) => {
      if (!child.killed) {
        child.kill("SIGINT");
      }
    });
    process.exit(0);
  };

  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}

startDockerRedis();
