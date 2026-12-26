// A small limiter: at most `max` requests per `windowMs` for each visitor (by IP address).
// On Vercel each server instance keeps its own count, which is enough to protect a free quota.
export function rateLimit({ windowMs, max, message }) {
  const hits = new Map();

  return (req, res, next) => {
    const now = Date.now();
    const key = req.ip || "unknown";

    // Forget visitors whose window has ended, so the map cannot grow forever
    if (hits.size > 1000) {
      for (const [id, entry] of hits) {
        if (entry.reset < now) hits.delete(id);
      }
    }

    const entry = hits.get(key);
    if (!entry || entry.reset < now) {
      hits.set(key, { count: 1, reset: now + windowMs });
      return next();
    }

    entry.count += 1;
    if (entry.count > max) {
      res.set("Retry-After", String(Math.ceil((entry.reset - now) / 1000)));
      return res.status(429).json({ message });
    }
    next();
  };
}
