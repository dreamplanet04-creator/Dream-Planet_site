import { z } from "zod";
import { slugSchema } from "../shared.schemas.js";

/** Enquiry categories offered by the Website forms and the CRM. */
export const ENQUIRY_TYPES = [
  "Custom trip",
  "Package enquiry",
  "Contact",
  "Callback",
  "Corporate",
  "Honeymoon",
  "Family",
  "Adventure",
  "Group",
  "Luxury",
] as const;

/** CRM workflow states an enquiry moves through. */
export const ENQUIRY_STATUSES = ["New", "Contacted", "Follow-up", "Converted", "Closed"] as const;

export const enquiryTypeSchema = z.enum(ENQUIRY_TYPES);
export const enquiryStatusSchema = z.enum(ENQUIRY_STATUSES);

const ENQUIRY_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^[0-9+().\-\s]+$/;
const FOLLOW_UP_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
// Control characters never belong in customer-entered text.
const CONTROL_CHARACTERS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/** Strips control characters and trims surrounding whitespace. */
export function cleanEnquiryText(value: string): string {
  return value.replace(CONTROL_CHARACTERS, "").trim();
}

/** A trimmed string with explicit min/max bounds; empty-after-trim fails when min > 0. */
function cleanedString(min: number, max: number, minMessage?: string, maxMessage?: string) {
  return z
    .string()
    .transform(cleanEnquiryText)
    .pipe(z.string().min(min, minMessage).max(max, maxMessage));
}

const nameSchema = cleanedString(
  1,
  120,
  "Name is required.",
  "Name must be 120 characters or fewer.",
);

const phoneSchema = z
  .string({ error: "Phone number is required." })
  .transform(cleanEnquiryText)
  .pipe(
    z
      .string()
      .min(6, "Phone number must be at least 6 digits.")
      .max(30, "Phone number must be 30 characters or fewer.")
      .regex(PHONE_PATTERN, "Phone number can only contain digits, spaces and + - ( ).")
      .refine((value) => value.replace(/\D/g, "").length >= 6, {
        message: "Phone number must be at least 6 digits.",
      }),
  );

const emailSchema = z
  .string()
  .transform(cleanEnquiryText)
  .pipe(
    z
      .string()
      .max(254, "Email must be 254 characters or fewer.")
      .refine((value) => value === "" || EMAIL_PATTERN.test(value), {
        message: "Enter a valid email address.",
      }),
  );

const messageSchema = z
  .string()
  .transform(cleanEnquiryText)
  .pipe(z.string().max(4000, "Message must be 4000 characters or fewer."));

/** Optional reference slug: an empty string explicitly clears the reference. */
const referenceSlugSchema = z.union([z.literal(""), slugSchema]);

const followUpDateSchema = z
  .string()
  .transform(cleanEnquiryText)
  .pipe(
    z.union([
      z.literal(""),
      z.string().regex(FOLLOW_UP_DATE_PATTERN, "Follow-up date must use YYYY-MM-DD."),
    ]),
  );

export const enquiryFieldSchema = z
  .object({
    label: cleanedString(
      1,
      120,
      "Field label is required.",
      "Field label must be 120 characters or fewer.",
    ),
    value: cleanedString(0, 1000, undefined, "Field value must be 1000 characters or fewer."),
  })
  .strict();

/** Extra question/answer pairs submitted with a form (budget, travellers, dates...). */
const fieldsSchema = z.array(enquiryFieldSchema).max(25, "At most 25 form fields can be stored.");

export const enquiryNoteSchema = z
  .object({
    id: cleanedString(1, 80, "Note id is required.", "Note id must be 80 characters or fewer."),
    text: cleanedString(
      1,
      4000,
      "Note text is required.",
      "Note must be 4000 characters or fewer.",
    ),
    at: cleanedString(
      1,
      40,
      "Note timestamp is required.",
      "Note timestamp must be 40 characters or fewer.",
    ),
  })
  .strict();

/** Internal CRM notes; never accepted from or returned to the public Website. */
const notesSchema = z.array(enquiryNoteSchema).max(100, "At most 100 notes per enquiry.");

export const enquiryIdSchema = z
  .string()
  .trim()
  .min(1, "Enquiry id is required.")
  .max(80, "Enquiry id must be 80 characters or fewer.")
  .regex(ENQUIRY_ID_PATTERN, "Enquiry id contains unsupported characters.");

const submittedAtSchema = z
  .string()
  .trim()
  .min(1, "Submitted timestamp is required.")
  .max(40, "Submitted timestamp must be 40 characters or fewer.")
  .refine((value) => !Number.isNaN(Date.parse(value)), {
    message: "Submitted timestamp must be an ISO date-time string.",
  });

/** Stored Firestore document shape for the `enquiries` collection. */
export const enquiryDocumentSchema = z
  .object({
    id: enquiryIdSchema,
    type: enquiryTypeSchema,
    name: nameSchema,
    phone: phoneSchema,
    email: emailSchema,
    destinationId: referenceSlugSchema,
    packageId: referenceSlugSchema,
    departureCityId: referenceSlugSchema,
    status: enquiryStatusSchema,
    fields: fieldsSchema,
    message: messageSchema,
    notes: notesSchema,
    followUpDate: followUpDateSchema,
    submittedAt: submittedAtSchema,
    createdAt: z.string().optional(),
    updatedAt: z.string().optional(),
  })
  .strict();

/** All fields a CRM admin may edit; reused for create (required) and update (partial). */
const editableFields = {
  type: enquiryTypeSchema,
  name: nameSchema,
  phone: phoneSchema,
  email: emailSchema,
  destinationId: referenceSlugSchema,
  packageId: referenceSlugSchema,
  departureCityId: referenceSlugSchema,
  status: enquiryStatusSchema,
  message: messageSchema,
  fields: fieldsSchema,
  notes: notesSchema,
  followUpDate: followUpDateSchema,
};

/**
 * Public website submission. `.strict()` rejects internal workflow fields
 * (`status`, `notes`, `followUpDate`, ...) instead of silently dropping them.
 */
export const submitEnquirySchema = z
  .object({
    type: enquiryTypeSchema,
    name: nameSchema,
    phone: phoneSchema,
    email: emailSchema.optional(),
    destinationId: referenceSlugSchema.optional(),
    packageId: referenceSlugSchema.optional(),
    departureCityId: referenceSlugSchema.optional(),
    message: messageSchema.optional(),
    fields: fieldsSchema.optional(),
  })
  .strict();

export const createEnquirySchema = z
  .object({
    type: enquiryTypeSchema,
    name: nameSchema,
    phone: phoneSchema,
    email: emailSchema.optional(),
    destinationId: referenceSlugSchema.optional(),
    packageId: referenceSlugSchema.optional(),
    departureCityId: referenceSlugSchema.optional(),
    status: enquiryStatusSchema.optional(),
    message: messageSchema.optional(),
    fields: fieldsSchema.optional(),
    notes: notesSchema.optional(),
    followUpDate: followUpDateSchema.optional(),
  })
  .strict();

export const updateEnquirySchema = z
  .object(editableFields)
  .partial()
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "Provide at least one field to update.",
  });

export const enquiryParamsSchema = z.object({ id: enquiryIdSchema }).strict();

export type EnquiryType = (typeof ENQUIRY_TYPES)[number];
export type EnquiryStatus = (typeof ENQUIRY_STATUSES)[number];
export type EnquiryDocument = z.infer<typeof enquiryDocumentSchema>;
export type SubmitEnquiryInput = z.infer<typeof submitEnquirySchema>;
export type CreateEnquiryInput = z.infer<typeof createEnquirySchema>;
export type UpdateEnquiryInput = z.infer<typeof updateEnquirySchema>;

/** The only data the public Website gets back for a submission. */
export type EnquiryReceipt = { id: string; submittedAt: string };
