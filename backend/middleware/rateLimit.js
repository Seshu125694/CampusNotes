function createRateLimiter({ windowMs, max, message, keyGenerator }) {
  const hits = new Map();

  // Periodically prune expired buckets
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits.entries()) {
      if (now > entry.resetAt) {
        hits.delete(key);
      }
    }
  }, Math.max(windowMs, 30000));
  if (typeof timer.unref === 'function') timer.unref();

  return function rateLimitMiddleware(req, res, next) {
    const key = keyGenerator ? keyGenerator(req) : `${req.ip || '127.0.0.1'}:${req.baseUrl || ''}`;
    const now = Date.now();
    let entry = hits.get(key);

    if (!entry || now > entry.resetAt) {
      entry = { count: 0, resetAt: now + windowMs };
    }

    entry.count += 1;
    hits.set(key, entry);

    const remaining = Math.max(0, max - entry.count);
    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(entry.resetAt / 1000)));

    if (entry.count > max) {
      const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        error: message || `Too many requests. Please retry in ${retryAfterSec} seconds.`,
      });
    }

    return next();
  };
}

const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 25,
  message: 'Too many authentication attempts. Please wait a few minutes before retrying.',
});

const apiLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 300,
  message: 'Rate limit exceeded. Slow down requests and try again shortly.',
});

module.exports = {
  createRateLimiter,
  authLimiter,
  apiLimiter,
};
