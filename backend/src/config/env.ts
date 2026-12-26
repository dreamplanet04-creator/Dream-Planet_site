import "dotenv/config";

import { z } from "zod";

const DEFAULT_PORT = 5000;
const DEFAULT_ENQUIRY_RATE_LIMIT_MAX = 10;
const DEFAULT_ENQUIRY_RATE_LIMIT_WINDOW_MINUTES = 10;
// Visitor analytics receive many more requests than enquiry forms (every page view).
const DEFAULT_ANALYTICS_RATE_LIMIT_MAX = 120;
const DEFAULT_ANALYTICS_RATE_LIMIT_WINDOW_MINUTES = 10;
// Public review submissions; one review can carry several photos, hence the higher cap.
const DEFAULT_REVIEW_RATE_LIMIT_MAX = 5;
const DEFAULT_REVIEW_RATE_LIMIT_WINDOW_MINUTES = 10;
const DEFAULT_REVIEW_IMAGE_RATE_LIMIT_MAX = 20;
const DEFAULT_REVIEW_IMAGE_RATE_LIMIT_WINDOW_MINUTES = 10;

const envSchema = z.object({
  NODE_ENV: z.string().trim().min(1).default("development"),
  PORT: z.string().trim().optional(),
  CORS_ORIGIN: z.string().trim().optional(),
  R2_PUBLIC_BASE_URL: z.string().trim().optional(),
  // Shared with the Website; used as a fallback for R2_PUBLIC_BASE_URL.
  VITE_R2_PUBLIC_BASE_URL: z.string().trim().optional(),
  // Public enquiry form throttling (per client IP).
  ENQUIRY_RATE_LIMIT_MAX: z.string().trim().optional(),
  ENQUIRY_RATE_LIMIT_WINDOW_MINUTES: z.string().trim().optional(),
  // Public visitor event ingestion throttling (per client IP).
  ANALYTICS_RATE_LIMIT_MAX: z.string().trim().optional(),
  ANALYTICS_RATE_LIMIT_WINDOW_MINUTES: z.string().trim().optional(),
  // Public review submission throttling (per client IP).
  REVIEW_RATE_LIMIT_MAX: z.string().trim().optional(),
  REVIEW_RATE_LIMIT_WINDOW_MINUTES: z.string().trim().optional(),
  // Public review photo upload throttling (per client IP).
  REVIEW_IMAGE_RATE_LIMIT_MAX: z.string().trim().optional(),
  REVIEW_IMAGE_RATE_LIMIT_WINDOW_MINUTES: z.string().trim().optional(),
});

function parsePositiveInt(rawValue: string | undefined, name: string, fallback: number): number {
  if (!rawValue) return fallback;

  const value = Number(rawValue);
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`${name} must be a positive integer, received "${rawValue}".`);
  }
  return value;
}

function parsePort(rawPort: string | undefined): number {
  if (!rawPort) return DEFAULT_PORT;

  const port = Number(rawPort);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`PORT must be an integer between 1 and 65535, received "${rawPort}".`);
  }
  return port;
}

function parseOrigins(rawOrigins: string | undefined): string[] {
  if (!rawOrigins) return [];

  return rawOrigins
    .split(",")
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
}

function parsePublicBaseUrl(rawUrl: string | undefined): string | null {
  if (!rawUrl) return null;

  const normalized = rawUrl.replace(/\/+$/, "");
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(normalized);
  } catch {
    throw new Error(
      `R2 public base URL must be an absolute http(s) URL, received "${rawUrl}".`,
    );
  }
  if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
    throw new Error(
      `R2 public base URL must use http or https, received "${rawUrl}".`,
    );
  }
  return normalized;
}

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues
    .map((issue) => `${issue.path.join(".") || "(env)"}: ${issue.message}`)
    .join("; ");
  throw new Error(`Invalid environment configuration: ${details}`);
}

export const env = {
  nodeEnv: parsed.data.NODE_ENV,
  port: parsePort(parsed.data.PORT),
  corsOrigins: parseOrigins(parsed.data.CORS_ORIGIN),
  r2PublicBaseUrl: parsePublicBaseUrl(
    parsed.data.R2_PUBLIC_BASE_URL || parsed.data.VITE_R2_PUBLIC_BASE_URL,
  ),
  enquiryRateLimit: {
    max: parsePositiveInt(
      parsed.data.ENQUIRY_RATE_LIMIT_MAX,
      "ENQUIRY_RATE_LIMIT_MAX",
      DEFAULT_ENQUIRY_RATE_LIMIT_MAX,
    ),
    windowMs:
      parsePositiveInt(
        parsed.data.ENQUIRY_RATE_LIMIT_WINDOW_MINUTES,
        "ENQUIRY_RATE_LIMIT_WINDOW_MINUTES",
        DEFAULT_ENQUIRY_RATE_LIMIT_WINDOW_MINUTES,
      ) *
      60 *
      1000,
  },
  analyticsRateLimit: {
    max: parsePositiveInt(
      parsed.data.ANALYTICS_RATE_LIMIT_MAX,
      "ANALYTICS_RATE_LIMIT_MAX",
      DEFAULT_ANALYTICS_RATE_LIMIT_MAX,
    ),
    windowMs:
      parsePositiveInt(
        parsed.data.ANALYTICS_RATE_LIMIT_WINDOW_MINUTES,
        "ANALYTICS_RATE_LIMIT_WINDOW_MINUTES",
        DEFAULT_ANALYTICS_RATE_LIMIT_WINDOW_MINUTES,
      ) *
      60 *
      1000,
  },
  reviewRateLimit: {
    max: parsePositiveInt(
      parsed.data.REVIEW_RATE_LIMIT_MAX,
      "REVIEW_RATE_LIMIT_MAX",
      DEFAULT_REVIEW_RATE_LIMIT_MAX,
    ),
    windowMs:
      parsePositiveInt(
        parsed.data.REVIEW_RATE_LIMIT_WINDOW_MINUTES,
        "REVIEW_RATE_LIMIT_WINDOW_MINUTES",
        DEFAULT_REVIEW_RATE_LIMIT_WINDOW_MINUTES,
      ) *
      60 *
      1000,
  },
  reviewImageRateLimit: {
    max: parsePositiveInt(
      parsed.data.REVIEW_IMAGE_RATE_LIMIT_MAX,
      "REVIEW_IMAGE_RATE_LIMIT_MAX",
      DEFAULT_REVIEW_IMAGE_RATE_LIMIT_MAX,
    ),
    windowMs:
      parsePositiveInt(
        parsed.data.REVIEW_IMAGE_RATE_LIMIT_WINDOW_MINUTES,
        "REVIEW_IMAGE_RATE_LIMIT_WINDOW_MINUTES",
        DEFAULT_REVIEW_IMAGE_RATE_LIMIT_WINDOW_MINUTES,
      ) *
      60 *
      1000,
  },
} as const;