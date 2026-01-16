type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  resetAt: number;
};

const buckets: Map<string, number[]> = new Map();

export function checkRateLimit(key: string, params: { limit: number; windowMs: number; now?: number }): RateLimitResult {
  const now = typeof params.now === "number" ? params.now : Date.now();
  const windowStart = now - params.windowMs;

  const existing = buckets.get(key) ?? [];
  const recent = existing.filter((ts) => ts >= windowStart);

  const allowed = recent.length < params.limit;
  if (allowed) {
    recent.push(now);
  }

  buckets.set(key, recent);

  const oldest = recent.length > 0 ? recent[0] : now;
  const resetAt = oldest + params.windowMs;
  const remaining = Math.max(0, params.limit - recent.length);

  return { allowed, remaining, resetAt };
}

export function resetRateLimiter(): void {
  buckets.clear();
}

export default { checkRateLimit, resetRateLimiter };

