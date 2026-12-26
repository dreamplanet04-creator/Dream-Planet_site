import express, {
  Router,
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
} from "express";
import { errorBody } from "../../http/responses.js";
import { createRateLimiter } from "../../middleware/rate-limit.js";
import { createEnquiriesController } from "./enquiries.controller.js";
import type { EnquiriesService } from "./enquiries.service.js";

/** Public submissions carry only form fields, so a small body cap is plenty. */
export const PUBLIC_ENQUIRY_BODY_LIMIT = "32kb";
export const DEFAULT_ENQUIRY_RATE_LIMIT = { max: 10, windowMs: 10 * 60 * 1000 };

/** Body-parser failures on the public route get form-friendly messages. */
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
 * Website submission endpoint (`POST /api/enquiries`). Only signed-in Website
 * travellers with a verified Firebase ID token may submit. Mounted before the
 * app-wide JSON parser so its own smaller body limit applies, with a per-IP
 * rate limit in front to stop form flooding.
 */
export function createEnquiriesPublicRouter(
  service: EnquiriesService,
  options: {
    authenticate: RequestHandler;
    rateLimit?: { max: number; windowMs: number };
  },
): Router {
  const controller = createEnquiriesController(service);
  const rateLimit = options.rateLimit ?? DEFAULT_ENQUIRY_RATE_LIMIT;
  const router = Router();

  router.use(createRateLimiter({ max: rateLimit.max, windowMs: rateLimit.windowMs }));
  router.post(
    "/",
    options.authenticate,
    express.json({ limit: PUBLIC_ENQUIRY_BODY_LIMIT }),
    controller.submitPublic,
  );
  router.use(publicBodyErrors);

  return router;
}

/** CRM endpoints. Mounted behind authentication and admin authorization. */
export function createEnquiriesCrmRouter(service: EnquiriesService): Router {
  const controller = createEnquiriesController(service);
  const router = Router();

  router.get("/", controller.listAll);
  router.post("/", controller.create);
  router.get("/:id", controller.getOne);
  router.patch("/:id", controller.update);
  router.delete("/:id", controller.remove);

  return router;
}
