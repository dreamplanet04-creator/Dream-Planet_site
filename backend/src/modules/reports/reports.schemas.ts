import { z } from "zod";

/**
 * Reports module contracts.
 *
 * A report covers an inclusive range of UTC calendar days (`YYYY-MM-DD`).
 * Ranges up to 31 days are bucketed by day; longer ranges are bucketed by
 * month. Every trend bucket is zero-filled so the chart, printout and CSV
 * always cover the whole selected window.
 */

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

/** Longest range the reports API accepts, in inclusive UTC days (a leap year). */
export const MAX_REPORT_RANGE_DAYS = 366;

/** Ranges longer than this switch from daily buckets to monthly buckets. */
export const DAILY_BUCKET_MAX_DAYS = 31;

export type ReportInterval = "day" | "month";
export type ReportRange = { from: string; to: string };

/** True only for a real calendar day in `YYYY-MM-DD` form (rejects e.g. 2026-02-30). */
export function isValidReportDay(value: string): boolean {
  if (!DAY_PATTERN.test(value)) return false;
  const parsed = Date.parse(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed) && new Date(parsed).toISOString().slice(0, 10) === value;
}

/** Inclusive number of UTC days covered by a valid range. */
export function reportDaySpan(from: string, to: string): number {
  const start = Date.parse(`${from}T00:00:00.000Z`);
  const end = Date.parse(`${to}T00:00:00.000Z`);
  return Math.round((end - start) / DAY_MS) + 1;
}

/** Daily buckets for windows up to 31 days; monthly buckets for longer windows. */
export function reportIntervalFor(from: string, to: string): ReportInterval {
  return reportDaySpan(from, to) <= DAILY_BUCKET_MAX_DAYS ? "day" : "month";
}

/** Zero-filled bucket keys for the range, oldest first (`YYYY-MM-DD` or `YYYY-MM`). */
export function enumerateReportBuckets(range: ReportRange, interval: ReportInterval): string[] {
  if (interval === "day") {
    const days: string[] = [];
    const end = Date.parse(`${range.to}T00:00:00.000Z`);
    let cursor = Date.parse(`${range.from}T00:00:00.000Z`);
    while (cursor <= end && days.length < MAX_REPORT_RANGE_DAYS) {
      days.push(new Date(cursor).toISOString().slice(0, 10));
      cursor += DAY_MS;
    }
    return days;
  }

  const [startYear, startMonth] = range.from.split("-").map(Number) as [number, number];
  const [endYear, endMonth] = range.to.split("-").map(Number) as [number, number];
  const months: string[] = [];
  let year = startYear;
  let month = startMonth;
  while (
    (year < endYear || (year === endYear && month <= endMonth)) &&
    months.length < MAX_REPORT_RANGE_DAYS
  ) {
    months.push(`${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return months;
}

const queryDaySchema = (label: string) =>
  z
    .string({ error: `${label} date is required.` })
    .trim()
    .min(1, `${label} date is required.`);

/** `GET /api/crm/reports?from=YYYY-MM-DD&to=YYYY-MM-DD` — both dates are required. */
export const reportQuerySchema = z
  .object({
    from: queryDaySchema("From"),
    to: queryDaySchema("To"),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (!isValidReportDay(value.from)) {
      ctx.addIssue({
        code: "custom",
        path: ["from"],
        message: "From must be a valid date in YYYY-MM-DD format.",
      });
      return;
    }
    if (!isValidReportDay(value.to)) {
      ctx.addIssue({
        code: "custom",
        path: ["to"],
        message: "To must be a valid date in YYYY-MM-DD format.",
      });
      return;
    }
    if (value.from > value.to) {
      ctx.addIssue({ code: "custom", path: ["to"], message: "To must be on or after from." });
      return;
    }
    if (reportDaySpan(value.from, value.to) > MAX_REPORT_RANGE_DAYS) {
      ctx.addIssue({
        code: "custom",
        path: ["to"],
        message: `Date range cannot exceed ${MAX_REPORT_RANGE_DAYS} days.`,
      });
    }
  });

export type ReportQuery = z.infer<typeof reportQuerySchema>;

/** Headline totals for the selected range. Every amount is whole rupees. */
export type ReportSummary = {
  /** Sum of `sales.saleAmount` for sales dated inside the range. */
  totalSales: number;
  /** Sum of `payments.amount` (actual receipts) dated inside the range. */
  paymentsReceived: number;
  /** Confirmed clients created inside the range. */
  confirmedClients: number;
  /** Enquiries submitted inside the range. */
  newEnquiries: number;
};

export type ReportTrendPoint = {
  /** `YYYY-MM-DD` for daily buckets, `YYYY-MM` for monthly buckets. */
  bucket: string;
  sales: number;
  collections: number;
};

/** Records that carry no usable date field and therefore cannot be placed in a range. */
export type UndatedReportCounts = {
  sales: number;
  payments: number;
  confirmedClients: number;
  enquiries: number;
};

export type SalesReport = {
  range: ReportRange;
  interval: ReportInterval;
  summary: ReportSummary;
  trend: ReportTrendPoint[];
  undated: UndatedReportCounts;
};
