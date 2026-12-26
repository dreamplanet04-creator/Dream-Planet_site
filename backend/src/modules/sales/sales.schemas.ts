import { z } from "zod";
import {
  derivePaymentStatus,
  salePaymentStatusSchema,
  slugSchema,
} from "../shared.schemas.js";

// Payment states live in `shared.schemas` because confirmed clients derive them the
// same way; they stay re-exported here so existing sales imports keep working.
export {
  derivePaymentStatus,
  SALE_PAYMENT_STATUSES,
  salePaymentStatusSchema,
} from "../shared.schemas.js";
export type { SalePaymentStatus } from "../shared.schemas.js";

const SALE_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/;
const PHONE_PATTERN = /^[0-9+().\-\s]+$/;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
// Control characters never belong in customer-entered text.
const CONTROL_CHARACTERS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/** Strips control characters and trims surrounding whitespace. */
export function cleanSaleText(value: string): string {
  return value.replace(CONTROL_CHARACTERS, "").trim();
}

/** A trimmed string with explicit min/max bounds; empty-after-trim fails when min > 0. */
function cleanedString(min: number, max: number, minMessage?: string, maxMessage?: string) {
  return z
    .string()
    .transform(cleanSaleText)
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
    .transform(cleanSaleText)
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

const customerNameSchema = cleanedString(
  1,
  120,
  "Customer name is required.",
  "Customer name must be 120 characters or fewer.",
);

const phoneSchema = z
  .string({ error: "Phone number is required." })
  .transform(cleanSaleText)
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

const travellersSchema = z
  .number({ error: "Travellers must be a number." })
  .int("Travellers must be a whole number.")
  .min(1, "Travellers must be at least 1.")
  .max(100, "Travellers must be 100 or fewer.");

/** Whole rupees in the CRM; never zero or negative for a recorded sale. */
const saleAmountSchema = z
  .number({ error: "Sale amount is required." })
  .int("Sale amount must be a whole number of rupees.")
  .positive("Sale amount must be greater than zero.");

const advanceAmountSchema = z
  .number({ error: "Advance amount must be a number." })
  .int("Advance amount must be a whole number of rupees.")
  .min(0, "Advance amount cannot be negative.");

const remainingAmountSchema = z.number().int().min(0, "Remaining amount cannot be negative.");

const sourceSchema = cleanedString(
  0,
  120,
  undefined,
  "Sales source must be 120 characters or fewer.",
);

const notesSchema = cleanedString(0, 2000, undefined, "Notes must be 2000 characters or fewer.");

const travelDateSchema = dateSchema("Travel date");
const saleDateSchema = dateSchema("Sale date");

export const saleIdSchema = z
  .string()
  .trim()
  .min(1, "Sale id is required.")
  .max(80, "Sale id must be 80 characters or fewer.")
  .regex(SALE_ID_PATTERN, "Sale id contains unsupported characters.");

const createdAtSchema = z
  .string()
  .trim()
  .min(1, "Created timestamp is required.")
  .max(40, "Created timestamp must be 40 characters or fewer.")
  .refine((value) => !Number.isNaN(Date.parse(value)), {
    message: "Created timestamp must be an ISO date-time string.",
  });


/**
 * Stored Firestore document shape for the `sales` collection. Any field added
 * later must be declared here so unknown keys keep being rejected on read.
 */
export const saleDocumentSchema = z
  .object({
    id: saleIdSchema,
    customerName: customerNameSchema,
    phone: phoneSchema,
    packageId: slugSchema,
    travelDate: travelDateSchema,
    travellers: travellersSchema,
    saleAmount: saleAmountSchema,
    advanceAmount: advanceAmountSchema,
    remainingAmount: remainingAmountSchema,
    saleDate: saleDateSchema,
    source: sourceSchema,
    notes: notesSchema,
    paymentStatus: salePaymentStatusSchema,
    createdAt: createdAtSchema,
    updatedAt: z.string().optional(),
  })
  .strict()
  .refine((value) => value.advanceAmount <= value.saleAmount, {
    message: "Advance amount cannot exceed the sale amount.",
    path: ["advanceAmount"],
  })
  .refine((value) => value.remainingAmount === value.saleAmount - value.advanceAmount, {
    message: "Remaining amount must equal the sale amount minus the advance amount.",
    path: ["remainingAmount"],
  })
  .refine(
    (value) => value.paymentStatus === derivePaymentStatus(value.saleAmount, value.advanceAmount),
    {
      message: "Payment status must match the recorded amounts.",
      path: ["paymentStatus"],
    },
  );

/** All fields a CRM admin may edit; reused for create (required) and update (partial). */
const editableFields = {
  customerName: customerNameSchema,
  phone: phoneSchema,
  packageId: slugSchema,
  travelDate: travelDateSchema,
  travellers: travellersSchema,
  saleAmount: saleAmountSchema,
  advanceAmount: advanceAmountSchema,
  saleDate: saleDateSchema,
  source: sourceSchema,
  notes: notesSchema,
};

/**
 * Create body. `.strict()` rejects server-owned and derived fields (`id`,
 * `remainingAmount`, `paymentStatus`, timestamps) instead of ignoring them.
 */
export const createSaleSchema = z
  .object({
    customerName: customerNameSchema,
    phone: phoneSchema,
    packageId: slugSchema,
    travelDate: travelDateSchema,
    travellers: travellersSchema.optional(),
    saleAmount: saleAmountSchema,
    advanceAmount: advanceAmountSchema.optional(),
    saleDate: saleDateSchema,
    source: sourceSchema.optional(),
    notes: notesSchema.optional(),
  })
  .strict()
  .refine((value) => (value.advanceAmount ?? 0) <= value.saleAmount, {
    message: "Advance amount cannot exceed the sale amount.",
    path: ["advanceAmount"],
  });

/**
 * Patch body. Cross-field amount checks against the stored record happen in the
 * service because a patch may change only one of the two amounts.
 */
export const updateSaleSchema = z
  .object(editableFields)
  .partial()
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "Provide at least one field to update.",
  })
  .refine(
    (value) =>
      value.saleAmount === undefined ||
      value.advanceAmount === undefined ||
      value.advanceAmount <= value.saleAmount,
    {
      message: "Advance amount cannot exceed the sale amount.",
      path: ["advanceAmount"],
    },
  );

export const saleParamsSchema = z.object({ id: saleIdSchema }).strict();

export type SaleDocument = z.infer<typeof saleDocumentSchema>;
export type CreateSaleInput = z.infer<typeof createSaleSchema>;
export type UpdateSaleInput = z.infer<typeof updateSaleSchema>;
