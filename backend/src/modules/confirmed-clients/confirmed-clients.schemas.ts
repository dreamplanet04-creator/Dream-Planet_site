import { z } from "zod";
import {
  derivePaymentStatus,
  salePaymentStatusSchema,
  slugSchema,
} from "../shared.schemas.js";

/**
 * Confirmed clients are the CRM's central record for a booked tour. The API owns
 * `remainingAmount` and `paymentStatus`: they are derived from `totalAmount` and
 * `advanceReceived` on every write, so clients never send them. The package is
 * stored as its slug; readable titles come from the packages catalog.
 */

const CLIENT_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/;
const PHONE_PATTERN = /^[0-9+().\-\s]+$/;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
// Control characters never belong in customer-entered text.
const CONTROL_CHARACTERS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/** Strips control characters and trims surrounding whitespace. */
export function cleanClientText(value: string): string {
  return value.replace(CONTROL_CHARACTERS, "").trim();
}

/** A trimmed string with explicit min/max bounds; empty-after-trim fails when min > 0. */
function cleanedString(min: number, max: number, minMessage?: string, maxMessage?: string) {
  return z
    .string()
    .transform(cleanClientText)
    .pipe(z.string().min(min, minMessage).max(max, maxMessage));
}

/** True only for real calendar dates in `YYYY-MM-DD` form (rejects e.g. 2027-02-31). */
function isIsoDate(value: string): boolean {
  if (!ISO_DATE_PATTERN.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) return false;
  return parsed.toISOString().slice(0, 10) === value;
}

function dateSchema(label: string) {
  return z
    .string({ error: `${label} is required.` })
    .transform(cleanClientText)
    .pipe(
      z
        .string()
        .min(1, `${label} is required.`)
        .regex(ISO_DATE_PATTERN, `${label} must use YYYY-MM-DD.`)
        .refine(
          (value) => !ISO_DATE_PATTERN.test(value) || isIsoDate(value),
          `${label} must be a valid calendar date.`,
        ),
    );
}

const fullNameSchema = cleanedString(
  1,
  120,
  "Full name is required.",
  "Full name must be 120 characters or fewer.",
);

const phoneSchema = z
  .string({ error: "Phone number is required." })
  .transform(cleanClientText)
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

const emailSchema = cleanedString(0, 160, undefined, "Email must be 160 characters or fewer.");
const addressSchema = cleanedString(0, 300, undefined, "Address must be 300 characters or fewer.");
const emergencyContactSchema = cleanedString(
  0,
  40,
  undefined,
  "Emergency contact must be 40 characters or fewer.",
);
const departureCitySchema = cleanedString(
  0,
  120,
  undefined,
  "Departure city must be 120 characters or fewer.",
);

const travellersSchema = z
  .number({ error: "Travellers must be a number." })
  .int("Travellers must be a whole number.")
  .min(1, "Travellers must be at least 1.")
  .max(100, "Travellers must be 100 or fewer.");

const daysSchema = z
  .number({ error: "Days must be a number." })
  .int("Days must be a whole number.")
  .min(1, "Days must be at least 1.")
  .max(365, "Days must be 365 or fewer.");

const nightsSchema = z
  .number({ error: "Nights must be a number." })
  .int("Nights must be a whole number.")
  .min(0, "Nights cannot be negative.")
  .max(365, "Nights must be 365 or fewer.");

const shortTextSchema = cleanedString(0, 200, undefined, "Value must be 200 characters or fewer.");
const longTextSchema = cleanedString(0, 2000, undefined, "Value must be 2000 characters or fewer.");
const totalAmountSchema = z
  .number({ error: "Total tour amount is required." })
  .int("Total tour amount must be a whole number of rupees.")
  .min(0, "Total tour amount cannot be negative.");
const advanceReceivedSchema = z
  .number({ error: "Advance received must be a number." })
  .int("Advance received must be a whole number of rupees.")
  .min(0, "Advance received cannot be negative.");
const remainingAmountSchema = z.number().int().min(0, "Remaining amount cannot be negative.");

const documentSchema = z
  .object({
    id: cleanedString(1, 80, "Document id is required.", "Document id must be 80 characters or fewer."),
    name: cleanedString(
      1,
      160,
      "Document name is required.",
      "Document name must be 160 characters or fewer.",
    ),
    kind: cleanedString(
      1,
      60,
      "Document kind is required.",
      "Document kind must be 60 characters or fewer.",
    ),
  })
  .strict();

const documentsSchema = z
  .array(documentSchema)
  .max(20, "A confirmed client can hold at most 20 documents.");

const startDateSchema = dateSchema("Start date");
const endDateSchema = dateSchema("End date");

export const confirmedClientIdSchema = z
  .string()
  .trim()
  .min(1, "Confirmed client id is required.")
  .max(80, "Confirmed client id must be 80 characters or fewer.")
  .regex(CLIENT_ID_PATTERN, "Confirmed client id contains unsupported characters.");

const createdAtSchema = z
  .string()
  .trim()
  .min(1, "Created timestamp is required.")
  .max(40, "Created timestamp must be 40 characters or fewer.")
  .refine((value) => !Number.isNaN(Date.parse(value)), {
    message: "Created timestamp must be an ISO date-time string.",
  });

/**
 * Stored Firestore document shape for the `confirmedClients` collection. Any
 * field added later must be declared here so unknown keys keep being rejected.
 */
export const confirmedClientDocumentSchema = z
  .object({
    id: confirmedClientIdSchema,
    fullName: fullNameSchema,
    phone: phoneSchema,
    email: emailSchema,
    address: addressSchema,
    travellers: travellersSchema,
    emergencyContact: emergencyContactSchema,
    packageId: slugSchema,
    departureCity: departureCitySchema,
    startDate: startDateSchema,
    endDate: endDateSchema,
    days: daysSchema,
    nights: nightsSchema,
    hotel: shortTextSchema,
    transport: shortTextSchema,
    pickup: shortTextSchema,
    inclusions: longTextSchema,
    exclusions: longTextSchema,
    specialInstructions: longTextSchema,
    notes: longTextSchema,
    totalAmount: totalAmountSchema,
    advanceReceived: advanceReceivedSchema,
    remainingAmount: remainingAmountSchema,
    paymentStatus: salePaymentStatusSchema,
    documents: documentsSchema,
    createdAt: createdAtSchema,
    updatedAt: z.string().optional(),
  })
  .strict()
  .refine((value) => value.endDate >= value.startDate, {
    message: "End date cannot be before the start date.",
    path: ["endDate"],
  })
  .refine((value) => value.advanceReceived <= value.totalAmount, {
    message: "Advance received cannot exceed the total tour amount.",
    path: ["advanceReceived"],
  })
  .refine((value) => value.remainingAmount === value.totalAmount - value.advanceReceived, {
    message: "Remaining amount must equal the total amount minus the advance received.",
    path: ["remainingAmount"],
  })
  .refine(
    (value) =>
      value.paymentStatus === derivePaymentStatus(value.totalAmount, value.advanceReceived),
    {
      message: "Payment status must match the recorded amounts.",
      path: ["paymentStatus"],
    },
  );

/** All fields a CRM admin may edit; reused for create (required) and update (partial). */
const editableFields = {
  fullName: fullNameSchema,
  phone: phoneSchema,
  email: emailSchema,
  address: addressSchema,
  travellers: travellersSchema,
  emergencyContact: emergencyContactSchema,
  packageId: slugSchema,
  departureCity: departureCitySchema,
  startDate: startDateSchema,
  endDate: endDateSchema,
  days: daysSchema,
  nights: nightsSchema,
  hotel: shortTextSchema,
  transport: shortTextSchema,
  pickup: shortTextSchema,
  inclusions: longTextSchema,
  exclusions: longTextSchema,
  specialInstructions: longTextSchema,
  notes: longTextSchema,
  totalAmount: totalAmountSchema,
  advanceReceived: advanceReceivedSchema,
  documents: documentsSchema,
};

/**
 * Create body. `.strict()` rejects server-owned and derived fields (`id`,
 * `remainingAmount`, `paymentStatus`, timestamps) instead of ignoring them.
 */
export const createConfirmedClientSchema = z
  .object({
    fullName: fullNameSchema,
    phone: phoneSchema,
    email: emailSchema.optional(),
    address: addressSchema.optional(),
    travellers: travellersSchema.optional(),
    emergencyContact: emergencyContactSchema.optional(),
    packageId: slugSchema,
    departureCity: departureCitySchema.optional(),
    startDate: startDateSchema,
    endDate: endDateSchema,
    days: daysSchema.optional(),
    nights: nightsSchema.optional(),
    hotel: shortTextSchema.optional(),
    transport: shortTextSchema.optional(),
    pickup: shortTextSchema.optional(),
    inclusions: longTextSchema.optional(),
    exclusions: longTextSchema.optional(),
    specialInstructions: longTextSchema.optional(),
    notes: longTextSchema.optional(),
    totalAmount: totalAmountSchema,
    advanceReceived: advanceReceivedSchema.optional(),
    documents: documentsSchema.optional(),
  })
  .strict()
  .refine((value) => value.endDate >= value.startDate, {
    message: "End date cannot be before the start date.",
    path: ["endDate"],
  })
  .refine((value) => (value.advanceReceived ?? 0) <= value.totalAmount, {
    message: "Advance received cannot exceed the total tour amount.",
    path: ["advanceReceived"],
  });

/**
 * Patch body. Cross-field checks against the stored record happen in the service
 * because a patch may change only one side of a pair (amounts, dates).
 */
export const updateConfirmedClientSchema = z
  .object(editableFields)
  .partial()
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "Provide at least one field to update.",
  })
  .refine(
    (value) =>
      value.startDate === undefined ||
      value.endDate === undefined ||
      value.endDate >= value.startDate,
    {
      message: "End date cannot be before the start date.",
      path: ["endDate"],
    },
  )
  .refine(
    (value) =>
      value.totalAmount === undefined ||
      value.advanceReceived === undefined ||
      value.advanceReceived <= value.totalAmount,
    {
      message: "Advance received cannot exceed the total tour amount.",
      path: ["advanceReceived"],
    },
  );

export const confirmedClientParamsSchema = z.object({ id: confirmedClientIdSchema }).strict();

export type ConfirmedClientDocument = z.infer<typeof confirmedClientDocumentSchema>;
export type CreateConfirmedClientInput = z.infer<typeof createConfirmedClientSchema>;
export type UpdateConfirmedClientInput = z.infer<typeof updateConfirmedClientSchema>;
