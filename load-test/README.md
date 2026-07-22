# Load Testing

Run the concurrent load test with:

```bash
k6 run load-test/k6/scenarios/concurrent-requests.js
```

Optional environment overrides:

```bash
BASE_URL=http://127.0.0.1:8080 NUM_USERS=120 DURATION_SECONDS=30 k6 run load-test/k6/scenarios/concurrent-requests.js
```
