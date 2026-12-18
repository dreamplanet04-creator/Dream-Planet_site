import type { NextFunction, Request, Response } from "express";
import { ApiError } from "../http/api-error.js";

/**
 * Builds the admin authorization middleware. It must run after `authenticate`
 * and rejects authenticated non-admin callers with 403.
 */
export function createRequireAdmin(isAdmin: (uid: string) => Promise<boolean>) {
  return async function requireAdmin(
    req: Request,
    _res: Response,
    next: NextFunction,
  ): Promise<void> {
    if (!req.auth) {
      next(ApiError.unauthenticated());
      return;
    }

    try {
      if (!(await isAdmin(req.auth.uid))) {
        next(ApiError.forbidden("Administrator access is required."));
        return;
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}
