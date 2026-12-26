import { z } from "zod";

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const MEDIA_KEY_PATTERN = /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/;

export const slugSchema = z
  .string()
  .trim()
  .min(1, "Slug is required.")
  .max(120, "Slug must be 120 characters or fewer.")
  .regex(SLUG_PATTERN, "Slug must use lowercase letters, numbers and single hyphens only.");

export const mediaKeySchema = z
  .string()
  .trim()
  .min(1, "Media key is required.")
  .max(120, "Media key must be 120 characters or fewer.")
  .regex(
    MEDIA_KEY_PATTERN,
    "Media key must use lowercase letters, numbers, hyphens and underscores only.",
  );

/**
 * Firebase UID derived from a verified ID token. Stored on visitor submissions;
 * never accepted from a request body.
 */
export const firebaseUidSchema = z
  .string()
  .trim()
  .min(1, "Authenticated user id is required.")
  .max(128, "Authenticated user id must be 128 characters or fewer.");

/** Verified Firebase account email; empty when the token carries no email. */
export const accountEmailSchema = z
  .string()
  .trim()
  .max(254, "Account email must be 254 characters or fewer.")
  .refine((value) => value === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), {
    message: "Enter a valid email address.",
  });

export const regionSchema = z.enum(["domestic", "international"]);

/**
 * Payment states a CRM booking record (sale or confirmed client) can be in.
 * `remainingAmount` and `paymentStatus` are derived by the API from the total and
 * the amount received; clients never send them.
 */
export const SALE_PAYMENT_STATUSES = ["Pending", "Partially Paid", "Paid"] as const;
export const salePaymentStatusSchema = z.enum(SALE_PAYMENT_STATUSES);

export type SalePaymentStatus = (typeof SALE_PAYMENT_STATUSES)[number];

/** Paid once nothing is left to collect, partially paid once an advance exists. */
export function derivePaymentStatus(
  totalAmount: number,
  amountReceived: number,
): SalePaymentStatus {
  if (amountReceived >= totalAmount) return "Paid";
  return amountReceived > 0 ? "Partially Paid" : "Pending";
}

export const slugParamsSchema = z.object({ slug: slugSchema }).strict();

export const mediaKeyParamsSchema = z.object({ key: mediaKeySchema }).strict();
