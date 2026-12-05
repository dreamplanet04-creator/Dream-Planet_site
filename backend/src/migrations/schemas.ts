import { z } from "zod";

const stringArray = z.array(z.string());
const daySchema = z.object({ title: z.string(), text: z.string() }).strict();

export function createMigrationSchemas(imageKeys: readonly string[]) {
  if (imageKeys.length === 0) {
    throw new Error("Cannot validate frontend records without image mappings.");
  }

  const imageKeySchema = z.enum(imageKeys as [string, ...string[]]);

  const destinationSchema = z
    .object({
      slug: z.string().min(1),
      name: z.string(),
      region: z.enum(["domestic", "international"]),
      country: z.string(),
      image: imageKeySchema,
      mood: z.string(),
      blurb: z.string(),
      bestTime: z.string(),
    })
    .strict();

  const packageSchema = z
    .object({
      slug: z.string().min(1),
      title: z.string(),
      destination: z.string(),
      image: imageKeySchema,
      gallery: z.array(imageKeySchema),
      nights: z.number(),
      days: z.number(),
      price: z.number(),
      priceNote: z.string(),
      category: z.enum([
        "Honeymoon",
        "Family",
        "Adventure",
        "Luxury",
        "Group",
        "Corporate",
        "Spiritual",
      ]),
      popularity: z.number(),
      summary: z.string(),
      highlights: stringArray,
      itinerary: z.array(daySchema),
      inclusions: stringArray,
      exclusions: stringArray,
      info: stringArray,
      fromItinerary: z.boolean().optional(),
      departures: stringArray.optional(),
    })
    .strict();

  const departureCitySchema = z
    .object({
      slug: z.string().min(1),
      name: z.string(),
      code: z.string(),
      landmark: z.string(),
      hue: z.number(),
      image: imageKeySchema.optional(),
    })
    .strict();

  const mediaSchema = z
    .object({
      key: imageKeySchema,
      sourcePath: z.string().min(1),
      objectKey: z.string().min(1),
      url: z.null(),
    })
    .strict();

  return { destinationSchema, packageSchema, departureCitySchema, mediaSchema };
}

export type DestinationRecord = z.infer<
  ReturnType<typeof createMigrationSchemas>["destinationSchema"]
>;
export type PackageRecord = z.infer<
  ReturnType<typeof createMigrationSchemas>["packageSchema"]
>;
export type DepartureCityRecord = z.infer<
  ReturnType<typeof createMigrationSchemas>["departureCitySchema"]
>;
export type MediaRecord = z.infer<
  ReturnType<typeof createMigrationSchemas>["mediaSchema"]
>;
