import { z } from "zod";
import { mediaKeySchema, slugSchema } from "../shared.schemas.js";

const cityFields = {
  name: z.string().trim().min(1, "Name is required.").max(120),
  code: z.string().trim().min(1, "Airport code is required.").max(16),
  landmark: z.string().trim().min(1, "Landmark is required.").max(200),
  hue: z.number().min(0).max(360),
};

/**
 * Stored departure city. `image` is optional (a city can exist before its
 * artwork is added). Documents migrated before publishing existed have no
 * `published` field and are treated as published.
 */
export const departureCityDocumentSchema = z
  .object({
    slug: slugSchema,
    ...cityFields,
    image: mediaKeySchema.optional(),
    published: z.boolean().default(true),
    createdAt: z.string().optional(),
    updatedAt: z.string().optional(),
  })
  .strict();

export const createDepartureCitySchema = z
  .object({
    slug: slugSchema,
    ...cityFields,
    image: mediaKeySchema.optional(),
    published: z.boolean().optional(),
  })
  .strict();

export const updateDepartureCitySchema = z
  .object(cityFields)
  .partial()
  .extend({
    // `null` removes the artwork reference.
    image: mediaKeySchema.nullable().optional(),
    published: z.boolean().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "Provide at least one field to update.",
  });

export type DepartureCityDocument = z.infer<typeof departureCityDocumentSchema>;
export type CreateDepartureCityInput = z.infer<typeof createDepartureCitySchema>;
export type UpdateDepartureCityInput = z.infer<typeof updateDepartureCitySchema>;
