const buckets = new Map<string, number[]>();

/**
 * Sliding-window rate limiter.
 * Complexity: O(k) per request where k <= maxRequests.
 */
export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  if (process.env.DISABLE_RATE_LIMIT_FOR_TEST === "true") {
    return { allowed: true, retryAfterSec: 0 };
  }
  const now = Date.now();
  const cutoff = now - windowMs;
  const existing = (buckets.get(key) ?? []).filter((ts) => ts > cutoff);

  if (existing.length >= maxRequests) {
    const oldest = existing[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    buckets.set(key, existing);
    return { allowed: false, retryAfterSec };
  }

  existing.push(now);
  buckets.set(key, existing);
  return { allowed: true, retryAfterSec: 0 };
}

export function clearRateLimitForTests(): void {
  buckets.clear();
}
