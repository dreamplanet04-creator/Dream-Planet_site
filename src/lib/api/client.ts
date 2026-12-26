import { apiUrl } from "@/lib/api";
import { AUTH_REQUIRED_MESSAGE, requestIdToken } from "@/lib/auth";

export type ApiErrorCode =
  | "VALIDATION_ERROR"
  | "BAD_REQUEST"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "SERVICE_UNAVAILABLE"
  | "INTERNAL_ERROR"
  | "NETWORK_ERROR"
  | "INVALID_RESPONSE"
  | "HTTP_ERROR";

type ApiSuccess<T> = { success: true; data: T };
type ApiFailure = {
  success: false;
  error: { code: string; message: string; details?: unknown };
};

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: ApiErrorCode | string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

function isFailure(value: unknown): value is ApiFailure {
  if (!value || typeof value !== "object") return false;
  const body = value as Record<string, unknown>;
  if (body["success"] !== false || !body["error"] || typeof body["error"] !== "object") {
    return false;
  }
  const error = body["error"] as Record<string, unknown>;
  return typeof error["code"] === "string" && typeof error["message"] === "string";
}

function isSuccess<T>(value: unknown): value is ApiSuccess<T> {
  return (
    !!value &&
    typeof value === "object" &&
    (value as Record<string, unknown>)["success"] === true &&
    "data" in value
  );
}

function fallbackMessage(status: number): string {
  if (status === 429) return "Too many requests. Please try again shortly.";
  if (status >= 500) return "The service is temporarily unavailable. Please try again.";
  if (status >= 400) return "The request could not be completed.";
  return "The server returned an invalid response.";
}

async function send(path: string, init: RequestInit, signal?: AbortSignal): Promise<Response> {
  try {
    return await fetch(apiUrl(path), { ...init, ...(signal ? { signal } : {}) });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw error;
    throw new ApiError(
      "Unable to reach the service. Check your connection and try again.",
      0,
      "NETWORK_ERROR",
    );
  }
}

async function readEnvelope<T>(response: Response): Promise<T> {
  let text: string;
  try {
    text = await response.text();
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw error;
    throw new ApiError(
      "Unable to read the service response. Please try again.",
      0,
      "NETWORK_ERROR",
    );
  }

  let body: unknown;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    throw new ApiError(fallbackMessage(response.status), response.status, "INVALID_RESPONSE");
  }

  if (isFailure(body)) {
    throw new ApiError(body.error.message, response.status, body.error.code, body.error.details);
  }
  if (!response.ok) {
    throw new ApiError(
      fallbackMessage(response.status),
      response.status,
      response.status === 429 ? "RATE_LIMITED" : "HTTP_ERROR",
    );
  }
  if (!isSuccess<T>(body)) {
    throw new ApiError(fallbackMessage(response.status), response.status, "INVALID_RESPONSE");
  }
  return body.data;
}

export async function apiGet<T>(path: string, signal?: AbortSignal): Promise<T> {
  return readEnvelope<T>(
    await send(path, { method: "GET", headers: { Accept: "application/json" } }, signal),
  );
}

/** Sends a JSON body. Writes are never retried, so a visitor's form is submitted once. */
export async function apiPost<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  return readEnvelope<T>(
    await send(
      path,
      {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify(body),
      },
      signal,
    ),
  );
}

/** True when a failed request means the visitor needs to sign in again. */
export function isAuthRequiredError(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 401 || error.code === "UNAUTHENTICATED");
}

async function obtainIdToken(forceRefresh = true): Promise<string | null> {
  try {
    const token = await requestIdToken(forceRefresh);
    return token && token.trim().length > 0 ? token : null;
  } catch {
    return null;
  }
}

function authRequiredError(): ApiError {
  return new ApiError(AUTH_REQUIRED_MESSAGE, 401, "UNAUTHENTICATED");
}

/**
 * Sends a protected write with a fresh Firebase ID token. If the service rejects
 * the token, one forced token refresh and retry is attempted; a missing token or
 * a second rejection blocks the submission with `UNAUTHENTICATED`.
 */
async function sendAuthenticated<T>(
  path: string,
  buildInit: (token: string) => RequestInit,
  signal?: AbortSignal,
): Promise<T> {
  const token = await obtainIdToken(true);
  if (!token) throw authRequiredError();

  let response = await send(path, buildInit(token), signal);
  if (response.status === 401) {
    const refreshed = await obtainIdToken(true);
    if (refreshed) response = await send(path, buildInit(refreshed), signal);
  }

  try {
    return await readEnvelope<T>(response);
  } catch (error) {
    if (isAuthRequiredError(error)) throw authRequiredError();
    throw error;
  }
}

/** Protected JSON write used by signed-in Website form submissions. */
export async function apiPostAuthenticated<T>(
  path: string,
  body: unknown,
  signal?: AbortSignal,
): Promise<T> {
  return sendAuthenticated<T>(
    path,
    (token) => ({
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    }),
    signal,
  );
}

/** Protected raw-binary upload used by signed-in Website review photos. */
export async function apiPostBinaryAuthenticated<T>(
  path: string,
  body: Blob,
  contentType: string,
  signal?: AbortSignal,
): Promise<T> {
  return sendAuthenticated<T>(
    path,
    (token) => ({
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": contentType,
        Authorization: `Bearer ${token}`,
      },
      body,
    }),
    signal,
  );
}

/**
 * Sends raw binary bytes (media uploads); the file bytes are the whole body and the
 * remaining metadata travels in the query string. Never retried, like `apiPost`.
 */
export async function apiPostBinary<T>(
  path: string,
  body: Blob,
  contentType: string,
  signal?: AbortSignal,
): Promise<T> {
  return readEnvelope<T>(
    await send(
      path,
      {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": contentType },
        body,
      },
      signal,
    ),
  );
}
