import http from 'k6/http';
import { sleep, check } from 'k6';
import { BASE_URL, NUM_USERS, DURATION_SECONDS, REQUEST_TIMEOUT_MS } from '../config.js';

export const options = {
  scenarios: {
    load: {
      executor: 'ramping-arrival-rate',
      startRate: 10,
      timeUnit: '1s',
      preAllocatedVUs: 200,
      maxVUs: 400,
      stages: [
        { target: NUM_USERS, duration: '10s' },
        { target: NUM_USERS, duration: `${DURATION_SECONDS}s` },
      ],
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<1000'],
  },
};

export default function () {
  const payload = JSON.stringify({
    message: 'Explain the importance of fast language models in a concise way.',
    model: 'fallback',
  });

  const headers = { 'Content-Type': 'application/json', 'x-api-key': `tenant-${__VU}` };
  const res = http.post(`${BASE_URL}/api/completion`, payload, { headers, timeout: REQUEST_TIMEOUT_MS });

  check(res, {
    'status is 2xx or 202': (r) => r.status >= 200 && r.status < 300 || r.status === 202,
    'has response body': (r) => !!r.body,
  });

  sleep(0.1);
}
