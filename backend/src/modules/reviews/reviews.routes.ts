import express, {
  Router,
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
} from "express";
import { errorBody } from "../../http/responses.js";
import { createRateLimiter } from "../../middleware/rate-limit.js";
import { IMAGE_UPLOAD_CONTENT_TYPES, MAX_IMAGE_UPLOAD_BYTES } from "../media/media-upload.js";
import type { MediaService } from "../media/media.service.js";
import { createReviewsController } from "./reviews.controller.js";
import type { ReviewsService } from "./reviews.service.js";

/** A review submission carries only text and media keys, so a small body cap is plenty. */
export const PUBLIC_REVIEW_BODY_LIMIT = "16kb";
export const DEFAULT_REVIEW_RATE_LIMIT = { max: 5, windowMs: 10 * 60 * 1000 };
export const DEFAULT_REVIEW_IMAGE_RATE_LIMIT = { max: 20, windowMs: 10 * 60 * 1000 };

/** Body-parser failures on the public write routes get form-friendly messages. */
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
 * Public review endpoints. Reads return published reviews only; the two write
 * routes (`POST /api/reviews` and `POST /api/reviews/images`) accept visitor
 * submissions from signed-in Website travellers, verified with a Firebase ID
 * token. Reviews are always stored as `pending` for CRM moderation. The write
 * routes are mounted before the app-wide JSON parser so their own body limits
 * apply, with a per-IP rate limit in front to stop flooding.
 */
export function createReviewsPublicRouter(
  service: ReviewsService,
  options: {
    authenticate: RequestHandler;
    mediaService?: MediaService;
    rateLimit?: { max: number; windowMs: number };
    imageRateLimit?: { max: number; windowMs: number };
  },
): Router {
  const controller = createReviewsController(service, options.mediaService);
  const rateLimit = options.rateLimit ?? DEFAULT_REVIEW_RATE_LIMIT;
  const imageRateLimit = options.imageRateLimit ?? DEFAULT_REVIEW_IMAGE_RATE_LIMIT;
  const router = Router();

  // Published reads are fetched by every page view, so they are never throttled.
  router.get("/", controller.listPublic);
  router.get("/:id", controller.getPublic);

  router.post(
    "/",
    createRateLimiter({
      max: rateLimit.max,
      windowMs: rateLimit.windowMs,
      message: "You have already sent several reviews. Please try again later.",
    }),
    options.authenticate,
    express.json({ limit: PUBLIC_REVIEW_BODY_LIMIT }),
    controller.submitPublic,
  );
  router.post(
    "/images",
    createRateLimiter({
      max: imageRateLimit.max,
      windowMs: imageRateLimit.windowMs,
      message: "Too many review photos were uploaded. Please try again later.",
    }),
    options.authenticate,
    // Raw binary upload: the file bytes are the request body and only the file name
    // travels as a query parameter, validated before anything reaches R2.
    express.raw({ type: IMAGE_UPLOAD_CONTENT_TYPES, limit: MAX_IMAGE_UPLOAD_BYTES }),
    controller.uploadPublicImage,
  );
  router.use(publicBodyErrors);

  return router;
}

/** CRM endpoints. Mounted behind authentication and admin authorization. */
export function createReviewsCrmRouter(service: ReviewsService): Router {
  const controller = createReviewsController(service);
  const router = Router();

  router.get("/", controller.listAll);
  router.post("/", controller.create);
  router.get("/:id", controller.getOne);
  router.patch("/:id", controller.update);
  router.delete("/:id", controller.remove);

  return router;
}
