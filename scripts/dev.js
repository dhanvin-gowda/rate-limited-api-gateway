const { spawn } = require("child_process");
const net = require("net");

const rootDir = process.cwd();

const GATEWAY_PORTS = [8000, 8001, 8002];

const services = [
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

function killProcessOnPort(port) {
  const { execSync } = require("child_process");
  try {
    const stdout = execSync(`netstat -ano | findstr ":${port} "`, { encoding: "utf8", timeout: 3000 });
    const pids = new Set();
    for (const line of stdout.trim().split("\n")) {
      const parts = line.trim().split(/\s+/);
      const pid = parts[parts.length - 1];
      if (pid && pid !== "0") pids.add(pid);
    }
    for (const pid of pids) {
      try {
        execSync(`taskkill /F /T /PID ${pid}`, { stdio: "ignore" });
        console.log(`[dev] Killed stale process tree ${pid} on port ${port}`);
      } catch { }
    }
  } catch { }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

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

async function startGateways() {
  const gatewayChildren = [];

  for (const port of GATEWAY_PORTS) {
    killProcessOnPort(port);
  }

  await sleep(1500);

  for (const port of GATEWAY_PORTS) {
    const available = await isPortAvailable(port);
    if (!available) {
      console.warn(`[dev] Port ${port} already in use, skipping gateway on ${port}`);
      continue;
    }

    console.log(`[dev] Starting gateway on port ${port}`);
    const child = run("pnpm --filter @gateway/gateway run dev", {
      env: { ...process.env, PORT: String(port), GATEWAY_PORT: String(port) },
    });

    child.on("exit", (code) => {
      if (code !== 0 && code !== null) {
        console.error(`[dev] gateway:${port} exited with code ${code}`);
      }
    });

    gatewayChildren.push(child);

    try {
      await waitForPort(port);
      console.log(`[dev] Gateway on port ${port} is ready`);
    } catch (err) {
      console.warn(`[dev] ${err.message}`);
    }
  }

  if (gatewayChildren.length === 0) {
    console.error("[dev] No gateways could be started");
  } else {
    console.log(`[dev] ${gatewayChildren.length} gateways running on ports: ${GATEWAY_PORTS.join(", ")}`);
  }

  return gatewayChildren;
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
  const gatewayChildren = await startGateways();

  const otherChildren = services.map(({ name, command }) => {
    console.log(`[dev] starting ${name}`);
    const child = run(command);
    child.on("exit", (code) => {
      if (code !== 0 && code !== null) {
        console.error(`[dev] ${name} exited with code ${code}`);
      }
    });
    return child;
  });

  const allChildren = [...gatewayChildren, ...otherChildren];

  const stop = () => {
    allChildren.forEach((child) => {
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
