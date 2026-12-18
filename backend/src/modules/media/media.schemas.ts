import { z } from "zod";
import { mediaKeySchema } from "../shared.schemas.js";

const objectKeySchema = z
  .string()
  .trim()
  .min(1, "Object key is required.")
  .max(400, "Object key must be 400 characters or fewer.")
  .regex(
    /^[A-Za-z0-9._/-]+$/,
    "Object key may only contain letters, numbers, dots, underscores, hyphens and slashes.",
  )
  .refine(
    (value) =>
      !value.startsWith("/") &&
      value
        .split("/")
        .every((segment) => segment.length > 0 && segment !== "." && segment !== ".."),
    "Object key must be a relative path without empty, '.' or '..' segments.",
  );

const sourcePathSchema = z
  .string()
  .trim()
  .min(1, "Source path is required.")
  .max(400, "Source path must be 400 characters or fewer.");

const urlSchema = z
  .string()
  .trim()
  .min(1, "URL is required.")
  .max(2000, "URL must be 2000 characters or fewer.");

/**
 * Stored media record. `objectKey` is the location inside the Cloudflare R2
 * bucket; `url` is resolved from the R2 public base URL when one is configured.
 * Documents migrated before publishing existed have no `published` field and
 * are treated as published.
 */
export const mediaDocumentSchema = z
  .object({
    key: mediaKeySchema,
    objectKey: objectKeySchema,
    sourcePath: sourcePathSchema.optional(),
    url: urlSchema.nullable().optional(),
    published: z.boolean().default(true),
    // Set only by the server-side upload flow. `kind` doubles as the marker that
    // this record owns its R2 object (migrated records never have it).
    kind: z.enum(["image", "pdf"]).optional(),
    folder: z.string().trim().min(1).max(60).optional(),
    filename: z.string().trim().min(1).max(200).optional(),
    contentType: z.string().trim().min(1).max(120).optional(),
    size: z.number().int().nonnegative().optional(),
    createdAt: z.string().optional(),
    updatedAt: z.string().optional(),
  })
  .strict();

export const uploadMediaQuerySchema = z
  .object({
    kind: z.enum(["image", "pdf"]),
    folder: z.string().trim().min(1, "Folder is required.").max(60),
    filename: z.string().trim().min(1, "File name is required.").max(200),
    key: mediaKeySchema.optional(),
  })
  .strict();

export const createMediaSchema = z
  .object({
    key: mediaKeySchema,
    objectKey: objectKeySchema,
    sourcePath: sourcePathSchema.optional(),
    url: urlSchema.nullable().optional(),
    published: z.boolean().optional(),
  })
  .strict();

export const updateMediaSchema = z
  .object({
    objectKey: objectKeySchema.optional(),
    // `null` clears the stored value.
    sourcePath: sourcePathSchema.nullable().optional(),
    url: urlSchema.nullable().optional(),
    published: z.boolean().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "Provide at least one field to update.",
  });

export type MediaDocument = z.infer<typeof mediaDocumentSchema>;
export type CreateMediaInput = z.infer<typeof createMediaSchema>;
export type UpdateMediaInput = z.infer<typeof updateMediaSchema>;
export type UploadMediaQuery = z.infer<typeof uploadMediaQuerySchema>;
export type MediaResponse = Omit<MediaDocument, "url"> & { url: string | null };
