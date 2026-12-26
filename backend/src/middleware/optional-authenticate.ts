import type { NextFunction, Request, Response } from "express";
import type { TokenVerifier } from "./authenticate.js";

/** Reads the token from a `Bearer <token>` Authorization header, or `null` when it is absent or malformed. */
export function readBearerToken(header: string | undefined): string | null {
  if (!header) return null;
  const parts = header.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0].toLowerCase() !== "bearer" || parts[1].length === 0) {
    return null;
  }
  return parts[1];
}

/**
 * Builds the optional authentication middleware for public routes that also
 * serve signed-in visitors (the visitor analytics collector). A valid
 * `Authorization: Bearer <Firebase ID token>` puts the verified identity on
 * `req.auth`; a missing, malformed, expired or otherwise invalid token leaves
 * the request anonymous instead of rejecting it, so a stale token on the device
 * can never cost a page view.
 */
export function createOptionalAuthenticate(verifyToken: TokenVerifier) {
  return async function optionalAuthenticate(
    req: Request,
    _res: Response,
    next: NextFunction,
  ): Promise<void> {
    const token = readBearerToken(req.headers.authorization);
    if (!token) {
      next();
      return;
    }

    try {
      const identity = await verifyToken(token);
      if (identity && typeof identity.uid === "string" && identity.uid.length > 0) {
        req.auth = { uid: identity.uid, email: identity.email ?? null };
      }
      next();
    } catch {
      // An unusable token is treated as no token at all: the request stays anonymous.
      next();
    }
  };
}
