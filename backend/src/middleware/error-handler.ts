import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { ApiError } from "../http/api-error.js";
import { errorBody } from "../http/responses.js";
import { formatZodIssues } from "../http/validate.js";

/** Returns the HTTP status of a client (4xx) error such as an invalid JSON body. */
function clientErrorStatus(error: unknown): number | null {
  if (typeof error !== "object" || error === null || !("status" in error)) return null;
  const status = (error as { status: unknown }).status;
  return typeof status === "number" && status >= 400 && status < 500 ? status : null;
}

/**
 * Central error handler. Known errors keep their status/code/message; anything
 * unexpected is logged and reported as a generic 500 without internal details.
 */
export const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  if (error instanceof ApiError) {
    res.status(error.status).json(errorBody(error.code, error.message, error.details));
    return;
  }

  if (error instanceof ZodError) {
    res
      .status(400)
      .json(
        errorBody("VALIDATION_ERROR", "Request validation failed.", formatZodIssues(error)),
      );
    return;
  }

  const status = clientErrorStatus(error);
  if (status !== null) {
    const type =
      typeof error === "object" && error !== null && "type" in error
        ? (error as { type: unknown }).type
        : undefined;
    const message =
      type === "entity.parse.failed"
        ? "Request body must be valid JSON."
        : type === "entity.too.large"
          ? "Uploaded file is too large."
          : error instanceof Error && error.message.length > 0
            ? error.message
            : "Bad request.";
    res.status(status).json(errorBody("BAD_REQUEST", message));
    return;
  }

  console.error(error);
  res.status(500).json(errorBody("INTERNAL_ERROR", "Internal server error."));
};
