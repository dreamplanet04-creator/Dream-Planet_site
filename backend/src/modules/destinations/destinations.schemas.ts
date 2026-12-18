import { z } from "zod";
import { mediaKeySchema, regionSchema, slugSchema } from "../shared.schemas.js";

const destinationFields = {
  name: z.string().trim().min(1, "Name is required.").max(120),
  region: regionSchema,
  country: z.string().trim().min(1, "Country is required.").max(120),
  image: mediaKeySchema,
  mood: z.string().trim().min(1, "Mood is required.").max(160),
  blurb: z.string().trim().min(1, "Blurb is required.").max(2000),
  bestTime: z.string().trim().min(1, "Best time is required.").max(120),
  /** Media key of an R2 PDF media record; `null` clears the attachment. */
  itineraryPdf: mediaKeySchema.nullable().optional(),
};

/**
 * Stored destination. Documents migrated before publishing existed have no
 * `published` field and are treated as published.
 */
export const destinationDocumentSchema = z
  .object({
    slug: slugSchema,
    ...destinationFields,
    published: z.boolean().default(true),
    createdAt: z.string().optional(),
    updatedAt: z.string().optional(),
  })
  .strict();

export const createDestinationSchema = z
  .object({
    slug: slugSchema,
    ...destinationFields,
    published: z.boolean().optional(),
  })
  .strict();

export const updateDestinationSchema = z
  .object(destinationFields)
  .partial()
  .extend({ published: z.boolean().optional() })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "Provide at least one field to update.",
  });

export const destinationListQuerySchema = z.object({
  region: regionSchema.optional(),
});

export type DestinationDocument = z.infer<typeof destinationDocumentSchema>;
export type CreateDestinationInput = z.infer<typeof createDestinationSchema>;
export type UpdateDestinationInput = z.infer<typeof updateDestinationSchema>;
export type DestinationListQuery = z.infer<typeof destinationListQuerySchema>;
