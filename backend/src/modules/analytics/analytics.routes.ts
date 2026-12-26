import express, {
  Router,
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
} from "express";
import { errorBody } from "../../http/responses.js";
import { createRateLimiter } from "../../middleware/rate-limit.js";
import { createAnalyticsController } from "./analytics.controller.js";
import type { AnalyticsService } from "./analytics.service.js";

/** Visitor events carry only a path and optional profile, so a tiny body cap is plenty. */
export const PUBLIC_ANALYTICS_BODY_LIMIT = "8kb";
export const DEFAULT_ANALYTICS_RATE_LIMIT = { max: 120, windowMs: 10 * 60 * 1000 };

/** Body-parser failures on the public route get JSON-friendly messages. */
function publicBodyErrors(
  error: unknown,
  _req: Request,
  res: Response,
  next: NextFunction,
): void {
  const type =
    typeof error === "object" && error !== null && "type" in error
      ? (error as { type?: unknown }).type
      : undefined;

  if (type === "entity.too.large") {
    res.status(413).json(errorBody("BAD_REQUEST", "Request body is too large."));
    return;
  }
  if (type === "entity.parse.failed") {
    res.status(400).json(errorBody("BAD_REQUEST", "Request body must be valid JSON."));
    return;
  }
  next(error);
}

/**
 * Public event collector (`POST /api/analytics/events`). Mounted before the
 * app-wide JSON parser so its own smaller body limit applies, with a per-IP
 * rate limit in front to stop event flooding. `authenticate` is the optional
 * variant: anonymous visitors post freely, and a verified ID token turns the
 * event into one attributed to that traveller.
 */
export function createAnalyticsPublicRouter(
  service: AnalyticsService,
  options: {
    rateLimit?: { max: number; windowMs: number };
    authenticate?: RequestHandler;
  } = {},
): Router {
  const controller = createAnalyticsController(service);
  const rateLimit = options.rateLimit ?? DEFAULT_ANALYTICS_RATE_LIMIT;
  const router = Router();

  router.use(
    createRateLimiter({
      max: rateLimit.max,
      windowMs: rateLimit.windowMs,
      message: "Too many visitor events. Please slow down.",
    }),
  );
  if (options.authenticate) router.use(options.authenticate);
  router.use(express.json({ limit: PUBLIC_ANALYTICS_BODY_LIMIT }));
  router.post("/events", controller.recordEvent);
  router.use(publicBodyErrors);

  return router;
}

/** Read-only CRM analytics endpoints. Mounted behind authentication and admin authorization. */
export function createAnalyticsCrmRouter(service: AnalyticsService): Router {
  const controller = createAnalyticsController(service);
  const router = Router();

  router.get("/summary", controller.summary);
  router.get("/daily", controller.daily);
  router.get("/users", controller.users);
  router.get("/popular", controller.popular);

  return router;
}
