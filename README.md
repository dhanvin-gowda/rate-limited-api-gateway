# Rate-limited API Gateway

Local development:

- Start Redis (used by the gateway worker and rate limiter):

```powershell
docker compose up -d redis
```

- Run the gateway tests:

```powershell
cd services/gateway
pnpm test -- --runInBand
```

Troubleshooting Docker pull errors

- The default development command now starts only Redis, so the optional monitoring stack is no longer required for local app development.

- If `docker compose up` fails to pull `redis:7-alpine` (HTTP/registry errors), try pulling a different tag:

```powershell
docker pull redis:7
docker run -d --name rlpg_redis -p 6379:6379 redis:7
```

- If you are behind a corporate proxy or have network restrictions, ensure Docker is configured to use the proxy and that TLS interception is not downgrading requests. As a quick workaround you can run Redis with WSL or install locally.

- To start Grafana/Prometheus/Nginx when Docker Hub access is available, run:

```powershell
docker compose --profile monitoring up -d
```

- On Windows PowerShell, separate commands with `;` instead of `&&`.


