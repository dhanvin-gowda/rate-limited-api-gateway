const Redis = require("ioredis");
const dotenv = require("dotenv");
const path = require("path");
const fs = require("fs");

let currentDir = __dirname;
let envPath = null;
while (currentDir) {
    const potentialPath = path.join(currentDir, ".env");
    if (fs.existsSync(potentialPath)) {
        envPath = potentialPath;
        break;
    }
    const parentDir = path.dirname(currentDir);
    if (parentDir === currentDir) break;
    currentDir = parentDir;
}

if (envPath) dotenv.config({ path: envPath }); else dotenv.config();

const client = new Redis(process.env.REDIS_URL || process.env.REDIS || "redis://127.0.0.1:6379", {
    lazyConnect: true,
    maxRetriesPerRequest: 1,
    reconnectOnError: () => false,
});

client.on("error", (err) => {
    if (process.env.NODE_ENV !== "test") console.warn("[Redis] Client warning:", err.message);
});

// Simple helper methods covering requested operations
const strings = {
    get: (key) => client.get(key),
    set: (key, val, ttlSeconds) => (ttlSeconds ? client.setex(key, ttlSeconds, val) : client.set(key, val)),
    incr: (key) => client.incr(key),
    decr: (key) => client.decr(key),
};

const ttl = {
    expire: (key, seconds) => client.expire(key, seconds),
    ttl: (key) => client.ttl(key),
};

const atomic = {
    incr: (key) => client.incr(key),
    decr: (key) => client.decr(key),
};

const hashes = {
    hgetall: (key) => client.hgetall(key),
    hmset: (key, obj) => client.hmset(key, obj),
};

const lists = {
    lpush: (key, val) => client.lpush(key, val),
    rpop: (key) => client.rpop(key),
};

const zsets = {
    zadd: (key, score, member) => client.zadd(key, score, member),
    zremrangebyscore: (key, min, max) => client.zremrangebyscore(key, min, max),
    zcount: (key, min, max) => client.zcount(key, min, max),
};

const tx = {
    multi: () => client.multi(),
};

// Token bucket Lua script (exported so callers can use it)
const TOKEN_BUCKET_SCRIPT = `
local key = KEYS[1]
local capacity = tonumber(ARGV[1])
local refill_rate = tonumber(ARGV[2])
local now = tonumber(ARGV[3])
local cost = tonumber(ARGV[4])

local data = redis.call("HMGET", key, "tokens", "last_refill")
local tokens = tonumber(data[1])
local last_refill = tonumber(data[2])

if tokens == nil then
  tokens = capacity
  last_refill = now
end

local elapsed = math.max(0, now - last_refill)
tokens = math.min(capacity, tokens + (elapsed * refill_rate))

if tokens < cost then
  local retry_after = math.ceil((cost - tokens) / refill_rate)
  redis.call("HMSET", key, "tokens", tokens, "last_refill", now)
  redis.call("PEXPIRE", key, math.ceil((capacity / refill_rate) * 1000) + 1000)
  return {0, math.floor(tokens), retry_after}
end

tokens = tokens - cost
redis.call("HMSET", key, "tokens", tokens, "last_refill", now)
redis.call("PEXPIRE", key, math.ceil((capacity / refill_rate) * 1000) + 1000)
return {1, math.floor(tokens), 0}
`;

async function loadScript() {
    try {
        const sha = await client.script("LOAD", TOKEN_BUCKET_SCRIPT);
        return sha;
    } catch (err) {
        throw err;
    }
}

module.exports = {
    client,
    strings,
    ttl,
    atomic,
    hashes,
    lists,
    zsets,
    tx,
    TOKEN_BUCKET_SCRIPT,
    loadScript,
};

// Also export a BullMQ-friendly connection option (URL) so queues/workers can use same backend.
module.exports.connection = { url: process.env.REDIS_URL || process.env.REDIS || "redis://127.0.0.1:6379" };
