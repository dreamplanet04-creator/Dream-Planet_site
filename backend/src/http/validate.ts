import type { Request } from "express";
import type { z } from "zod";
import { ApiError } from "./api-error.js";

export type ValidationIssue = { path: string; message: string };

export function formatZodIssues(error: z.ZodError): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  for (const issue of error.issues) {
    if (issue.code === "unrecognized_keys") {
      for (const key of issue.keys) {
        issues.push({ path: key, message: `Unrecognized field "${key}".` });
      }
      continue;
    }
    issues.push({
      path: issue.path.length > 0 ? issue.path.map(String).join(".") : "(root)",
      message: issue.message,
    });
  }
  return issues;
}

function parseInput<T>(
  schema: z.ZodType<T>,
  value: unknown,
  location: "body" | "params" | "query",
): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    const label = `${location.charAt(0).toUpperCase()}${location.slice(1)}`;
    throw ApiError.validation(`${label} validation failed.`, formatZodIssues(result.error));
  }
  return result.data;
}

export function parseBody<T>(schema: z.ZodType<T>, req: Request): T {
  return parseInput(schema, req.body, "body");
}

export function parseParams<T>(schema: z.ZodType<T>, req: Request): T {
  return parseInput(schema, req.params, "params");
}

export function parseQuery<T>(schema: z.ZodType<T>, req: Request): T {
  return parseInput(schema, req.query, "query");
}
