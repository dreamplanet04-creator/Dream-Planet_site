import { z } from "zod";

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const MEDIA_KEY_PATTERN = /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/;

export const slugSchema = z
  .string()
  .trim()
  .min(1, "Slug is required.")
  .max(120, "Slug must be 120 characters or fewer.")
  .regex(SLUG_PATTERN, "Slug must use lowercase letters, numbers and single hyphens only.");

export const mediaKeySchema = z
  .string()
  .trim()
  .min(1, "Media key is required.")
  .max(120, "Media key must be 120 characters or fewer.")
  .regex(
    MEDIA_KEY_PATTERN,
    "Media key must use lowercase letters, numbers, hyphens and underscores only.",
  );

export const regionSchema = z.enum(["domestic", "international"]);

export const slugParamsSchema = z.object({ slug: slugSchema }).strict();

export const mediaKeyParamsSchema = z.object({ key: mediaKeySchema }).strict();
