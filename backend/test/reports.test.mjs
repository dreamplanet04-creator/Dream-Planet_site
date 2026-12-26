import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import { createApp } from "../src/app.ts";

// ---------------------------------------------------------------------------
// In-memory Firestore fake (only the API surface the reports service uses)
// ---------------------------------------------------------------------------

function clone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function createFakeFirestore(seed = {}) {
  const collections = new Map();
  for (const [name, documents] of Object.entries(seed)) {
    collections.set(
      name,
      new Map(Object.entries(documents).map(([id, data]) => [id, clone(data)])),
    );
  }
  const counts = { reads: 0, writes: 0 };

  function collectionMap(name) {
    if (!collections.has(name)) collections.set(name, new Map());
    return collections.get(name);
  }

  function makeRef(name, id) {
    return {
      id,
      path: `${name}/${id}`,
      async get() {
        counts.reads += 1;
        const data = collectionMap(name).get(id);
        return { id, exists: data !== undefined, data: () => clone(data) };
      },
      async create(data) {
        if (collectionMap(name).has(id)) {
          throw Object.assign(new Error("already exists"), { code: 6 });
        }
        collectionMap(name).set(id, clone(data));
        counts.writes += 1;
      },
      async set(data) {
        collectionMap(name).set(id, clone(data));
        counts.writes += 1;
      },
      async delete() {
        collectionMap(name).delete(id);
        counts.writes += 1;
      },
    };
  }

  return {
    counts,
    db: {
      collection(name) {
        return {
          doc(id) {
            return makeRef(name, id);
          },
          async get() {
            counts.reads += 1;
            const docs = [...collectionMap(name).keys()].map((id) => ({
              id,
              exists: true,
              data: () => clone(collectionMap(name).get(id)),
            }));
            return { docs };
          },
        };
      },
      doc(path) {
        const [name, ...rest] = path.split("/");
        return makeRef(name, rest.join("/"));
      },
    },
  };
}

// ---------------------------------------------------------------------------
// Firebase ID token verifier fake + HTTP harness
// ---------------------------------------------------------------------------

async function verifyToken(token) {
  if (token === "admin-token") return { uid: "admin-1", email: "admin@example.com" };
  if (token === "user-token") return { uid: "user-1", email: null };
  throw Object.assign(new Error("Invalid token"), { code: "auth/argument-error" });
}

const ADMIN_TOKEN = "admin-token";
const JUNE = "from=2026-06-01&to=2026-06-30";

async function withServer(seed, run) {
  const fake = createFakeFirestore(seed);
  const app = createApp({ db: fake.db, verifyToken });
  const server = app.listen(0);
  await once(server, "listening");
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const request = async (path, requestOptions = {}) => {
    const headers = { ...(requestOptions.headers ?? {}) };
    if (requestOptions.token) headers.Authorization = `Bearer ${requestOptions.token}`;
    const response = await fetch(`${baseUrl}${path}`, {
      method: requestOptions.method ?? "GET",
      headers,
    });
    const text = await response.text();
    let parsed = null;
    if (text.length > 0) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = text;
      }
    }
    return { status: response.status, body: parsed };
  };

  try {
    await run({ request, fake });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

function baseSeed() {
  return { admins: { "admin-1": { role: "admin", email: "admin@example.com" } } };
}

/**
 * Deterministic fixture spanning May–July 2026. In range for 2026-06-01..2026-06-30:
 * - sales: sale-in-1 (01 Jun, 80000), sale-in-2 (30 Jun, 120000), sale-legacy (15 Jun, 15000)
 * - payments: pay-in-1 (02 Jun, 30000), pay-in-2 (30 Jun, 5000), pay-legacy (10 Jun, 4000)
 * - confirmedClients: client-in-1, client-in-2, client-legacy
 * - enquiries: enq-in-1, enq-in-2, enq-legacy (offset timestamp -> 11 Jun UTC)
 */
function juneSeed() {
  return {
    ...baseSeed(),
    sales: {
      "sale-in-1": {
        id: "sale-in-1",
        saleDate: "2026-06-01",
        saleAmount: 80000,
        advanceAmount: 20000,
        remainingAmount: 60000,
        createdAt: "2026-06-01T09:00:00.000Z",
      },
      "sale-in-2": {
        id: "sale-in-2",
        saleDate: "2026-06-30",
        saleAmount: 120000,
        advanceAmount: 120000,
        remainingAmount: 0,
        createdAt: "2026-06-30T23:59:59.000Z",
      },
      "sale-out-before": {
        id: "sale-out-before",
        saleDate: "2026-05-31",
        saleAmount: 50000,
        advanceAmount: 10000,
        remainingAmount: 40000,
        createdAt: "2026-05-31T10:00:00.000Z",
      },
      "sale-out-after": {
        id: "sale-out-after",
        saleDate: "2026-07-01",
        saleAmount: 70000,
        advanceAmount: 0,
        remainingAmount: 70000,
        createdAt: "2026-07-01T00:00:00.000Z",
      },
      "sale-legacy": {
        id: "sale-legacy",
        // Legacy record with no saleDate: falls back to createdAt.
        saleAmount: 15000,
        advanceAmount: 5000,
        remainingAmount: 10000,
        createdAt: "2026-06-15T12:00:00.000Z",
      },
    },
    payments: {
      "pay-in-1": {
        id: "pay-in-1",
        saleId: "sale-in-1",
        paymentDate: "2026-06-02",
        amount: 30000,
        createdAt: "2026-06-02T10:00:00.000Z",
      },
      "pay-in-2": {
        id: "pay-in-2",
        saleId: "sale-in-1",
        paymentDate: "2026-06-30",
        amount: 5000,
        createdAt: "2026-06-30T23:59:59.000Z",
      },
      "pay-out": {
        id: "pay-out",
        saleId: "sale-out-before",
        paymentDate: "2026-05-31",
        amount: 9000,
        createdAt: "2026-05-31T10:00:00.000Z",
      },
      "pay-legacy": {
        id: "pay-legacy",
        saleId: "sale-in-1",
        // No paymentDate: falls back to createdAt.
        amount: 4000,
        createdAt: "2026-06-10T00:00:00.000Z",
      },
    },
    confirmedClients: {
      "client-in-1": {
        id: "client-in-1",
        totalAmount: 500000,
        advanceReceived: 100000,
        remainingAmount: 400000,
        createdAt: "2026-06-03T05:00:00.000Z",
      },
      "client-in-2": {
        id: "client-in-2",
        totalAmount: 250000,
        advanceReceived: 0,
        remainingAmount: 250000,
        createdAt: "2026-06-30T23:59:59.000Z",
      },
      "client-out-before": {
        id: "client-out-before",
        totalAmount: 990000,
        advanceReceived: 0,
        remainingAmount: 990000,
        createdAt: "2026-05-31T23:59:59.000Z",
      },
      "client-out-after": {
        id: "client-out-after",
        totalAmount: 880000,
        advanceReceived: 0,
        remainingAmount: 880000,
        createdAt: "2026-07-01T00:00:00.000Z",
      },
      "client-legacy": {
        id: "client-legacy",
        totalAmount: 400000,
        advanceReceived: 50000,
        remainingAmount: 350000,
        // No createdAt: falls back to updatedAt.
        updatedAt: "2026-06-20T08:00:00.000Z",
      },
    },
    enquiries: {
      "enq-in-1": { id: "enq-in-1", submittedAt: "2026-06-05T10:00:00.000Z" },
      "enq-in-2": { id: "enq-in-2", submittedAt: "2026-06-30T23:59:59.000Z" },
      "enq-out-before": { id: "enq-out-before", submittedAt: "2026-05-31T23:59:59.000Z" },
      "enq-out-after": { id: "enq-out-after", submittedAt: "2026-07-01T00:00:00.000Z" },
      "enq-legacy": {
        id: "enq-legacy",
        // No submittedAt: falls back to createdAt; +05:30 offset maps to 11 Jun UTC.
        createdAt: "2026-06-12T00:30:00+05:30",
      },
    },
  };
}

// ---------------------------------------------------------------------------
// Aggregation, trend and date handling
// ---------------------------------------------------------------------------

test("reports aggregate the four collections for the selected range", async () => {
  await withServer(juneSeed(), async ({ request, fake }) => {
    const response = await request(`/api/crm/reports?${JUNE}`, { token: ADMIN_TOKEN });
    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);

    const report = response.body.data;
    assert.deepEqual(report.range, { from: "2026-06-01", to: "2026-06-30" });
    assert.equal(report.interval, "day");
    assert.deepEqual(report.summary, {
      totalSales: 215000,
      paymentsReceived: 39000,
      confirmedClients: 3,
      newEnquiries: 3,
    });
    assert.deepEqual(report.undated, { sales: 0, payments: 0, confirmedClients: 0, enquiries: 0 });

    // Zero-filled daily buckets for the whole 30-day window.
    assert.equal(report.trend.length, 30);
    assert.equal(report.trend[0].bucket, "2026-06-01");
    assert.equal(report.trend[29].bucket, "2026-06-30");
    const bucket = (key) => report.trend.find((point) => point.bucket === key);
    assert.deepEqual(bucket("2026-06-01"), { bucket: "2026-06-01", sales: 80000, collections: 0 });
    assert.deepEqual(bucket("2026-06-02"), { bucket: "2026-06-02", sales: 0, collections: 30000 });
    assert.deepEqual(bucket("2026-06-03"), { bucket: "2026-06-03", sales: 0, collections: 0 });
    assert.deepEqual(bucket("2026-06-10"), { bucket: "2026-06-10", sales: 0, collections: 4000 });
    assert.deepEqual(bucket("2026-06-15"), { bucket: "2026-06-15", sales: 15000, collections: 0 });
    assert.deepEqual(bucket("2026-06-30"), {
      bucket: "2026-06-30",
      sales: 120000,
      collections: 5000,
    });
    // Enquiries and confirmed clients never appear in the money trend.
    assert.deepEqual(bucket("2026-06-11"), { bucket: "2026-06-11", sales: 0, collections: 0 });
    assert.deepEqual(bucket("2026-06-20"), { bucket: "2026-06-20", sales: 0, collections: 0 });

    // Trend series reconcile exactly with the summary totals.
    const salesFromTrend = report.trend.reduce((sum, point) => sum + point.sales, 0);
    const collectionsFromTrend = report.trend.reduce((sum, point) => sum + point.collections, 0);
    assert.equal(salesFromTrend, report.summary.totalSales);
    assert.equal(collectionsFromTrend, report.summary.paymentsReceived);

    // Reading a report never writes to Firestore.
    assert.equal(fake.counts.writes, 0);
  });
});

test("sales amount, actual receipts and remaining balances stay separate figures", async () => {
  const seed = {
    ...baseSeed(),
    sales: {
      "sale-1": {
        id: "sale-1",
        saleDate: "2026-06-05",
        saleAmount: 80000,
        advanceAmount: 20000,
        remainingAmount: 60000,
        createdAt: "2026-06-05T09:00:00.000Z",
      },
    },
    payments: {
      "payment-1": {
        id: "payment-1",
        saleId: "sale-1",
        paymentDate: "2026-06-06",
        amount: 30000,
        createdAt: "2026-06-06T09:00:00.000Z",
      },
    },
    confirmedClients: {
      "client-1": {
        id: "client-1",
        totalAmount: 80000,
        advanceReceived: 50000,
        remainingAmount: 30000,
        createdAt: "2026-06-07T09:00:00.000Z",
      },
    },
  };

  await withServer(seed, async ({ request }) => {
    const response = await request("/api/crm/reports?from=2026-06-01&to=2026-06-07", {
      token: ADMIN_TOKEN,
    });
    assert.equal(response.status, 200);
    const { summary, trend } = response.body.data;

    // Total Sales: only the sale's saleAmount (80000). Never the advance (20000),
    // the remaining balance (60000) or the confirmed client's total (80000 more).
    assert.equal(summary.totalSales, 80000);
    // Payments Received: only the recorded receipt (30000). The sale's advance is
    // not a receipt here, and the confirmed client's advance/remaining are ignored.
    assert.equal(summary.paymentsReceived, 30000);
    assert.equal(summary.confirmedClients, 1);
    assert.equal(summary.newEnquiries, 0);

    assert.deepEqual(
      trend.find((point) => point.bucket === "2026-06-05"),
      { bucket: "2026-06-05", sales: 80000, collections: 0 },
    );
    assert.deepEqual(
      trend.find((point) => point.bucket === "2026-06-06"),
      { bucket: "2026-06-06", sales: 0, collections: 30000 },
    );
    assert.deepEqual(
      trend.find((point) => point.bucket === "2026-06-07"),
      { bucket: "2026-06-07", sales: 0, collections: 0 },
    );
  });
});

test("ranges longer than 31 days use zero-filled monthly buckets", async () => {
  const seed = {
    ...baseSeed(),
    sales: {
      "sale-jan": { id: "sale-jan", saleDate: "2026-01-20", saleAmount: 1000 },
      "sale-feb": { id: "sale-feb", saleDate: "2026-02-10", saleAmount: 2000 },
      "sale-before": { id: "sale-before", saleDate: "2026-01-14", saleAmount: 4000 },
    },
    payments: {
      "pay-feb": { id: "pay-feb", saleId: "sale-jan", paymentDate: "2026-02-28", amount: 300 },
      "pay-mar": { id: "pay-mar", saleId: "sale-jan", paymentDate: "2026-03-01", amount: 500 },
      "pay-after": {
        id: "pay-after",
        saleId: "sale-jan",
        paymentDate: "2026-03-06",
        amount: 700,
      },
    },
  };

  await withServer(seed, async ({ request }) => {
    const response = await request("/api/crm/reports?from=2026-01-15&to=2026-03-05", {
      token: ADMIN_TOKEN,
    });
    assert.equal(response.status, 200);
    const report = response.body.data;
    assert.equal(report.interval, "month");
    assert.deepEqual(report.summary, {
      totalSales: 3000,
      paymentsReceived: 800,
      confirmedClients: 0,
      newEnquiries: 0,
    });
    assert.deepEqual(report.trend, [
      { bucket: "2026-01", sales: 1000, collections: 0 },
      { bucket: "2026-02", sales: 2000, collections: 300 },
      { bucket: "2026-03", sales: 0, collections: 500 },
    ]);

    // 31 days stays daily; 32 days switches to monthly.
    const daily = await request("/api/crm/reports?from=2026-06-01&to=2026-07-01", {
      token: ADMIN_TOKEN,
    });
    assert.equal(daily.status, 200);
    assert.equal(daily.body.data.interval, "day");
    assert.equal(daily.body.data.trend.length, 31);
    const monthly = await request("/api/crm/reports?from=2026-06-01&to=2026-07-02", {
      token: ADMIN_TOKEN,
    });
    assert.equal(monthly.status, 200);
    assert.equal(monthly.body.data.interval, "month");
    assert.deepEqual(
      monthly.body.data.trend.map((point) => point.bucket),
      ["2026-06", "2026-07"],
    );
  });
});

test("timestamps with timezone offsets are bucketed by their UTC day", async () => {
  const seed = {
    ...baseSeed(),
    sales: {
      "sale-day": { id: "sale-day", saleDate: "2026-06-01", saleAmount: 100 },
    },
    confirmedClients: {
      "client-start": {
        id: "client-start",
        createdAt: "2026-06-01T00:00:00.000Z",
      },
      "client-prev": {
        id: "client-prev",
        createdAt: "2026-05-31T23:59:59.999Z",
      },
      "client-offset-in": {
        id: "client-offset-in",
        // 00:30 on 1 July in +05:30 is still 30 June in UTC.
        createdAt: "2026-07-01T00:30:00+05:30",
      },
      "client-offset-out": {
        id: "client-offset-out",
        // 00:30 on 1 June in +05:30 is 31 May in UTC, so outside the June range.
        createdAt: "2026-06-01T00:30:00+05:30",
      },
    },
    enquiries: {
      "enq-offset-in": {
        id: "enq-offset-in",
        submittedAt: "2026-07-01T00:30:00+05:30",
      },
      "enq-end": { id: "enq-end", submittedAt: "2026-06-30T23:59:59.999Z" },
      "enq-offset-out": {
        id: "enq-offset-out",
        submittedAt: "2026-06-01T00:30:00+05:30",
      },
    },
  };

  await withServer(seed, async ({ request }) => {
    const response = await request(`/api/crm/reports?${JUNE}`, { token: ADMIN_TOKEN });
    assert.equal(response.status, 200);
    const { summary, trend } = response.body.data;
    // The date-only saleDate has no timezone to shift: 2026-06-01 is included.
    assert.equal(summary.totalSales, 100);
    assert.equal(summary.confirmedClients, 2); // client-start + client-offset-in
    assert.equal(summary.newEnquiries, 2); // enq-offset-in + enq-end
    assert.deepEqual(trend[0], { bucket: "2026-06-01", sales: 100, collections: 0 });
    assert.deepEqual(trend[29], { bucket: "2026-06-30", sales: 0, collections: 0 });
  });
});

test("legacy records fall back to their next stored date; undated ones are counted", async () => {
  const seed = {
    ...baseSeed(),
    sales: {
      "sale-fallback": {
        id: "sale-fallback",
        // Invalid calendar day in saleDate falls through to createdAt.
        saleDate: "2026-02-30",
        saleAmount: 10000,
        createdAt: "2026-06-05T10:00:00.000Z",
      },
      "sale-updated": {
        id: "sale-updated",
        saleAmount: 20000,
        updatedAt: "2026-06-06T10:00:00.000Z",
      },
      "sale-undated": { id: "sale-undated", saleAmount: 30000 },
    },
    payments: {
      "pay-fallback": {
        id: "pay-fallback",
        saleId: "sale-fallback",
        paymentDate: "not-a-date",
        amount: 4000,
        createdAt: "2026-06-07T10:00:00.000Z",
      },
      "pay-undated": { id: "pay-undated", saleId: "sale-fallback", amount: 5000 },
    },
    confirmedClients: {
      "client-updated": { id: "client-updated", updatedAt: "2026-06-08T10:00:00.000Z" },
      "client-undated": { id: "client-undated" },
    },
    enquiries: {
      "enq-created": { id: "enq-created", createdAt: "2026-06-09T10:00:00.000Z" },
      "enq-undated": { id: "enq-undated" },
    },
  };

  await withServer(seed, async ({ request }) => {
    const response = await request(`/api/crm/reports?${JUNE}`, { token: ADMIN_TOKEN });
    assert.equal(response.status, 200);
    const report = response.body.data;
    assert.deepEqual(report.summary, {
      totalSales: 30000,
      paymentsReceived: 4000,
      confirmedClients: 1,
      newEnquiries: 1,
    });
    assert.deepEqual(report.undated, { sales: 1, payments: 1, confirmedClients: 1, enquiries: 1 });
    const bucket = (key) => report.trend.find((point) => point.bucket === key);
    assert.deepEqual(bucket("2026-06-05"), { bucket: "2026-06-05", sales: 10000, collections: 0 });
    assert.deepEqual(bucket("2026-06-06"), { bucket: "2026-06-06", sales: 20000, collections: 0 });
    assert.deepEqual(bucket("2026-06-07"), { bucket: "2026-06-07", sales: 0, collections: 4000 });
  });
});

// ---------------------------------------------------------------------------
// Validation, authorization and empty datasets
// ---------------------------------------------------------------------------

test("report queries require valid from/to dates within 366 days", async () => {
  await withServer(juneSeed(), async ({ request }) => {
    const missingBoth = await request("/api/crm/reports", { token: ADMIN_TOKEN });
    assert.equal(missingBoth.status, 400);
    assert.equal(missingBoth.body.error.code, "VALIDATION_ERROR");
    assert.equal(missingBoth.body.error.message, "Query validation failed.");
    assert.deepEqual(missingBoth.body.error.details, [
      { path: "from", message: "From date is required." },
      { path: "to", message: "To date is required." },
    ]);

    const onlyFrom = await request("/api/crm/reports?from=2026-06-01", { token: ADMIN_TOKEN });
    assert.equal(onlyFrom.status, 400);
    assert.deepEqual(onlyFrom.body.error.details, [
      { path: "to", message: "To date is required." },
    ]);

    const onlyTo = await request("/api/crm/reports?to=2026-06-30", { token: ADMIN_TOKEN });
    assert.equal(onlyTo.status, 400);
    assert.deepEqual(onlyTo.body.error.details, [
      { path: "from", message: "From date is required." },
    ]);

    const badFormat = await request("/api/crm/reports?from=01-06-2026&to=2026-06-30", {
      token: ADMIN_TOKEN,
    });
    assert.equal(badFormat.status, 400);
    assert.deepEqual(badFormat.body.error.details, [
      { path: "from", message: "From must be a valid date in YYYY-MM-DD format." },
    ]);

    const badCalendarDay = await request("/api/crm/reports?from=2026-02-30&to=2026-03-01", {
      token: ADMIN_TOKEN,
    });
    assert.equal(badCalendarDay.status, 400);
    assert.deepEqual(badCalendarDay.body.error.details, [
      { path: "from", message: "From must be a valid date in YYYY-MM-DD format." },
    ]);

    const reversed = await request("/api/crm/reports?from=2026-06-30&to=2026-06-01", {
      token: ADMIN_TOKEN,
    });
    assert.equal(reversed.status, 400);
    assert.deepEqual(reversed.body.error.details, [
      { path: "to", message: "To must be on or after from." },
    ]);

    const tooLong = await request("/api/crm/reports?from=2025-01-01&to=2026-01-02", {
      token: ADMIN_TOKEN,
    });
    assert.equal(tooLong.status, 400);
    assert.deepEqual(tooLong.body.error.details, [
      { path: "to", message: "Date range cannot exceed 366 days." },
    ]);

    const unknownParam = await request(`/api/crm/reports?${JUNE}&limit=5`, {
      token: ADMIN_TOKEN,
    });
    assert.equal(unknownParam.status, 400);
    assert.deepEqual(unknownParam.body.error.details, [
      { path: "limit", message: 'Unrecognized field "limit".' },
    ]);

    // A full leap year (366 days) and a single day are both accepted.
    const leapYear = await request("/api/crm/reports?from=2024-01-01&to=2024-12-31", {
      token: ADMIN_TOKEN,
    });
    assert.equal(leapYear.status, 200);
    assert.equal(leapYear.body.data.interval, "month");
    assert.equal(leapYear.body.data.trend.length, 12);

    const singleDay = await request("/api/crm/reports?from=2026-06-01&to=2026-06-01", {
      token: ADMIN_TOKEN,
    });
    assert.equal(singleDay.status, 200);
    assert.equal(singleDay.body.data.interval, "day");
    assert.deepEqual(singleDay.body.data.trend, [
      { bucket: "2026-06-01", sales: 80000, collections: 0 },
    ]);
    assert.deepEqual(singleDay.body.data.range, { from: "2026-06-01", to: "2026-06-01" });
  });
});

test("reports require an authenticated administrator", async () => {
  await withServer(juneSeed(), async ({ request }) => {
    const anonymous = await request(`/api/crm/reports?${JUNE}`);
    assert.equal(anonymous.status, 401);
    assert.equal(anonymous.body.success, false);
    assert.equal(anonymous.body.error.code, "UNAUTHENTICATED");

    const invalidToken = await request(`/api/crm/reports?${JUNE}`, { token: "bogus" });
    assert.equal(invalidToken.status, 401);
    assert.equal(invalidToken.body.error.code, "UNAUTHENTICATED");

    const nonAdmin = await request(`/api/crm/reports?${JUNE}`, { token: "user-token" });
    assert.equal(nonAdmin.status, 403);
    assert.equal(nonAdmin.body.error.code, "FORBIDDEN");

    const admin = await request(`/api/crm/reports?${JUNE}`, { token: ADMIN_TOKEN });
    assert.equal(admin.status, 200);
    assert.equal(admin.body.success, true);

    // The endpoint is read-only: other methods are not routed.
    const post = await request(`/api/crm/reports?${JUNE}`, {
      token: ADMIN_TOKEN,
      method: "POST",
    });
    assert.equal(post.status, 404);
  });
});

test("an empty database reports real zeros with zero-filled buckets", async () => {
  await withServer(baseSeed(), async ({ request, fake }) => {
    const response = await request("/api/crm/reports?from=2026-06-01&to=2026-06-04", {
      token: ADMIN_TOKEN,
    });
    assert.equal(response.status, 200);
    assert.deepEqual(response.body.data, {
      range: { from: "2026-06-01", to: "2026-06-04" },
      interval: "day",
      summary: { totalSales: 0, paymentsReceived: 0, confirmedClients: 0, newEnquiries: 0 },
      trend: [
        { bucket: "2026-06-01", sales: 0, collections: 0 },
        { bucket: "2026-06-02", sales: 0, collections: 0 },
        { bucket: "2026-06-03", sales: 0, collections: 0 },
        { bucket: "2026-06-04", sales: 0, collections: 0 },
      ],
      undated: { sales: 0, payments: 0, confirmedClients: 0, enquiries: 0 },
    });
    assert.equal(fake.counts.writes, 0);
  });
});
