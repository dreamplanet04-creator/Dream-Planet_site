import type { NextFunction, Request, Response } from "express";
import { ApiError } from "../http/api-error.js";

/** Identity resolved from a verified Firebase ID token. */
export type AuthContext = { uid: string; email: string | null };

/** Verifies a Firebase ID token and resolves the caller identity; throws when invalid. */
export type TokenVerifier = (idToken: string) => Promise<AuthContext>;

export function getAuthContext(req: Request): AuthContext {
  if (!req.auth) throw ApiError.unauthenticated();
  return req.auth;
}

function authenticationFailureMessage(error: unknown): string {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? (error as { code: unknown }).code
      : undefined;
  if (typeof code === "string" && code.startsWith("auth/")) {
    return code === "auth/id-token-expired"
      ? "Authentication token has expired."
      : "Invalid authentication token.";
  }
  return "Invalid or expired authentication token.";
}

/**
 * Builds the authentication middleware. Requests must carry
 * `Authorization: Bearer <Firebase ID token>`; the verified identity is stored
 * on `req.auth` for the authorization middleware and handlers that follow.
 */
export function createAuthenticate(verifyToken: TokenVerifier) {
  return async function authenticate(
    req: Request,
    _res: Response,
    next: NextFunction,
  ): Promise<void> {
    const header = req.headers.authorization;
    if (!header) {
      next(ApiError.unauthenticated("Authorization header is required."));
      return;
    }

    const parts = header.trim().split(/\s+/);
    if (
      parts.length !== 2 ||
      parts[0].toLowerCase() !== "bearer" ||
      parts[1].length === 0
    ) {
      next(ApiError.unauthenticated("Authorization header must use the Bearer scheme."));
      return;
    }

    try {
      const identity = await verifyToken(parts[1]);
      if (!identity || typeof identity.uid !== "string" || identity.uid.length === 0) {
        next(ApiError.unauthenticated("Invalid authentication token."));
        return;
      }
      req.auth = { uid: identity.uid, email: identity.email ?? null };
      next();
    } catch (error) {
      next(ApiError.unauthenticated(authenticationFailureMessage(error)));
    }
  };
}
