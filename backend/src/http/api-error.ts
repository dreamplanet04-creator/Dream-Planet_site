export type ApiErrorCode =
  | "VALIDATION_ERROR"
  | "BAD_REQUEST"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "SERVICE_UNAVAILABLE"
  | "INTERNAL_ERROR";

/**
 * Error carrying the HTTP status and machine-readable code used by the central
 * error handler. Services and middleware throw these; the handler turns them
 * into the standard `{ success: false, error }` response body.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode;
  readonly details?: unknown;

  private constructor(
    status: number,
    code: ApiErrorCode,
    message: string,
    details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    if (details !== undefined) this.details = details;
  }

  static validation(message: string, details?: unknown): ApiError {
    return new ApiError(400, "VALIDATION_ERROR", message, details);
  }

  static badRequest(message: string, details?: unknown): ApiError {
    return new ApiError(400, "BAD_REQUEST", message, details);
  }

  static unauthenticated(message = "Authentication is required."): ApiError {
    return new ApiError(401, "UNAUTHENTICATED", message);
  }

  static forbidden(
    message = "You do not have permission to perform this action.",
  ): ApiError {
    return new ApiError(403, "FORBIDDEN", message);
  }

  static notFound(entity: string, id: string): ApiError {
    return new ApiError(404, "NOT_FOUND", `${entity} "${id}" was not found.`);
  }

  static conflict(message: string, details?: unknown): ApiError {
    return new ApiError(409, "CONFLICT", message, details);
  }

  static tooManyRequests(message: string, details?: unknown): ApiError {
    return new ApiError(429, "RATE_LIMITED", message, details);
  }

  static unavailable(message = "The service is temporarily unavailable."): ApiError {
    return new ApiError(503, "SERVICE_UNAVAILABLE", message);
  }

  static internal(message = "Internal server error."): ApiError {
    return new ApiError(500, "INTERNAL_ERROR", message);
  }
}
