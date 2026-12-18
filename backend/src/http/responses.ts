import type { Response } from "express";
import type { ApiErrorCode } from "./api-error.js";

export type ApiSuccessBody<T> = { success: true; data: T };

export type ApiErrorBody = {
  success: false;
  error: {
    code: ApiErrorCode;
    message: string;
    details?: unknown;
  };
};

export function successBody<T>(data: T): ApiSuccessBody<T> {
  return { success: true, data };
}

export function errorBody(
  code: ApiErrorCode,
  message: string,
  details?: unknown,
): ApiErrorBody {
  return {
    success: false,
    error: details === undefined ? { code, message } : { code, message, details },
  };
}

export function sendSuccess<T>(res: Response, data: T, status = 200): void {
  res.status(status).json(successBody(data));
}
