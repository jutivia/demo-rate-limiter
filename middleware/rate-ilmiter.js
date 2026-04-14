const { WINDOW_SIZE, RATE_LIMIT } = require("../config");

// KEYS[1] = current window key
// KEYS[2] = previous window key
//
// ARGV[1] = window size in seconds
// ARGV[2] = rate limit
// ARGV[3] = elapsed seconds in current window
const RATE_LIMIT_SCRIPT = `
local currentKey = KEYS[1]
local previousKey = KEYS[2]

local windowSize = tonumber(ARGV[1])
local rateLimit = tonumber(ARGV[2])
local elapsed = tonumber(ARGV[3])

-- Read previous window count
local previousCount = tonumber(redis.call("GET", previousKey)) or 0

-- Increment current window count
local currentCount = redis.call("INCR", currentKey)

-- Ensure current window key expires automatically
if currentCount == 1 then
  redis.call("EXPIRE", currentKey, windowSize * 2)
end

-- Overlap of previous window still affecting the sliding window
local overlap = (windowSize - elapsed) / windowSize
if overlap < 0 then
  overlap = 0
end

local weighted = currentCount + (previousCount * overlap)
local allowed = 1

if weighted > rateLimit then
  allowed = 0
end

-- TTL for headers/debugging
local ttl = redis.call("TTL", currentKey)
if ttl < 0 then
  ttl = windowSize - elapsed
end

return { allowed, weighted, ttl }
`;

const createMiddleware = (client) => async (req, res, next) => {
  try {
    const ip = req.ip;
    const now = Math.floor(Date.now() / 1000);

    const currentWindow = Math.floor(now / WINDOW_SIZE);
    const previousWindow = currentWindow - 1;
    const elapsedInWindow = now % WINDOW_SIZE;

    const currentKey = `rate_limit:${ip}:${currentWindow}`;
    const previousKey = `rate_limit:${ip}:${previousWindow}`;

    const result = await client.eval(RATE_LIMIT_SCRIPT, 2, currentKey, previousKey, String(WINDOW_SIZE), String(RATE_LIMIT), String(elapsedInWindow));

    const [allowed, weightedSum, ttl] = result;

    res.setHeader("X-RateLimit-Limit", RATE_LIMIT);
    res.setHeader("X-RateLimit-Remaining", Math.max(0, RATE_LIMIT - Math.ceil(weightedSum)));
    console.log('TTL from script:', WINDOW_SIZE - elapsedInWindow, weightedSum, ttl);
    res.setHeader("X-RateLimit-Reset", WINDOW_SIZE - elapsedInWindow);

    if (Number(allowed) === 0) {
      return res.status(429).send("Too Many Requests");
    }

    next();
  } catch (error) {
    console.error("Error in rate limiting middleware:", error);
    res.status(500).send("Internal Server Error");
  }
};

module.exports = { createMiddleware };