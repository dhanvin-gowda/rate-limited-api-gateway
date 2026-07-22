const http = require('http');

const target = process.env.BASE_URL || 'http://127.0.0.1:8001';
const concurrency = Number(process.env.CONCURRENCY || '20');
const totalRequests = Number(process.env.TOTAL_REQUESTS || '100');

function sendRequest(index) {
  const payload = JSON.stringify({
    message: 'Explain the importance of fast language models in a concise way.',
    model: 'fallback',
  });

  const req = http.request(
    `${target}/api/completion`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': `tenant-${index}`,
      },
    },
    (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          process.stdout.write('.');
        } else {
          process.stdout.write(`x(${res.statusCode})`);
        }
      });
    }
  );

  req.on('error', (err) => {
    console.error(`\nrequest ${index} failed: ${err.message}`);
  });

  req.write(payload);
  req.end();
}

const start = Date.now();
let completed = 0;
let inFlight = 0;
let index = 0;

function runNext() {
  while (inFlight < concurrency && index < totalRequests) {
    inFlight += 1;
    sendRequest(index + 1);
    index += 1;
  }

  if (index >= totalRequests) {
    if (inFlight === 0) {
      const duration = ((Date.now() - start) / 1000).toFixed(2);
      console.log(`\nCompleted ${totalRequests} requests in ${duration}s`);
    }
    return;
  }
}

setInterval(() => {
  if (completed >= totalRequests) {
    const duration = ((Date.now() - start) / 1000).toFixed(2);
    console.log(`\nCompleted ${totalRequests} requests in ${duration}s`);
    process.exit(0);
  }
}, 50);

const originalSendRequest = sendRequest;
sendRequest = (requestIndex) => {
  originalSendRequest(requestIndex);
  setTimeout(() => {
    completed += 1;
    inFlight -= 1;
    runNext();
  }, 150);
};

runNext();
