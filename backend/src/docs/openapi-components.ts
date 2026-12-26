import { z } from "zod";

import type { ApiErrorBody } from "../http/responses.js";
import type { AuthContext } from "../middleware/authenticate.js";
import type {
  AnalyticsSummary,
  DailyActivity,
  LoggedInUsersReport,
  PopularContent,
  VisitorEventReceipt,
} from "../modules/analytics/analytics.schemas.js";
import { submitVisitorEventSchema } from "../modules/analytics/analytics.schemas.js";
import {
  confirmedClientDocumentSchema,
  createConfirmedClientSchema,
  updateConfirmedClientSchema,
} from "../modules/confirmed-clients/confirmed-clients.schemas.js";
import {
  createDepartureCitySchema,
  departureCityDocumentSchema,
  updateDepartureCitySchema,
} from "../modules/departure-cities/departure-cities.schemas.js";
import {
  createDestinationSchema,
  destinationDocumentSchema,
  updateDestinationSchema,
} from "../modules/destinations/destinations.schemas.js";
import type { EnquiryReceipt } from "../modules/enquiries/enquiries.schemas.js";
import {
  createEnquirySchema,
  enquiryDocumentSchema,
  submitEnquirySchema,
  updateEnquirySchema,
} from "../modules/enquiries/enquiries.schemas.js";
import type { PublicFormSetting } from "../modules/form-settings/form-settings.schemas.js";
import {
  createFormSettingSchema,
  formSettingDocumentSchema,
  updateFormSettingSchema,
} from "../modules/form-settings/form-settings.schemas.js";
import type { MediaResponse } from "../modules/media/media.schemas.js";
import {
  createMediaSchema,
  mediaDocumentSchema,
  updateMediaSchema,
} from "../modules/media/media.schemas.js";
import {
  createPackageSchema,
  packageDocumentSchema,
  updatePackageSchema,
} from "../modules/packages/packages.schemas.js";
import {
  createPaymentSchema,
  paymentDocumentSchema,
  updatePaymentSchema,
} from "../modules/payments/payments.schemas.js";
import type { SalesReport } from "../modules/reports/reports.schemas.js";
import type {
  ReviewImageReceipt,
  ReviewReceipt,
} from "../modules/reviews/reviews.schemas.js";
import {
  createReviewSchema,
  reviewDocumentSchema,
  submitReviewSchema,
  updateReviewSchema,
} from "../modules/reviews/reviews.schemas.js";
import {
  createSaleSchema,
  saleDocumentSchema,
  updateSaleSchema,
} from "../modules/sales/sales.schemas.js";
import type { PublicSettings } from "../modules/settings/settings.schemas.js";
import {
  settingsDocumentSchema,
  updateSettingsSchema,
} from "../modules/settings/settings.schemas.js";
import { responseSchema, requestSchema, schemaResponse } from "./openapi-kit.js";
import type { JsonSchema, ResponseObject } from "./openapi-kit.js";

/** `{ success: false, error }` body produced by the central error handler. */
const errorResponseSchema: z.ZodType<ApiErrorBody> = z.object({
  success: z.literal(false),
  error: z.object({
    code: z.enum([
      "VALIDATION_ERROR",
      "BAD_REQUEST",
      "UNAUTHENTICATED",
      "FORBIDDEN",
      "NOT_FOUND",
      "CONFLICT",
      "RATE_LIMITED",
      "SERVICE_UNAVAILABLE",
      "INTERNAL_ERROR",
    ]),
    message: z.string(),
    details: z
      .unknown()
      .optional()
      .describe(
        "Optional extra context. VALIDATION_ERROR responses carry a `{ path, message }[]` list; some CONFLICT responses list the documents still referencing the record.",
      ),
  }),
});

/** `GET /api/health` — the health checks are the only endpoints without the `data` envelope. */
const healthResponseSchema = z.object({
  success: z.literal(true),
  message: z.literal("API is healthy"),
});

const firebaseHealthResponseSchema = z.object({
  success: z.literal(true),
  message: z.literal("Firebase Firestore connected successfully"),
  projectId: z
    .string()
    .nullable()
    .optional()
    .describe("Value of FIREBASE_PROJECT_ID; omitted from the body when the variable is unset."),
});

const authContextSchema: z.ZodType<AuthContext> = z.object({
  uid: z.string().describe("Firebase user id of the authenticated administrator."),
  email: z.string().nullable().describe("Email address of the token owner, when present."),
});

/** Media payload: the stored document with its resolved public URL (`null` when unresolved). */
const mediaResponseSchema: z.ZodType<MediaResponse> = mediaDocumentSchema.extend({
  url: z.string().nullable().describe("Resolved public URL, or `null` when none can be built."),
});

/** Public form payload: admin-only metadata (`active`, timestamps) is stripped. */
const publicFormSettingSchema: z.ZodType<PublicFormSetting> = formSettingDocumentSchema.omit({
  active: true,
  createdAt: true,
  updatedAt: true,
});

/** Public review payload: stored reviews without moderation metadata or visitor identity. */
const publicReviewSchema = reviewDocumentSchema.omit({
  updatedAt: true,
  submittedByUid: true,
  submittedByEmail: true,
});

/** Public settings payload: the stored document without its id or timestamps. */
const publicSettingsSchema: z.ZodType<PublicSettings> = settingsDocumentSchema.pick({
  business: true,
  social: true,
  seo: true,
  website: true,
});

/** Receipt returned to the Website after a public enquiry submission. */
const enquiryReceiptSchema: z.ZodType<EnquiryReceipt> = z.object({
  id: z.string().describe("Server-generated enquiry id (`enq-<uuid>`)."),
  submittedAt: z.string().describe("Server timestamp of the submission (ISO 8601)."),
});

/** Receipt returned to the Website after a visitor review is stored for moderation. */
const reviewReceiptSchema: z.ZodType<ReviewReceipt> = z.object({
  id: z.string().describe("Server-generated review id (`rev-<uuid>`)."),
  status: z.literal("pending").describe("Moderation state every new submission starts in."),
  createdAt: z.string().describe("Server timestamp of the submission (ISO 8601)."),
});

/** Receipt returned after a review photo is written to Cloudflare R2. */
const reviewImageReceiptSchema: z.ZodType<ReviewImageReceipt> = z.object({
  key: z.string().describe("Media key of the uploaded photo; send it in `images`."),
  url: z.string().nullable().describe("Resolved public URL, or `null` when none can be built."),
});

/** `{ from, to }` UTC day range echoed by every analytics response. */
const analyticsRangeSchema = z.object({
  from: z.string().describe("First UTC day of the range, `YYYY-MM-DD`."),
  to: z.string().describe("Last UTC day of the range, `YYYY-MM-DD`."),
});

const analyticsSummarySchema: z.ZodType<AnalyticsSummary> = z.object({
  range: analyticsRangeSchema,
  trackingStarted: z
    .boolean()
    .describe("False until the first visitor event has ever been stored."),
  totals: z.object({
    visits: z.number().describe("Visitor-days: one visit per visitor per UTC day."),
    uniqueVisitors: z.number(),
    pageViews: z.number(),
    loggedInUsers: z.number(),
    newVisitors: z.number(),
    returningVisitors: z.number(),
  }),
});

const dailyActivitySchema: z.ZodType<DailyActivity> = z.object({
  range: analyticsRangeSchema,
  days: z.array(
    z.object({
      date: z.string().describe("UTC day, `YYYY-MM-DD`."),
      visitors: z.number(),
      pageViews: z.number(),
    }),
  ),
});

const loggedInUsersReportSchema: z.ZodType<LoggedInUsersReport> = z.object({
  range: analyticsRangeSchema,
  total: z.number().describe("Signed-in users active in the range, before `limit` is applied."),
  users: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      email: z.string(),
      status: z
        .enum(["New", "Returning"])
        .describe("`New` when the first recorded visit falls inside the range."),
      pageViews: z.number(),
      firstSeenAt: z.string().describe("First recorded visit (ISO 8601)."),
      lastSeenAt: z.string().describe("Most recent visit in the range (ISO 8601)."),
    }),
  ),
});

const popularContentSchema: z.ZodType<PopularContent> = z.object({
  range: analyticsRangeSchema,
  destinations: z.array(z.object({ slug: z.string(), name: z.string(), views: z.number() })),
  packages: z.array(z.object({ slug: z.string(), title: z.string(), views: z.number() })),
});

/** Receipt returned to the Website after a visitor event is recorded. */
const visitorEventReceiptSchema: z.ZodType<VisitorEventReceipt> = z.object({
  id: z.string().describe("Server-generated event id (`evt-<uuid>`)."),
  occurredAt: z.string().describe("Server timestamp of the event (ISO 8601)."),
});

/** CRM sales report for a required date range. Every amount is whole rupees. */
const salesReportSchema: z.ZodType<SalesReport> = z.object({
  range: z.object({
    from: z.string().describe("First day of the range, `YYYY-MM-DD`."),
    to: z.string().describe("Last day of the range, `YYYY-MM-DD`."),
  }),
  interval: z
    .enum(["day", "month"])
    .describe("Bucket size: ranges of up to 31 days use `day`, longer ranges use `month`."),
  summary: z.object({
    totalSales: z.number().describe("Sum of `sales.saleAmount` for sales dated inside the range."),
    paymentsReceived: z
      .number()
      .describe("Sum of `payments.amount` for payments dated inside the range."),
    confirmedClients: z.number().describe("Confirmed clients created inside the range."),
    newEnquiries: z.number().describe("Enquiries submitted inside the range."),
  }),
  trend: z.array(
    z.object({
      bucket: z
        .string()
        .describe("`YYYY-MM-DD` for daily buckets, `YYYY-MM` for monthly buckets."),
      sales: z.number(),
      collections: z.number(),
    }),
  ),
  undated: z
    .object({
      sales: z.number(),
      payments: z.number(),
      confirmedClients: z.number(),
      enquiries: z.number(),
    })
    .describe("Records with no usable date field, which therefore cannot be placed in a range."),
});

/**
 * Component schemas keyed by their OpenAPI name. Paths reference them as
 * `#/components/schemas/<name>`. Every payload is converted from the Zod schema the
 * matching controller validates with, so the documentation cannot drift from the code.
 */
export const componentSchemas: Record<string, JsonSchema> = {
  // Shared envelopes and infrastructure.
  ErrorResponse: responseSchema(errorResponseSchema),
  HealthResponse: responseSchema(healthResponseSchema),
  FirebaseHealthResponse: responseSchema(firebaseHealthResponseSchema),
  AuthContext: responseSchema(authContextSchema),

  // Destinations.
  Destination: responseSchema(destinationDocumentSchema),
  DestinationInput: requestSchema(createDestinationSchema),
  DestinationUpdate: requestSchema(updateDestinationSchema),

  // Packages.
  Package: responseSchema(packageDocumentSchema),
  PackageInput: requestSchema(createPackageSchema),
  PackageUpdate: requestSchema(updatePackageSchema),

  // Departure cities.
  DepartureCity: responseSchema(departureCityDocumentSchema),
  DepartureCityInput: requestSchema(createDepartureCitySchema),
  DepartureCityUpdate: requestSchema(updateDepartureCitySchema),

  // Media.
  Media: responseSchema(mediaResponseSchema),
  MediaInput: requestSchema(createMediaSchema),
  MediaUpdate: requestSchema(updateMediaSchema),

  // Form settings.
  FormSetting: responseSchema(formSettingDocumentSchema),
  PublicFormSetting: responseSchema(publicFormSettingSchema),
  FormSettingInput: requestSchema(createFormSettingSchema),
  FormSettingUpdate: requestSchema(updateFormSettingSchema),

  // Settings.
  Settings: responseSchema(settingsDocumentSchema),
  PublicSettings: responseSchema(publicSettingsSchema),
  SettingsUpdate: requestSchema(updateSettingsSchema),

  // Enquiries.
  Enquiry: responseSchema(enquiryDocumentSchema),
  EnquiryInput: requestSchema(createEnquirySchema),
  EnquiryUpdate: requestSchema(updateEnquirySchema),
  EnquirySubmission: requestSchema(submitEnquirySchema),
  EnquiryReceipt: responseSchema(enquiryReceiptSchema),

  // Analytics.
  AnalyticsSummary: responseSchema(analyticsSummarySchema),
  DailyActivity: responseSchema(dailyActivitySchema),
  LoggedInUsersReport: responseSchema(loggedInUsersReportSchema),
  PopularContent: responseSchema(popularContentSchema),
  VisitorEventSubmission: requestSchema(submitVisitorEventSchema),
  VisitorEventReceipt: responseSchema(visitorEventReceiptSchema),

  // Reviews.
  Review: responseSchema(reviewDocumentSchema),
  PublicReview: responseSchema(publicReviewSchema),
  ReviewInput: requestSchema(createReviewSchema),
  ReviewUpdate: requestSchema(updateReviewSchema),
  ReviewSubmission: requestSchema(submitReviewSchema),
  ReviewReceipt: responseSchema(reviewReceiptSchema),
  ReviewImageReceipt: responseSchema(reviewImageReceiptSchema),

  // Sales.
  Sale: responseSchema(saleDocumentSchema),
  SaleInput: requestSchema(createSaleSchema),
  SaleUpdate: requestSchema(updateSaleSchema),

  // Payments.
  Payment: responseSchema(paymentDocumentSchema),
  PaymentInput: requestSchema(createPaymentSchema),
  PaymentUpdate: requestSchema(updatePaymentSchema),

  // Confirmed clients.
  ConfirmedClient: responseSchema(confirmedClientDocumentSchema),
  ConfirmedClientInput: requestSchema(createConfirmedClientSchema),
  ConfirmedClientUpdate: requestSchema(updateConfirmedClientSchema),

  // Reports.
  SalesReport: responseSchema(salesReportSchema),
};

/**
 * Shared error responses. Each one carries the `ErrorResponse` body, so the single
 * `{ success: false, error }` envelope is documented once and referenced by status.
 */
export const componentResponses: Record<string, ResponseObject> = {
  BadRequest: schemaResponse(
    "Schema validation failed (`VALIDATION_ERROR`, with `details` listing `{ path, message }` issues) or the request body could not be parsed (`BAD_REQUEST`, for example malformed JSON).",
    "ErrorResponse",
  ),
  Unauthenticated: schemaResponse(
    "Missing, malformed or invalid Firebase ID token (`UNAUTHENTICATED`).",
    "ErrorResponse",
  ),
  Forbidden: schemaResponse(
    "The verified user is not an administrator (`FORBIDDEN`, \"Administrator access is required.\").",
    "ErrorResponse",
  ),
  NotFound: schemaResponse(
    "No record matches the identifier, or the route does not exist (`NOT_FOUND`).",
    "ErrorResponse",
  ),
  Conflict: schemaResponse(
    "The write collides with existing data (`CONFLICT`): a duplicate id or slug, a record still referenced by other documents, or an already used media key.",
    "ErrorResponse",
  ),
  PayloadTooLarge: schemaResponse(
    "The request body exceeds the route's limit (`BAD_REQUEST`, \"Uploaded file is too large.\").",
    "ErrorResponse",
  ),
  RateLimited: schemaResponse(
    "Too many requests from this client (`RATE_LIMITED`). The `Retry-After` header gives the wait in seconds and `details.retryAfterSeconds` repeats it.",
    "ErrorResponse",
  ),
  ServiceUnavailable: schemaResponse(
    "A required external service is not configured (`SERVICE_UNAVAILABLE`), for example Cloudflare R2 for media uploads.",
    "ErrorResponse",
  ),
  InternalError: schemaResponse(
    "Unexpected failure (`INTERNAL_ERROR`); the cause is logged server-side only.",
    "ErrorResponse",
  ),
};
