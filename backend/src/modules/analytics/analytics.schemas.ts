import { z } from "zod";
import { slugSchema } from "../shared.schemas.js";

/**
 * Events the public Website may report to the visitor analytics collector.
 * `login` and `signup` are the original names and stay accepted so events stored
 * before the Website tracker shipped remain valid.
 */
export const VISITOR_EVENT_TYPES = [
  "page_view",
  "package_viewed",
  "destination_viewed",
  "login",
  "signup",
  "sign_in",
  "sign_out",
  "enquiry_submitted",
  "review_submitted",
] as const;
export const visitorEventTypeSchema = z.enum(VISITOR_EVENT_TYPES);

/**
 * Account events only make sense for an identified traveller, so the collector
 * requires a verified Firebase ID token for them (anonymous tokens are refused).
 */
export const ACCOUNT_EVENT_TYPES = ["login", "signup", "sign_in", "sign_out"] as const;

/** Account events that must carry the traveller's profile details in the body. */
export const PROFILE_EVENT_TYPES = ["login", "signup", "sign_in"] as const;

/** Events that count as views of a destination or package in the content reports. */
export const CONTENT_VIEW_EVENT_TYPES = [
  "page_view",
  "package_viewed",
  "destination_viewed",
] as const;

const ACCOUNT_EVENT_SET: ReadonlySet<string> = new Set(ACCOUNT_EVENT_TYPES);
const PROFILE_EVENT_SET: ReadonlySet<string> = new Set(PROFILE_EVENT_TYPES);
const CONTENT_VIEW_EVENT_SET: ReadonlySet<string> = new Set(CONTENT_VIEW_EVENT_TYPES);

/** True for events that require the caller to present a valid ID token. */
export function isAccountEventType(eventType: VisitorEventType): boolean {
  return ACCOUNT_EVENT_SET.has(eventType);
}

/** True for events that describe a filtered catalogue view. */
export function isContentViewEventType(eventType: VisitorEventType): boolean {
  return CONTENT_VIEW_EVENT_SET.has(eventType);
}

/** Report window limits (UTC days, inclusive on both ends). */
export const DEFAULT_ANALYTICS_RANGE_DAYS = 7;
export const MAX_ANALYTICS_RANGE_DAYS = 366;

const VISITOR_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{7,79}$/;
const USER_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
// Control characters never belong in analytics text.
const CONTROL_CHARACTERS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const DAY_MS = 86_400_000;

/** Strips control characters and trims surrounding whitespace. */
export function cleanAnalyticsText(value: string): string {
  return value.replace(CONTROL_CHARACTERS, "").trim();
}

const visitorIdSchema = z
  .string({ error: "Visitor id is required." })
  .transform(cleanAnalyticsText)
  .pipe(
    z
      .string()
      .min(8, "Visitor id must be at least 8 characters.")
      .max(80, "Visitor id must be 80 characters or fewer.")
      .regex(VISITOR_ID_PATTERN, "Visitor id contains unsupported characters."),
  );

const userIdSchema = z
  .string({ error: "User id is required." })
  .transform(cleanAnalyticsText)
  .pipe(
    z
      .string()
      .min(1, "User id is required.")
      .max(128, "User id must be 128 characters or fewer.")
      .regex(USER_ID_PATTERN, "User id contains unsupported characters."),
  );

/**
 * Site-relative page path. Query strings and hashes are dropped before
 * validation so tracking parameters never end up in the analytics store.
 */
const pathSchema = z
  .string({ error: "Page path is required." })
  .transform((value) => cleanAnalyticsText(value).split(/[?#]/, 1)[0] ?? "")
  .pipe(
    z
      .string()
      .min(1, "Page path is required.")
      .max(200, "Page path must be 200 characters or fewer.")
      .regex(/^\/[^\s]*$/, "Page path must start with / and contain no spaces.")
      .refine((value) => !value.startsWith("//"), {
        message: "Page path cannot start with //.",
      }),
  );

/** Optional catalog reference: an empty string means "no reference". */
const optionalSlugSchema = z.union([z.literal(""), slugSchema]);

const profileNameSchema = z
  .string()
  .transform(cleanAnalyticsText)
  .pipe(z.string().max(120, "Name must be 120 characters or fewer."));

const profileEmailSchema = z
  .string()
  .transform(cleanAnalyticsText)
  .pipe(
    z
      .string()
      .max(254, "Email must be 254 characters or fewer.")
      .refine((value) => value === "" || EMAIL_PATTERN.test(value), {
        message: "Enter a valid email address.",
      }),
  );

/**
 * Signed-in profile details sent with an event; tokens or passwords are never
 * accepted. `id` is kept for the stored event's legacy shape: the userId that is
 * actually stored comes from the verified Firebase ID token, never from here.
 */
export const visitorUserInputSchema = z
  .object({
    id: userIdSchema,
    name: profileNameSchema.optional(),
    email: profileEmailSchema.optional(),
  })
  .strict();

/**
 * Public website event. `.strict()` rejects anything outside this allow-list
 * (for example client timestamps, IP addresses or auth tokens).
 */
export const submitVisitorEventSchema = z
  .object({
    eventType: visitorEventTypeSchema,
    visitorId: visitorIdSchema,
    path: pathSchema,
    destinationSlug: optionalSlugSchema.optional(),
    packageSlug: optionalSlugSchema.optional(),
    user: visitorUserInputSchema.optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    // Sign-in events must carry the profile details so user reports keep names and emails.
    if (PROFILE_EVENT_SET.has(value.eventType) && value.user === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["user"],
        message: "Sign-in events must include user details.",
      });
    }
  });

const storedTimestampSchema = z
  .string()
  .trim()
  .min(1, "Timestamp is required.")
  .max(40, "Timestamp must be 40 characters or fewer.")
  .refine((value) => !Number.isNaN(Date.parse(value)), {
    message: "Timestamp must be an ISO date-time string.",
  });

/** Stored Firestore document shape for the `visitorEvents` collection. */
export const visitorEventDocumentSchema = z
  .object({
    id: z.string().min(1, "Event id is required.").max(80, "Event id is too long."),
    eventType: visitorEventTypeSchema,
    visitorId: visitorIdSchema,
    path: pathSchema,
    destinationSlug: optionalSlugSchema,
    packageSlug: optionalSlugSchema,
    userId: z.union([z.literal(""), userIdSchema]),
    occurredAt: storedTimestampSchema,
    createdAt: z.string().optional(),
    updatedAt: z.string().optional(),
  })
  .strict();

/** Stored Firestore document shape for the `visitorUsers` collection. */
export const visitorUserDocumentSchema = z
  .object({
    id: userIdSchema,
    name: profileNameSchema,
    email: profileEmailSchema,
    firstSeenAt: storedTimestampSchema,
    lastSeenAt: storedTimestampSchema,
    createdAt: z.string().optional(),
    updatedAt: z.string().optional(),
  })
  .strict();

function isValidIsoDate(value: string): boolean {
  if (!DATE_PATTERN.test(value)) return false;
  const parsed = Date.parse(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed) && new Date(parsed).toISOString().slice(0, 10) === value;
}

/** Number of UTC days covered by an inclusive date range. */
export function analyticsDaySpan(from: string, to: string): number {
  const start = Date.parse(`${from}T00:00:00.000Z`);
  const end = Date.parse(`${to}T00:00:00.000Z`);
  return Math.round((end - start) / DAY_MS) + 1;
}

const limitSchema = z
  .string()
  .trim()
  .regex(/^\d+$/, "Limit must be a whole number.")
  .transform(Number)
  .pipe(
    z
      .number()
      .int("Limit must be a whole number.")
      .min(1, "Limit must be at least 1.")
      .max(50, "Limit must be 50 or fewer."),
  );

/**
 * Admin analytics query. Without `from`/`to` the service reports on the last
 * seven UTC days; when provided, both dates must be valid `YYYY-MM-DD` days.
 */
export const analyticsQuerySchema = z
  .object({
    from: z.string().trim().optional(),
    to: z.string().trim().optional(),
    limit: limitSchema.optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    const hasFrom = value.from !== undefined;
    const hasTo = value.to !== undefined;

    if (hasFrom !== hasTo) {
      ctx.addIssue({
        code: "custom",
        path: [hasFrom ? "to" : "from"],
        message: "Provide both from and to dates, or neither.",
      });
      return;
    }
    if (value.from === undefined || value.to === undefined) return;

    if (!isValidIsoDate(value.from)) {
      ctx.addIssue({
        code: "custom",
        path: ["from"],
        message: "From must be a valid date in YYYY-MM-DD format.",
      });
      return;
    }
    if (!isValidIsoDate(value.to)) {
      ctx.addIssue({
        code: "custom",
        path: ["to"],
        message: "To must be a valid date in YYYY-MM-DD format.",
      });
      return;
    }
    if (value.from > value.to) {
      ctx.addIssue({
        code: "custom",
        path: ["to"],
        message: "To must be on or after from.",
      });
      return;
    }
    if (analyticsDaySpan(value.from, value.to) > MAX_ANALYTICS_RANGE_DAYS) {
      ctx.addIssue({
        code: "custom",
        path: ["to"],
        message: `Date range cannot exceed ${MAX_ANALYTICS_RANGE_DAYS} days.`,
      });
    }
  });

export type VisitorEventType = (typeof VISITOR_EVENT_TYPES)[number];
export type AnalyticsRange = { from: string; to: string };
export type AnalyticsQuery = z.infer<typeof analyticsQuerySchema>;
export type SubmitVisitorEventInput = z.infer<typeof submitVisitorEventSchema>;
export type VisitorEventDocument = z.infer<typeof visitorEventDocumentSchema>;
export type VisitorUserDocument = z.infer<typeof visitorUserDocumentSchema>;

/** Resolves an optional query range into explicit UTC days (defaults to the last 7 days). */
export function resolveAnalyticsRange(
  query: Pick<AnalyticsQuery, "from" | "to">,
  now: Date = new Date(),
): AnalyticsRange {
  if (query.from && query.to) return { from: query.from, to: query.to };

  const to = now.toISOString().slice(0, 10);
  const start = new Date(`${to}T00:00:00.000Z`);
  start.setUTCDate(start.getUTCDate() - (DEFAULT_ANALYTICS_RANGE_DAYS - 1));
  return { from: start.toISOString().slice(0, 10), to };
}

/** Totals for one reporting window. */
export type VisitorTotals = {
  /** Visitor-days: one visit per visitor per UTC day. */
  visits: number;
  uniqueVisitors: number;
  pageViews: number;
  loggedInUsers: number;
  newVisitors: number;
  returningVisitors: number;
};

export type AnalyticsSummary = {
  range: AnalyticsRange;
  /** False until the first visitor event has ever been stored. */
  trackingStarted: boolean;
  totals: VisitorTotals;
};

export type DailyActivityPoint = { date: string; visitors: number; pageViews: number };
export type DailyActivity = { range: AnalyticsRange; days: DailyActivityPoint[] };

export type LoggedInUserStatus = "New" | "Returning";
export type LoggedInUser = {
  id: string;
  name: string;
  email: string;
  status: LoggedInUserStatus;
  pageViews: number;
  firstSeenAt: string;
  lastSeenAt: string;
};
export type LoggedInUsersReport = {
  range: AnalyticsRange;
  /** Total signed-in users active in the range, before `limit` is applied. */
  total: number;
  users: LoggedInUser[];
};

export type PopularDestination = { slug: string; name: string; views: number };
export type PopularPackage = { slug: string; title: string; views: number };
export type PopularContent = {
  range: AnalyticsRange;
  destinations: PopularDestination[];
  packages: PopularPackage[];
};

/** The only data the public Website gets back for an event. */
export type VisitorEventReceipt = { id: string; occurredAt: string };
