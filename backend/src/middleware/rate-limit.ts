import type { NextFunction, Request, Response } from "express";
import { ApiError } from "../http/api-error.js";

export interface RateLimiterOptions {
  /** Length of the fixed window in milliseconds. */
  windowMs: number;
  /** Requests allowed per client within one window. */
  max: number;
  /** Bucket key for a request. Defaults to the client IP address. */
  key?: (req: Request) => string;
  /** Message used for the 429 response when a client exceeds the limit. */
  message?: string;
}

type Bucket = { count: number; resetAt: number };

/**
 * Small in-memory fixed-window rate limiter for public endpoints. State lives in
 * the process, which is sufficient for a single API instance; expired buckets
 * are swept lazily so memory stays bounded.
 */
export function createRateLimiter(options: RateLimiterOptions) {
  const { windowMs, max } = options;
  const keyOf =
    options.key ?? ((req: Request) => req.ip ?? req.socket.remoteAddress ?? "unknown");
  const message = options.message ?? "Too many requests. Please try again later.";
  const buckets = new Map<string, Bucket>();
  let nextSweepAt = Date.now() + windowMs;

  function sweep(now: number): void {
    if (now < nextSweepAt) return;
    nextSweepAt = now + windowMs;
    for (const [key, bucket] of buckets) {
      if (bucket.resetAt <= now) buckets.delete(key);
    }
  }

  return function rateLimit(req: Request, res: Response, next: NextFunction): void {
    const now = Date.now();
    sweep(now);
    const key = keyOf(req);
    const bucket = buckets.get(key);

    if (!bucket || bucket.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }

    if (bucket.count >= max) {
      const retryAfterSeconds = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      res.setHeader("Retry-After", String(retryAfterSeconds));
      next(ApiError.tooManyRequests(message, { retryAfterSeconds }));
      return;
    }

    bucket.count += 1;
    next();
  };
}
