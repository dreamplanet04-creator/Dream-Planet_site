import { z } from "zod";
import { mediaKeySchema, slugSchema } from "../shared.schemas.js";

export const PACKAGE_CATEGORIES = [
  "Honeymoon",
  "Family",
  "Adventure",
  "Luxury",
  "Group",
  "Corporate",
  "Spiritual",
] as const;

export const packageCategorySchema = z.enum(PACKAGE_CATEGORIES);

const itineraryDaySchema = z
  .object({
    title: z.string().trim().min(1, "Itinerary day title is required.").max(200),
    text: z.string().trim().min(1, "Itinerary day text is required.").max(4000),
  })
  .strict();

const packageFields = {
  title: z.string().trim().min(1, "Title is required.").max(200),
  destination: slugSchema,
  image: mediaKeySchema,
  gallery: z.array(mediaKeySchema),
  nights: z.number().int().min(0).max(365),
  days: z.number().int().min(1).max(366),
  price: z.number().min(0),
  priceNote: z.string().trim().min(1, "Price note is required.").max(300),
  category: packageCategorySchema,
  popularity: z.number().min(0),
  summary: z.string().trim().min(1, "Summary is required.").max(4000),
  highlights: z.array(z.string()),
  itinerary: z.array(itineraryDaySchema),
  inclusions: z.array(z.string()),
  exclusions: z.array(z.string()),
  info: z.array(z.string()),
  fromItinerary: z.boolean().optional(),
  /** Departure city slugs this package can be booked from. */
  departures: z.array(slugSchema).optional(),
};

/**
 * Stored package. Documents migrated before publishing existed have no
 * `published` field and are treated as published.
 */
export const packageDocumentSchema = z
  .object({
    slug: slugSchema,
    ...packageFields,
    published: z.boolean().default(true),
    createdAt: z.string().optional(),
    updatedAt: z.string().optional(),
  })
  .strict();

export const createPackageSchema = z
  .object({
    slug: slugSchema,
    ...packageFields,
    published: z.boolean().optional(),
  })
  .strict();

export const updatePackageSchema = z
  .object(packageFields)
  .partial()
  .extend({ published: z.boolean().optional() })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "Provide at least one field to update.",
  });

export const packageListQuerySchema = z.object({
  destination: slugSchema.optional(),
  category: packageCategorySchema.optional(),
});

export type PackageDocument = z.infer<typeof packageDocumentSchema>;
export type CreatePackageInput = z.infer<typeof createPackageSchema>;
export type UpdatePackageInput = z.infer<typeof updatePackageSchema>;
export type PackageListQuery = z.infer<typeof packageListQuerySchema>;
