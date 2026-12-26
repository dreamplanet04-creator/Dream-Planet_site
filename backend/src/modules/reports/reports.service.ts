import type { Firestore } from "firebase-admin/firestore";
import { COLLECTIONS } from "../../services/collections.js";
import {
  enumerateReportBuckets,
  isValidReportDay,
  reportIntervalFor,
  type ReportInterval,
  type ReportRange,
  type ReportSummary,
  type ReportTrendPoint,
  type SalesReport,
  type UndatedReportCounts,
} from "./reports.schemas.js";

type RawRecord = Record<string, unknown>;

/** Reads a stored `YYYY-MM-DD` date field; null when missing or not a real calendar day. */
function readDateField(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return isValidReportDay(trimmed) ? trimmed : null;
}

/**
 * UTC calendar day (`YYYY-MM-DD`) of a stored ISO timestamp. Timestamps with a
 * timezone offset are converted to UTC first, so an event at 00:30+05:30 belongs
 * to the previous UTC day — the same boundary Sales and Payments dates use.
 */
function readTimestampDay(value: unknown): string | null {
  if (typeof value !== "string" || value.trim().length === 0) return null;
  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) return null;
  return new Date(parsed).toISOString().slice(0, 10);
}

/** First usable UTC day from a fallback chain; null when every candidate is unusable. */
function resolveDay(candidates: Array<string | null>): string | null {
  for (const candidate of candidates) {
    if (candidate !== null) return candidate;
  }
  return null;
}

/** Positive rupee amount from a stored number field; unusable values contribute 0. */
function readAmount(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return 0;
  return value;
}

function bucketOf(day: string, interval: ReportInterval): string {
  return interval === "month" ? day.slice(0, 7) : day;
}

/**
 * Reports service. One request aggregates the four source collections in
 * parallel and never writes to Firestore.
 *
 * Calculation rules:
 * - Total Sales is the sum of `sales.saleAmount` for sales dated in the range.
 *   Advance and remaining balance are never added to it.
 * - Payments Received is the sum of `payments.amount` receipts dated in the
 *   range. `sales.advanceAmount` is never used as a proxy for money collected,
 *   and outstanding balances never reduce or inflate the figure.
 * - Confirmed Clients counts confirmed-client records created in the range.
 *   Their `totalAmount`, `advanceReceived` and `remainingAmount` are booking
 *   balances, not sales or collections, so they are never summed into money.
 * - New Enquiries counts enquiries submitted in the range by `submittedAt`.
 * - Trend buckets re-use the same records and dates, independently per series.
 *
 * Legacy fallback policy for missing optional dates (checked in order):
 *   sales:            saleDate -> createdAt -> updatedAt
 *   payments:         paymentDate -> createdAt -> updatedAt
 *   confirmedClients: createdAt -> updatedAt
 *   enquiries:        submittedAt -> createdAt -> updatedAt
 * A record with no usable date at all cannot be placed in any range: it is
 * excluded from the figures and counted under `undated` so the gap stays
 * visible instead of being invented.
 */
export function createReportsService(db: Firestore) {
  async function readCollection(collectionName: string): Promise<RawRecord[]> {
    const snapshot = await db.collection(collectionName).get();
    return snapshot.docs.map((doc) => {
      const data = doc.data();
      return typeof data === "object" && data !== null ? (data as RawRecord) : {};
    });
  }

  return {
    async getSalesReport(range: ReportRange): Promise<SalesReport> {
      const [sales, payments, clients, enquiries] = await Promise.all([
        readCollection(COLLECTIONS.sales),
        readCollection(COLLECTIONS.payments),
        readCollection(COLLECTIONS.confirmedClients),
        readCollection(COLLECTIONS.enquiries),
      ]);

      const interval = reportIntervalFor(range.from, range.to);
      const trendByBucket = new Map<string, ReportTrendPoint>();
      for (const bucket of enumerateReportBuckets(range, interval)) {
        trendByBucket.set(bucket, { bucket, sales: 0, collections: 0 });
      }

      const summary: ReportSummary = {
        totalSales: 0,
        paymentsReceived: 0,
        confirmedClients: 0,
        newEnquiries: 0,
      };
      const undated: UndatedReportCounts = {
        sales: 0,
        payments: 0,
        confirmedClients: 0,
        enquiries: 0,
      };
      const inRange = (day: string) => day >= range.from && day <= range.to;

      // Total Sales: only `saleAmount` of sales dated in the range.
      for (const sale of sales) {
        const day = resolveDay([
          readDateField(sale["saleDate"]),
          readTimestampDay(sale["createdAt"]),
          readTimestampDay(sale["updatedAt"]),
        ]);
        if (day === null) {
          undated.sales += 1;
          continue;
        }
        if (!inRange(day)) continue;
        const amount = readAmount(sale["saleAmount"]);
        summary.totalSales += amount;
        const point = trendByBucket.get(bucketOf(day, interval));
        if (point) point.sales += amount;
      }

      // Payments Received: actual receipts from the Payments collection only.
      for (const payment of payments) {
        const day = resolveDay([
          readDateField(payment["paymentDate"]),
          readTimestampDay(payment["createdAt"]),
          readTimestampDay(payment["updatedAt"]),
        ]);
        if (day === null) {
          undated.payments += 1;
          continue;
        }
        if (!inRange(day)) continue;
        const amount = readAmount(payment["amount"]);
        summary.paymentsReceived += amount;
        const point = trendByBucket.get(bucketOf(day, interval));
        if (point) point.collections += amount;
      }

      // Confirmed Clients: counted by their stored creation (confirmation) date.
      for (const client of clients) {
        const day = resolveDay([
          readTimestampDay(client["createdAt"]),
          readTimestampDay(client["updatedAt"]),
        ]);
        if (day === null) {
          undated.confirmedClients += 1;
          continue;
        }
        if (inRange(day)) summary.confirmedClients += 1;
      }

      // New Enquiries: counted by their submittedAt timestamp.
      for (const enquiry of enquiries) {
        const day = resolveDay([
          readTimestampDay(enquiry["submittedAt"]),
          readTimestampDay(enquiry["createdAt"]),
          readTimestampDay(enquiry["updatedAt"]),
        ]);
        if (day === null) {
          undated.enquiries += 1;
          continue;
        }
        if (inRange(day)) summary.newEnquiries += 1;
      }

      return {
        range,
        interval,
        summary,
        trend: [...trendByBucket.values()],
        undated,
      };
    },
  };
}

export type ReportsService = ReturnType<typeof createReportsService>;
