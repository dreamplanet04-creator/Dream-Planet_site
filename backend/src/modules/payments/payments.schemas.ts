import { z } from "zod";

/**
 * Payment methods offered by the CRM. The stored value is the same label the
 * editor shows, so receipts never need translating between layers.
 */
export const PAYMENT_METHODS = ["Bank transfer", "UPI", "Cash", "Card", "Cheque"] as const;
export const paymentMethodSchema = z.enum(PAYMENT_METHODS);

export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

const PAYMENT_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
// Control characters never belong in customer-entered text.
const CONTROL_CHARACTERS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/** Strips control characters and trims surrounding whitespace. */
export function cleanPaymentText(value: string): string {
  return value.replace(CONTROL_CHARACTERS, "").trim();
}

/** A trimmed string with explicit min/max bounds; empty-after-trim fails when min > 0. */
function cleanedString(min: number, max: number, minMessage?: string, maxMessage?: string) {
  return z
    .string()
    .transform(cleanPaymentText)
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
    .transform(cleanPaymentText)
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

const paymentIdSchema = z
  .string()
  .trim()
  .min(1, "Payment id is required.")
  .max(80, "Payment id must be 80 characters or fewer.")
  .regex(PAYMENT_ID_PATTERN, "Payment id contains unsupported characters.");

/** Sale the money was received against (`sales/<id>` document id). */
const saleReferenceSchema = z
  .string({ error: "Sale id is required." })
  .trim()
  .min(1, "Sale id is required.")
  .max(80, "Sale id must be 80 characters or fewer.")
  .regex(PAYMENT_ID_PATTERN, "Sale id contains unsupported characters.");

/** Whole rupees above zero: a payment document is one receipt of real money. */
const amountSchema = z
  .number({ error: "Payment amount is required." })
  .int("Payment amount must be a whole number of rupees.")
  .positive("Payment amount must be greater than zero.");

const referenceSchema = cleanedString(
  0,
  120,
  undefined,
  "Reference must be 120 characters or fewer.",
);

const notesSchema = cleanedString(0, 2000, undefined, "Notes must be 2000 characters or fewer.");

const paymentDateSchema = dateSchema("Payment date");

const createdAtSchema = z
  .string()
  .trim()
  .min(1, "Created timestamp is required.")
  .max(40, "Created timestamp must be 40 characters or fewer.")
  .refine((value) => !Number.isNaN(Date.parse(value)), {
    message: "Created timestamp must be an ISO date-time string.",
  });

/**
 * Stored Firestore document shape for the `payments` collection. One document is
 * one receipt: how much money was received, when, how, and against which sale.
 * Booking balances and payment status are never stored here — they stay derived
 * from the sale (`saleAmount`, `advanceAmount`) plus its recorded receipts.
 */
export const paymentDocumentSchema = z
  .object({
    id: paymentIdSchema,
    saleId: saleReferenceSchema,
    amount: amountSchema,
    method: paymentMethodSchema,
    paymentDate: paymentDateSchema,
    reference: referenceSchema,
    notes: notesSchema,
    createdAt: createdAtSchema,
    updatedAt: z.string().optional(),
  })
  .strict();

/** All fields a CRM admin may edit; reused for create (required) and update (partial). */
const editableFields = {
  saleId: saleReferenceSchema,
  amount: amountSchema,
  method: paymentMethodSchema,
  paymentDate: paymentDateSchema,
  reference: referenceSchema,
  notes: notesSchema,
};

/**
 * Create body. `.strict()` rejects server-owned fields (`id`, timestamps) instead
 * of ignoring them; the overpayment check runs in the service against the sale.
 */
export const createPaymentSchema = z
  .object({
    saleId: saleReferenceSchema,
    amount: amountSchema,
    method: paymentMethodSchema.optional(),
    paymentDate: paymentDateSchema,
    reference: referenceSchema.optional(),
    notes: notesSchema.optional(),
  })
  .strict();

/** Patch body. The merged receipt is re-validated against the sale in the service. */
export const updatePaymentSchema = z
  .object(editableFields)
  .partial()
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "Provide at least one field to update.",
  });

export const paymentParamsSchema = z.object({ id: paymentIdSchema }).strict();

export type PaymentDocument = z.infer<typeof paymentDocumentSchema>;
export type CreatePaymentInput = z.infer<typeof createPaymentSchema>;
export type UpdatePaymentInput = z.infer<typeof updatePaymentSchema>;
