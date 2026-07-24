import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import http from 'node:http'

const GATEWAY_PORTS = [8000, 8001, 8002];
let currentIndex = 0;

function getNextTarget() {
  const port = GATEWAY_PORTS[currentIndex % GATEWAY_PORTS.length];
  currentIndex++;
  return { host: 'localhost', port };
}

function roundRobinProxy() {
  return {
    name: 'round-robin-gateway',
    configureServer(server) {
      const handler = (req, res) => {
        const { host, port } = getNextTarget();
        const proxyReq = http.request(
          { hostname: host, port, path: req.url, method: req.method, headers: req.headers },
          (proxyRes) => {
            res.writeHead(proxyRes.statusCode, proxyRes.headers);
            proxyRes.pipe(res, { end: true });
          }
        );
        proxyReq.on('error', (err) => {
          console.error(`[proxy] error forwarding to ${host}:${port}: ${err.message}`);
          res.writeHead(502);
          res.end('Bad Gateway');
        });
        req.pipe(proxyReq, { end: true });
      };

      server.middlewares.use('/api', handler);
      server.middlewares.use('/health', handler);
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), roundRobinProxy()],
  server: {
    port: 5173,
  }
})
