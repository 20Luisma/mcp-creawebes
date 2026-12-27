export interface RateLimitResult {
  readonly allowed: boolean;
  readonly retryAfterSeconds: number;
}

const DEFAULT_MAX_REQUESTS = 3;
const DEFAULT_WINDOW_MS = 60 * 60 * 1000;
const PRUNE_THRESHOLD = 500;

/** Sliding fixed-window in-memory rate limiter keyed by client IP. */
export class FeedbackRateLimiter {
  private readonly buckets = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private readonly maxRequests = DEFAULT_MAX_REQUESTS,
    private readonly windowMs = DEFAULT_WINDOW_MS,
    private readonly nowFn: () => number = () => Date.now()
  ) {}

  private prune(now: number): void {
    if (this.buckets.size < PRUNE_THRESHOLD) return;
    for (const [key, entry] of this.buckets.entries()) {
      if (now >= entry.resetAt) this.buckets.delete(key);
    }
  }

  check(ip: string): RateLimitResult {
    const now = this.nowFn();
    this.prune(now);

    const key = ip || 'unknown';
    const current = this.buckets.get(key);
    if (!current || now >= current.resetAt) {
      this.buckets.set(key, { count: 1, resetAt: now + this.windowMs });
      return { allowed: true, retryAfterSeconds: 0 };
    }

    if (current.count >= this.maxRequests) {
      const retryAfterSeconds = Math.max(1, Math.ceil((current.resetAt - now) / 1000));
      return { allowed: false, retryAfterSeconds };
    }

    current.count += 1;
    return { allowed: true, retryAfterSeconds: 0 };
  }
}
