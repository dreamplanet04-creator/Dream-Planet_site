import { z } from "zod";
import { accountEmailSchema, firebaseUidSchema, mediaKeySchema, slugSchema } from "../shared.schemas.js";

/** Moderation states a traveller review moves through. */
export const REVIEW_STATUSES = ["pending", "published", "rejected"] as const;
export const reviewStatusSchema = z.enum(REVIEW_STATUSES);

const REVIEW_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/;
// Control characters never belong in customer-entered text.
const CONTROL_CHARACTERS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/** Strips control characters and trims surrounding whitespace. */
export function cleanReviewText(value: string): string {
  return value.replace(CONTROL_CHARACTERS, "").trim();
}

/** A trimmed string with explicit min/max bounds; empty-after-trim fails when min > 0. */
function cleanedString(min: number, max: number, minMessage?: string, maxMessage?: string) {
  return z
    .string()
    .transform(cleanReviewText)
    .pipe(z.string().min(min, minMessage).max(max, maxMessage));
}

const nameSchema = cleanedString(
  1,
  120,
  "Reviewer name is required.",
  "Reviewer name must be 120 characters or fewer.",
);

const titleSchema = cleanedString(
  1,
  160,
  "Title is required.",
  "Title must be 160 characters or fewer.",
);

const textSchema = cleanedString(
  1,
  4000,
  "Review text is required.",
  "Review text must be 4000 characters or fewer.",
);

const ratingSchema = z
  .number({ error: "Rating is required." })
  .int("Rating must be a whole number from 1 to 5.")
  .min(1, "Rating must be a whole number from 1 to 5.")
  .max(5, "Rating must be a whole number from 1 to 5.");

/**
 * Destination typed in by a traveller when their trip is not one of the listed
 * destinations. Stored as `customDestination` (never as a destination slug/id);
 * an empty string explicitly clears it and whitespace-only text is rejected.
 */
export const reviewCustomDestinationSchema = z
  .string()
  .superRefine((raw, ctx) => {
    if (raw.length > 0 && cleanReviewText(raw).length === 0) {
      ctx.addIssue({ code: "custom", message: "Enter your destination." });
    }
  })
  .transform(cleanReviewText)
  .pipe(z.string().max(120, "Custom destination must be 120 characters or fewer."));

/** A destination slug, or an empty string when a custom destination is supplied. */
const destinationReferenceSchema = z.union([z.literal(""), slugSchema]);

const CONFLICTING_DESTINATIONS_MESSAGE =
  "Choose either an existing destination or a custom destination, not both.";
const MISSING_DESTINATION_MESSAGE = "Choose a destination or enter your destination.";

/**
 * A review belongs to exactly one trip: a listed destination or a manually
 * entered one. Create/submit require one of them; a PATCH may touch only one side
 * (the service checks the merged record).
 */
function refineDestinationChoice(
  value: { destinationId?: string; customDestination?: string },
  ctx: z.RefinementCtx,
  requireOne: boolean,
): void {
  const hasListed = Boolean(value.destinationId);
  const hasCustom = Boolean(value.customDestination);
  if (hasListed && hasCustom) {
    ctx.addIssue({
      code: "custom",
      path: ["customDestination"],
      message: CONFLICTING_DESTINATIONS_MESSAGE,
    });
  } else if (requireOne && !hasListed && !hasCustom) {
    ctx.addIssue({
      code: "custom",
      path: ["destinationId"],
      message: MISSING_DESTINATION_MESSAGE,
    });
  }
}

export { CONFLICTING_DESTINATIONS_MESSAGE, MISSING_DESTINATION_MESSAGE };

/** Photos attached to a review, stored as media keys resolved to R2 URLs on read. */
const imagesSchema = z.array(mediaKeySchema).max(8, "At most 8 images can be attached to a review.");

export const reviewIdSchema = z
  .string()
  .trim()
  .min(1, "Review id is required.")
  .max(80, "Review id must be 80 characters or fewer.")
  .regex(REVIEW_ID_PATTERN, "Review id contains unsupported characters.");

const createdAtSchema = z
  .string()
  .trim()
  .min(1, "Created timestamp is required.")
  .max(40, "Created timestamp must be 40 characters or fewer.")
  .refine((value) => !Number.isNaN(Date.parse(value)), {
    message: "Created timestamp must be an ISO date-time string.",
  });

/** Stored Firestore document shape for the `reviews` collection. */
export const reviewDocumentSchema = z
  .object({
    id: reviewIdSchema,
    name: nameSchema,
    rating: ratingSchema,
    title: titleSchema,
    text: textSchema,
    // Empty when the traveller entered a custom destination instead of a listed slug.
    destinationId: destinationReferenceSchema,
    // Optional so reviews stored before custom destinations existed still parse.
    customDestination: reviewCustomDestinationSchema.optional(),
    images: imagesSchema,
    status: reviewStatusSchema,
    featured: z.boolean(),
    createdAt: createdAtSchema,
    // Authenticated Website visitor identity, derived from the verified Firebase
    // ID token. Optional so legacy and CRM-created reviews still parse; the public
    // read payload strips both fields.
    submittedByUid: firebaseUidSchema.optional(),
    submittedByEmail: accountEmailSchema.optional(),
    updatedAt: z.string().optional(),
  })
  .strict();

/** All fields a CRM admin may edit; reused for create (required) and update (partial). */
const editableFields = {
  name: nameSchema,
  rating: ratingSchema,
  title: titleSchema,
  text: textSchema,
  destinationId: destinationReferenceSchema,
  customDestination: reviewCustomDestinationSchema,
  images: imagesSchema,
  status: reviewStatusSchema,
  featured: z.boolean(),
};

export const createReviewSchema = z
  .object({
    name: nameSchema,
    rating: ratingSchema,
    title: titleSchema,
    text: textSchema,
    destinationId: destinationReferenceSchema.optional(),
    customDestination: reviewCustomDestinationSchema.optional(),
    images: imagesSchema.optional(),
    status: reviewStatusSchema.optional(),
    featured: z.boolean().optional(),
  })
  .strict()
  .superRefine((value, ctx) => refineDestinationChoice(value, ctx, true));

export const updateReviewSchema = z
  .object(editableFields)
  .partial()
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "Provide at least one field to update.",
  })
  .superRefine((value, ctx) => refineDestinationChoice(value, ctx, false));

/**
 * Public website submission. `.strict()` rejects moderation fields (`status`,
 * `featured`) and server-owned fields (`id`, `createdAt`, ...) instead of
 * silently dropping them, so a visitor can never publish a review themselves.
 */
export const submitReviewSchema = z
  .object({
    name: nameSchema,
    rating: ratingSchema,
    title: titleSchema,
    text: textSchema,
    destinationId: destinationReferenceSchema.optional(),
    customDestination: reviewCustomDestinationSchema.optional(),
    images: imagesSchema.optional(),
  })
  .strict()
  .superRefine((value, ctx) => refineDestinationChoice(value, ctx, true));

/** Query of the public review photo upload: only the file name is client-supplied. */
export const reviewImageUploadQuerySchema = z
  .object({
    filename: z
      .string()
      .trim()
      .min(1, "File name is required.")
      .max(200, "File name must be 200 characters or fewer."),
  })
  .strict();

export const reviewParamsSchema = z.object({ id: reviewIdSchema }).strict();

export type ReviewStatus = (typeof REVIEW_STATUSES)[number];
export type ReviewDocument = z.infer<typeof reviewDocumentSchema>;
export type CreateReviewInput = z.infer<typeof createReviewSchema>;
export type SubmitReviewInput = z.infer<typeof submitReviewSchema>;
export type UpdateReviewInput = z.infer<typeof updateReviewSchema>;

/** The only data the public Website gets back for a review submission. */
export type ReviewReceipt = { id: string; status: "pending"; createdAt: string };

/** The only data the public Website gets back for an uploaded review photo. */
export type ReviewImageReceipt = { key: string; url: string | null };
