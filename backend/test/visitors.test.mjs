import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import { createApp } from "../src/app.ts";

// ---------------------------------------------------------------------------
// In-memory Firestore fake (only the API surface the analytics service uses)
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
    const ref = {
      id,
      path: `${name}/${id}`,
      async get() {
        counts.reads += 1;
        const data = collectionMap(name).get(id);
        return { id, exists: data !== undefined, data: () => clone(data), ref };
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
    return ref;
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
              ref: makeRef(name, id),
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
    document(name, id) {
      return clone(collectionMap(name).get(id));
    },
    documents(name) {
      return Object.fromEntries(
        [...collectionMap(name).entries()].map(([id, data]) => [id, clone(data)]),
      );
    },
    ids(name) {
      return [...collectionMap(name).keys()].sort();
    },
  };
}

// ---------------------------------------------------------------------------
// Firebase ID token verifier fake + HTTP harness
// ---------------------------------------------------------------------------

async function verifyToken(token) {
  if (token === "admin-token") return { uid: "admin-1", email: "admin@example.com" };
  if (token === "user-token") return { uid: "user-1", email: null };
  if (token === "user2-token") return { uid: "user-2", email: "rahul@example.test" };
  if (token === "expired-token") {
    throw Object.assign(new Error("Expired token"), { code: "auth/id-token-expired" });
  }
  throw Object.assign(new Error("Invalid token"), { code: "auth/argument-error" });
}

const ADMIN_TOKEN = "admin-token";

async function withServer(options, run) {
  const { seed = createAnalyticsSeed() } = options;
  const fake = createFakeFirestore(seed);
  const app = createApp({ db: fake.db, verifyToken });
  const server = app.listen(0);
  await once(server, "listening");
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const request = async (path, requestOptions = {}) => {
    const headers = { ...(requestOptions.headers ?? {}) };
    if (requestOptions.token) headers.Authorization = `Bearer ${requestOptions.token}`;
    if (requestOptions.body !== undefined && !headers["Content-Type"]) {
      headers["Content-Type"] = "application/json";
    }
    const body =
      requestOptions.body === undefined
        ? undefined
        : typeof requestOptions.body === "string"
          ? requestOptions.body
          : JSON.stringify(requestOptions.body);
    const response = await fetch(`${baseUrl}${path}`, {
      method: requestOptions.method ?? "GET",
      headers,
      body,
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
    return { status: response.status, headers: response.headers, body: parsed };
  };

  try {
    await run({ request, fake });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

function eventDoc(id, overrides) {
  return {
    id,
    eventType: "page_view",
    visitorId: "visitor-aaaa",
    path: "/",
    destinationSlug: "",
    packageSlug: "",
    userId: "",
    occurredAt: "2026-06-01T00:00:00.000Z",
    ...overrides,
  };
}

function analyticsBaseSeed() {
  return {
    admins: {
      "admin-1": { role: "admin", email: "admin@example.com" },
    },
    destinations: {
      kashmir: { slug: "kashmir", name: "Kashmir" },
      maldives: { slug: "maldives", name: "Maldives" },
    },
    packages: {
      "kashmir-paradise-escape": {
        slug: "kashmir-paradise-escape",
        title: "Kashmir Paradise Escape",
      },
    },
  };
}

/**
 * Deterministic fixture spanning 2026-05-01 .. 2026-06-02.
 *
 * In range for 2026-06-01..2026-06-02: evt-1, evt-2, evt-3, evt-4, evt-6, evt-7.
 * Out of range: evt-5, evt-8, evt-9 (evt-9 still makes user-2 a returning user).
 */
function createAnalyticsSeed() {
  return {
    ...analyticsBaseSeed(),
    visitorEvents: {
      "evt-1": eventDoc("evt-1", { occurredAt: "2026-06-01T10:00:00.000Z" }),
      "evt-2": eventDoc("evt-2", {
        path: "/packages/kashmir-paradise-escape",
        destinationSlug: "kashmir",
        packageSlug: "kashmir-paradise-escape",
        occurredAt: "2026-06-01T11:00:00.000Z",
      }),
      "evt-3": eventDoc("evt-3", {
        visitorId: "visitor-bbbb",
        path: "/destinations/kashmir",
        destinationSlug: "kashmir",
        occurredAt: "2026-06-02T09:00:00.000Z",
      }),
      "evt-4": eventDoc("evt-4", {
        eventType: "login",
        userId: "user-1",
        occurredAt: "2026-06-02T12:00:00.000Z",
      }),
      "evt-5": eventDoc("evt-5", {
        visitorId: "visitor-cccc",
        occurredAt: "2026-05-31T08:00:00.000Z",
      }),
      "evt-6": eventDoc("evt-6", {
        visitorId: "visitor-cccc",
        path: "/destinations/maldives",
        destinationSlug: "maldives",
        occurredAt: "2026-06-02T13:00:00.000Z",
      }),
      "evt-7": eventDoc("evt-7", {
        visitorId: "visitor-dddd",
        path: "/packages/unknown-package",
        packageSlug: "unknown-package",
        userId: "user-2",
        occurredAt: "2026-06-02T15:00:00.000Z",
      }),
      "evt-8": eventDoc("evt-8", {
        destinationSlug: "kashmir",
        occurredAt: "2026-05-30T10:00:00.000Z",
      }),
      "evt-9": eventDoc("evt-9", {
        visitorId: "visitor-dddd",
        path: "/account",
        userId: "user-2",
        occurredAt: "2026-05-01T09:00:00.000Z",
      }),
    },
    visitorUsers: {
      "user-1": {
        id: "user-1",
        name: "Asha Rao",
        email: "asha@example.test",
        firstSeenAt: "2026-06-02T12:00:00.000Z",
        lastSeenAt: "2026-06-02T12:00:00.000Z",
      },
      "user-2": {
        id: "user-2",
        name: "Rahul Mehta",
        email: "rahul@example.test",
        firstSeenAt: "2026-05-01T09:00:00.000Z",
        lastSeenAt: "2026-06-02T15:00:00.000Z",
      },
      // Profile without any events: must never be reported as an active user.
      "user-ghost": {
        id: "user-ghost",
        name: "Ghost User",
        email: "ghost@example.test",
        firstSeenAt: "2026-01-01T00:00:00.000Z",
        lastSeenAt: "2026-01-01T00:00:00.000Z",
      },
    },
  };
}

// ---------------------------------------------------------------------------
// Public event ingestion
// ---------------------------------------------------------------------------

test("public visitor events validate strictly and store only allow-listed fields", async () => {
  await withServer({ seed: analyticsBaseSeed() }, async ({ request, fake }) => {
    const valid = {
      eventType: "page_view",
      visitorId: "visitor-1111",
      path: "/packages/kashmir-paradise-escape?utm_source=newsletter#gallery",
      destinationSlug: "kashmir",
      packageSlug: "kashmir-paradise-escape",
    };

    const invalidBodies = [
      {
        label: "client timestamp",
        body: { ...valid, occurredAt: "2020-01-01T00:00:00.000Z" },
        path: "occurredAt",
      },
      { label: "raw ip address", body: { ...valid, ip: "203.0.113.7" }, path: "ip" },
      { label: "auth token", body: { ...valid, token: "secret-token" }, path: "token" },
      { label: "unknown event type", body: { ...valid, eventType: "click" }, path: "eventType" },
      { label: "short visitor id", body: { ...valid, visitorId: "abc" }, path: "visitorId" },
      { label: "path without leading slash", body: { ...valid, path: "packages" }, path: "path" },
      {
        label: "protocol relative path",
        body: { ...valid, path: "//evil.example/x" },
        path: "path",
      },
      {
        label: "invalid destination slug",
        body: { ...valid, destinationSlug: "Kashmir Paradise!" },
        path: "destinationSlug",
      },
      {
        label: "login without user",
        body: { eventType: "login", visitorId: "visitor-1111", path: "/" },
        path: "user",
      },
      {
        label: "invalid profile email",
        body: {
          eventType: "login",
          visitorId: "visitor-1111",
          path: "/",
          user: { id: "user-1", email: "not-an-email" },
        },
        path: "user.email",
      },
      {
        label: "profile token",
        body: {
          eventType: "login",
          visitorId: "visitor-1111",
          path: "/",
          user: { id: "user-1", token: "secret" },
        },
        path: "token",
      },
      { label: "missing path", body: { eventType: "page_view", visitorId: "visitor-1111" }, path: "path" },
    ];

    for (const { label, body, path } of invalidBodies) {
      const response = await request("/api/analytics/events", { method: "POST", body });
      assert.equal(response.status, 400, label);
      assert.equal(response.body.error.code, "VALIDATION_ERROR", label);
      assert.ok(
        response.body.error.details.some((issue) => issue.path === path),
        `${label}: expected an issue at ${path}, got ${JSON.stringify(response.body.error.details)}`,
      );
    }
    assert.equal(fake.counts.writes, 0);

    const created = await request("/api/analytics/events", {
      method: "POST",
      body: valid,
      headers: {
        "User-Agent": "dreamplanet-test-agent/1.0",
        "X-Forwarded-For": "203.0.113.7",
        Authorization: "Bearer secret-token",
      },
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.success, true);
    const receipt = created.body.data;
    assert.deepEqual(Object.keys(receipt).sort(), ["id", "occurredAt"]);
    assert.match(receipt.id, /^evt-/);
    assert.equal(Number.isNaN(Date.parse(receipt.occurredAt)), false);

    const stored = fake.document("visitorEvents", receipt.id);
    assert.deepEqual(Object.keys(stored).sort(), [
      "createdAt",
      "destinationSlug",
      "eventType",
      "id",
      "occurredAt",
      "packageSlug",
      "path",
      "updatedAt",
      "userId",
      "visitorId",
    ]);
    assert.equal(stored.eventType, "page_view");
    assert.equal(stored.visitorId, "visitor-1111");
    // Query string and hash are stripped before storage.
    assert.equal(stored.path, "/packages/kashmir-paradise-escape");
    assert.equal(stored.destinationSlug, "kashmir");
    assert.equal(stored.packageSlug, "kashmir-paradise-escape");
    assert.equal(stored.userId, "");
    assert.equal(stored.occurredAt, receipt.occurredAt);
    assert.equal(fake.counts.writes, 1);

    const serialized = JSON.stringify(fake.documents("visitorEvents"));
    for (const secret of [
      "secret-token",
      "203.0.113.7",
      "dreamplanet-test-agent",
      "utm_source",
    ]) {
      assert.equal(serialized.includes(secret), false, `stored events leaked ${secret}`);
    }
  });
});

test("public visitor events reject malformed JSON and oversized bodies", async () => {
  await withServer({ seed: analyticsBaseSeed() }, async ({ request, fake }) => {
    const malformed = await request("/api/analytics/events", {
      method: "POST",
      body: "{not-json",
    });
    assert.equal(malformed.status, 400);
    assert.equal(malformed.body.success, false);
    assert.equal(malformed.body.error.code, "BAD_REQUEST");
    assert.equal(malformed.body.error.message, "Request body must be valid JSON.");

    const oversized = await request("/api/analytics/events", {
      method: "POST",
      body: { eventType: "page_view", visitorId: "visitor-1111", path: `/${"x".repeat(9000)}` },
    });
    assert.equal(oversized.status, 413);
    assert.equal(oversized.body.success, false);
    assert.equal(oversized.body.error.code, "BAD_REQUEST");
    assert.equal(oversized.body.error.message, "Request body is too large.");

    assert.equal(fake.counts.writes, 0);
  });
});

test("public visitor events are rate limited per client", async () => {
  await withServer({ seed: analyticsBaseSeed() }, async ({ request, fake }) => {
    const body = { eventType: "page_view", visitorId: "visitor-rate-0001", path: "/" };
    for (let attempt = 1; attempt <= 120; attempt += 1) {
      const allowed = await request("/api/analytics/events", { method: "POST", body });
      assert.equal(allowed.status, 201, `event ${attempt}`);
    }

    const limited = await request("/api/analytics/events", { method: "POST", body });
    assert.equal(limited.status, 429);
    assert.equal(limited.body.success, false);
    assert.equal(limited.body.error.code, "RATE_LIMITED");
    assert.equal(limited.body.error.message, "Too many visitor events. Please slow down.");
    assert.ok(Number(limited.headers.get("retry-after")) >= 1);
    assert.equal(fake.ids("visitorEvents").length, 120);
  });
});

test("login and signup events upsert one profile per user without storing secrets", async () => {
  await withServer({ seed: analyticsBaseSeed() }, async ({ request, fake }) => {
    const login = await request("/api/analytics/events", {
      method: "POST",
      token: "user-token",
      body: {
        eventType: "login",
        visitorId: "visitor-1111",
        path: "/login",
        user: { id: "user-1", name: "  Asha Rao  ", email: "  Asha@Example.test  " },
      },
    });
    assert.equal(login.status, 201);

    const firstEvent = fake.document("visitorEvents", login.body.data.id);
    assert.equal(firstEvent.userId, "user-1");
    const profile = fake.document("visitorUsers", "user-1");
    assert.deepEqual(Object.keys(profile).sort(), [
      "createdAt",
      "email",
      "firstSeenAt",
      "id",
      "lastSeenAt",
      "name",
      "updatedAt",
    ]);
    assert.equal(profile.name, "Asha Rao");
    assert.equal(profile.email, "Asha@Example.test");
    assert.equal(profile.firstSeenAt, login.body.data.occurredAt);
    assert.equal(profile.lastSeenAt, login.body.data.occurredAt);

    // A later event with blank name/email keeps the stored profile values.
    const signup = await request("/api/analytics/events", {
      method: "POST",
      token: "user-token",
      body: {
        eventType: "signup",
        visitorId: "visitor-1111",
        path: "/signup",
        user: { id: "user-1", name: "   ", email: "" },
      },
    });
    assert.equal(signup.status, 201);
    const refreshed = fake.document("visitorUsers", "user-1");
    assert.equal(refreshed.name, "Asha Rao");
    assert.equal(refreshed.email, "Asha@Example.test");
    assert.equal(refreshed.firstSeenAt, profile.firstSeenAt);
    assert.ok(refreshed.lastSeenAt >= profile.lastSeenAt);

    // A non-blank name updates the profile while the email is preserved.
    const renamed = await request("/api/analytics/events", {
      method: "POST",
      token: "user-token",
      body: {
        eventType: "page_view",
        visitorId: "visitor-1111",
        path: "/account",
        user: { id: "user-1", name: "Asha R." },
      },
    });
    assert.equal(renamed.status, 201);
    const renamedProfile = fake.document("visitorUsers", "user-1");
    assert.equal(renamedProfile.name, "Asha R.");
    assert.equal(renamedProfile.email, "Asha@Example.test");
    assert.equal(renamedProfile.firstSeenAt, profile.firstSeenAt);

    // A second user gets a separate profile document.
    const second = await request("/api/analytics/events", {
      method: "POST",
      token: "user2-token",
      body: {
        eventType: "login",
        visitorId: "visitor-2222",
        path: "/login",
        user: { id: "user-2", name: "Rahul Mehta", email: "rahul@example.test" },
      },
    });
    assert.equal(second.status, 201);
    assert.deepEqual(fake.ids("visitorUsers"), ["user-1", "user-2"]);
    assert.equal(fake.ids("visitorEvents").length, 4);

    const serialized = JSON.stringify(fake.documents("visitorUsers"));
    assert.equal(serialized.includes("token"), false);
    assert.equal(serialized.includes("password"), false);
  });
});

test("signed-in events take their identity from the verified ID token, never the body", async () => {
  await withServer({ seed: analyticsBaseSeed() }, async ({ request, fake }) => {
    // A page view that tries to claim another account is still attributed to the token's uid.
    const requestedOther = await request("/api/analytics/events", {
      method: "POST",
      token: "user2-token",
      body: {
        eventType: "page_view",
        visitorId: "visitor-spoof-0001",
        path: "/",
        user: { id: "user-1", name: "Rahul Mehta", email: "spoof@example.test" },
      },
    });
    assert.equal(requestedOther.status, 201);
    assert.equal(fake.document("visitorEvents", requestedOther.body.data.id).userId, "user-2");
    // The token email wins over the body email.
    const profile = fake.document("visitorUsers", "user-2");
    assert.equal(profile.id, "user-2");
    assert.equal(profile.email, "rahul@example.test");
    assert.equal(profile.name, "Rahul Mehta");
    assert.equal(fake.document("visitorUsers", "user-1"), undefined);

    // Without a token the same body is stored anonymously: no user id, no profile.
    const anonymous = await request("/api/analytics/events", {
      method: "POST",
      body: {
        eventType: "page_view",
        visitorId: "visitor-anon-0001",
        path: "/",
        user: { id: "user-1", name: "Asha Rao", email: "asha@example.test" },
      },
    });
    assert.equal(anonymous.status, 201);
    assert.equal(fake.document("visitorEvents", anonymous.body.data.id).userId, "");
    assert.equal(fake.document("visitorUsers", "user-1"), undefined);
  });
});

test("account events require a valid ID token while visitor events stay anonymous", async () => {
  await withServer({ seed: analyticsBaseSeed() }, async ({ request, fake }) => {
    for (const eventType of ["login", "signup", "sign_in", "sign_out"]) {
      const body = {
        eventType,
        visitorId: "visitor-4444",
        path: "/",
        ...(eventType === "sign_out" ? {} : { user: { id: "user-1", name: "Asha Rao" } }),
      };

      const anonymous = await request("/api/analytics/events", { method: "POST", body });
      assert.equal(anonymous.status, 401, `${eventType} without a token`);
      assert.equal(anonymous.body.success, false, eventType);
      assert.equal(anonymous.body.error.code, "UNAUTHENTICATED", eventType);

      // An expired token is refused rather than silently downgraded to anonymous.
      const expired = await request("/api/analytics/events", {
        method: "POST",
        token: "expired-token",
        body,
      });
      assert.equal(expired.status, 401, `${eventType} with an expired token`);
      assert.equal(expired.body.error.code, "UNAUTHENTICATED", eventType);
    }
    assert.equal(fake.counts.writes, 0);

    // The same expired token never costs a visitor event: it is stored anonymously.
    const pageView = await request("/api/analytics/events", {
      method: "POST",
      token: "expired-token",
      body: {
        eventType: "page_view",
        visitorId: "visitor-4444",
        path: "/packages/kashmir-paradise-escape",
      },
    });
    assert.equal(pageView.status, 201);
    assert.equal(fake.document("visitorEvents", pageView.body.data.id).userId, "");
    assert.equal(fake.counts.writes, 1);

    // A malformed Authorization header is treated as no header at all.
    const malformed = await request("/api/analytics/events", {
      method: "POST",
      headers: { Authorization: "Basic dXNlcjpwYXNz" },
      body: { eventType: "page_view", visitorId: "visitor-4444", path: "/" },
    });
    assert.equal(malformed.status, 201);
    assert.equal(fake.document("visitorEvents", malformed.body.data.id).userId, "");
  });
});

test("website events join anonymous visits to a verified account", async () => {
  await withServer({ seed: analyticsBaseSeed() }, async ({ request, fake }) => {
    const events = (path, options = {}) =>
      request("/api/analytics/events", {
        method: "POST",
        ...options,
        body: {
          eventType: "page_view",
          visitorId: "visitor-join-0001",
          path,
          ...(options.body ?? {}),
        },
      });

    // Browsing anonymously first.
    assert.equal((await events("/")).status, 201);
    const destinationView = await events("/destinations", {
      body: { eventType: "destination_viewed", destinationSlug: "kashmir" },
    });
    assert.equal(destinationView.status, 201);
    // Signing in: the traveller's profile is created from the token plus the body details.
    const signIn = await events("/", {
      token: "user-token",
      body: {
        eventType: "sign_in",
        user: { id: "user-1", name: "Asha Rao", email: "asha@example.test" },
      },
    });
    assert.equal(signIn.status, 201);
    // Signed-in page views are attributed to the account.
    assert.equal(
      (await events("/packages/kashmir-paradise-escape", { token: "user-token" })).status,
      201,
    );
    // Signed-in activity: catalogue views and form actions are attributed to the account.
    const packageView = await events("/packages/kashmir-paradise-escape", {
      token: "user-token",
      body: {
        eventType: "package_viewed",
        packageSlug: "kashmir-paradise-escape",
        destinationSlug: "kashmir",
      },
    });
    assert.equal(packageView.status, 201);
    for (const eventType of ["enquiry_submitted", "review_submitted"]) {
      const response = await events("/contact", {
        token: "user-token",
        body: { eventType, destinationSlug: "kashmir" },
      });
      assert.equal(response.status, 201, eventType);
    }
    assert.equal(
      (await events("/", { token: "user-token", body: { eventType: "sign_out" } })).status,
      201,
    );

    const stored = Object.values(fake.documents("visitorEvents"));
    assert.deepEqual(
      stored.map((event) => event.userId).sort(),
      ["", "", "user-1", "user-1", "user-1", "user-1", "user-1", "user-1"],
    );
    const profile = fake.document("visitorUsers", "user-1");
    assert.equal(profile.name, "Asha Rao");
    assert.equal(profile.email, "asha@example.test");

    // The CRM sees one anonymous visitor who became one signed-in user.
    const summary = await request("/api/crm/analytics/summary", { token: ADMIN_TOKEN });
    assert.equal(summary.status, 200);
    assert.equal(summary.body.data.trackingStarted, true);
    assert.equal(summary.body.data.totals.uniqueVisitors, 1);
    assert.equal(summary.body.data.totals.loggedInUsers, 1);
    assert.equal(summary.body.data.totals.pageViews, 2);

    const users = await request("/api/crm/analytics/users", { token: ADMIN_TOKEN });
    assert.equal(users.status, 200);
    assert.equal(users.body.data.total, 1);
    assert.equal(users.body.data.users[0].id, "user-1");
    assert.equal(users.body.data.users[0].name, "Asha Rao");
    assert.equal(users.body.data.users[0].email, "asha@example.test");
    assert.equal(users.body.data.users[0].pageViews, 1);

    // Package and destination views surface in the popular content report.
    const popular = await request("/api/crm/analytics/popular", { token: ADMIN_TOKEN });
    assert.equal(popular.status, 200);
    assert.deepEqual(popular.body.data.destinations, [
      { slug: "kashmir", name: "Kashmir", views: 2 },
    ]);
    assert.deepEqual(popular.body.data.packages, [
      { slug: "kashmir-paradise-escape", title: "Kashmir Paradise Escape", views: 1 },
    ]);
  });
});

// ---------------------------------------------------------------------------
// CRM analytics reporting
// ---------------------------------------------------------------------------

const CRM_ANALYTICS_PATHS = [
  "/api/crm/analytics/summary",
  "/api/crm/analytics/daily",
  "/api/crm/analytics/users",
  "/api/crm/analytics/popular",
];

test("CRM analytics endpoints require an authenticated administrator", async () => {
  await withServer({}, async ({ request }) => {
    for (const path of CRM_ANALYTICS_PATHS) {
      const anonymous = await request(path);
      assert.equal(anonymous.status, 401, path);
      assert.equal(anonymous.body.success, false);
      assert.equal(anonymous.body.error.code, "UNAUTHENTICATED", path);

      const nonAdmin = await request(path, { token: "user-token" });
      assert.equal(nonAdmin.status, 403, path);
      assert.equal(nonAdmin.body.success, false);
      assert.equal(nonAdmin.body.error.code, "FORBIDDEN", path);
      assert.equal(nonAdmin.body.error.message, "Administrator access is required.", path);
    }
  });
});

test("CRM analytics queries validate dates and limits", async () => {
  await withServer({}, async ({ request }) => {
    const invalidQueries = [
      { label: "from without to", path: "/summary?from=2026-06-01", issue: "to" },
      { label: "to without from", path: "/summary?to=2026-06-02", issue: "from" },
      { label: "malformed from", path: "/summary?from=2026-6-1&to=2026-06-02", issue: "from" },
      { label: "impossible from", path: "/summary?from=2026-02-31&to=2026-03-01", issue: "from" },
      { label: "malformed to", path: "/summary?from=2026-06-01&to=02-06-2026", issue: "to" },
      { label: "blank dates", path: "/summary?from=&to=", issue: "from" },
      {
        label: "reversed range",
        path: "/summary?from=2026-06-02&to=2026-06-01",
        issue: "to",
        message: "To must be on or after from.",
      },
      {
        label: "range too long",
        path: "/summary?from=2025-01-01&to=2026-01-02",
        issue: "to",
        message: "Date range cannot exceed 366 days.",
      },
      { label: "unknown query field", path: "/daily?foo=1", issue: "foo" },
      { label: "limit zero", path: "/users?limit=0", issue: "limit" },
      { label: "limit text", path: "/users?limit=abc", issue: "limit" },
      { label: "limit above cap", path: "/popular?limit=51", issue: "limit" },
      { label: "reversed range on users", path: "/users?from=2026-06-02&to=2026-06-01", issue: "to" },
    ];

    for (const { label, path, issue, message } of invalidQueries) {
      const response = await request(`/api/crm/analytics${path}`, { token: ADMIN_TOKEN });
      assert.equal(response.status, 400, label);
      assert.equal(response.body.success, false, label);
      assert.equal(response.body.error.code, "VALIDATION_ERROR", label);
      const match = response.body.error.details.find((detail) => detail.path === issue);
      assert.ok(
        match,
        `${label}: expected an issue at ${issue}, got ${JSON.stringify(response.body.error.details)}`,
      );
      if (message) assert.equal(match.message, message, label);
    }
  });
});

const SEED_RANGE = "from=2026-06-01&to=2026-06-02";

test("CRM analytics aggregate seeded visitor events over a date range", async () => {
  await withServer({}, async ({ request }) => {
    const summary = await request(`/api/crm/analytics/summary?${SEED_RANGE}`, {
      token: ADMIN_TOKEN,
    });
    assert.equal(summary.status, 200);
    assert.equal(summary.body.success, true);
    assert.deepEqual(summary.body.data, {
      range: { from: "2026-06-01", to: "2026-06-02" },
      trackingStarted: true,
      totals: {
        visits: 5,
        uniqueVisitors: 4,
        pageViews: 5,
        loggedInUsers: 2,
        newVisitors: 1,
        returningVisitors: 3,
      },
    });

    const daily = await request(`/api/crm/analytics/daily?${SEED_RANGE}`, {
      token: ADMIN_TOKEN,
    });
    assert.equal(daily.status, 200);
    assert.deepEqual(daily.body.data, {
      range: { from: "2026-06-01", to: "2026-06-02" },
      days: [
        { date: "2026-06-01", visitors: 1, pageViews: 2 },
        { date: "2026-06-02", visitors: 4, pageViews: 3 },
      ],
    });

    const users = await request(`/api/crm/analytics/users?${SEED_RANGE}`, {
      token: ADMIN_TOKEN,
    });
    assert.equal(users.status, 200);
    assert.deepEqual(users.body.data, {
      range: { from: "2026-06-01", to: "2026-06-02" },
      total: 2,
      users: [
        {
          id: "user-2",
          name: "Rahul Mehta",
          email: "rahul@example.test",
          status: "Returning",
          pageViews: 1,
          firstSeenAt: "2026-05-01T09:00:00.000Z",
          lastSeenAt: "2026-06-02T15:00:00.000Z",
        },
        {
          id: "user-1",
          name: "Asha Rao",
          email: "asha@example.test",
          status: "New",
          pageViews: 0,
          firstSeenAt: "2026-06-02T12:00:00.000Z",
          lastSeenAt: "2026-06-02T12:00:00.000Z",
        },
      ],
    });

    const limitedUsers = await request(`/api/crm/analytics/users?${SEED_RANGE}&limit=1`, {
      token: ADMIN_TOKEN,
    });
    assert.equal(limitedUsers.status, 200);
    assert.equal(limitedUsers.body.data.total, 2);
    assert.deepEqual(
      limitedUsers.body.data.users.map((user) => user.id),
      ["user-2"],
    );

    const popular = await request(`/api/crm/analytics/popular?${SEED_RANGE}`, {
      token: ADMIN_TOKEN,
    });
    assert.equal(popular.status, 200);
    assert.deepEqual(popular.body.data, {
      range: { from: "2026-06-01", to: "2026-06-02" },
      destinations: [
        { slug: "kashmir", name: "Kashmir", views: 2 },
        { slug: "maldives", name: "Maldives", views: 1 },
      ],
      packages: [
        { slug: "kashmir-paradise-escape", title: "Kashmir Paradise Escape", views: 1 },
        { slug: "unknown-package", title: "unknown-package", views: 1 },
      ],
    });

    const limitedPopular = await request(`/api/crm/analytics/popular?${SEED_RANGE}&limit=1`, {
      token: ADMIN_TOKEN,
    });
    assert.equal(limitedPopular.status, 200);
    assert.deepEqual(limitedPopular.body.data.destinations, [
      { slug: "kashmir", name: "Kashmir", views: 2 },
    ]);
    assert.deepEqual(limitedPopular.body.data.packages, [
      { slug: "kashmir-paradise-escape", title: "Kashmir Paradise Escape", views: 1 },
    ]);

    // A quiet day inside tracked history reports real zeros, not demo data.
    const quiet = await request("/api/crm/analytics/users?from=2026-06-03&to=2026-06-03", {
      token: ADMIN_TOKEN,
    });
    assert.equal(quiet.status, 200);
    assert.deepEqual(quiet.body.data, {
      range: { from: "2026-06-03", to: "2026-06-03" },
      total: 0,
      users: [],
    });
  });
});

test("CRM analytics report an empty state before any visitor event exists", async () => {
  await withServer({ seed: analyticsBaseSeed() }, async ({ request }) => {
    const summary = await request(`/api/crm/analytics/summary?${SEED_RANGE}`, {
      token: ADMIN_TOKEN,
    });
    assert.equal(summary.status, 200);
    assert.deepEqual(summary.body.data, {
      range: { from: "2026-06-01", to: "2026-06-02" },
      trackingStarted: false,
      totals: {
        visits: 0,
        uniqueVisitors: 0,
        pageViews: 0,
        loggedInUsers: 0,
        newVisitors: 0,
        returningVisitors: 0,
      },
    });

    const daily = await request(`/api/crm/analytics/daily?${SEED_RANGE}`, {
      token: ADMIN_TOKEN,
    });
    assert.equal(daily.status, 200);
    assert.deepEqual(daily.body.data.days, [
      { date: "2026-06-01", visitors: 0, pageViews: 0 },
      { date: "2026-06-02", visitors: 0, pageViews: 0 },
    ]);

    const users = await request(`/api/crm/analytics/users?${SEED_RANGE}`, {
      token: ADMIN_TOKEN,
    });
    assert.equal(users.status, 200);
    assert.deepEqual(users.body.data, {
      range: { from: "2026-06-01", to: "2026-06-02" },
      total: 0,
      users: [],
    });

    const popular = await request(`/api/crm/analytics/popular?${SEED_RANGE}`, {
      token: ADMIN_TOKEN,
    });
    assert.equal(popular.status, 200);
    assert.deepEqual(popular.body.data, {
      range: { from: "2026-06-01", to: "2026-06-02" },
      destinations: [],
      packages: [],
    });
  });
});

test("CRM analytics default to the last seven UTC days", async () => {
  await withServer({}, async ({ request }) => {
    const response = await request("/api/crm/analytics/daily", { token: ADMIN_TOKEN });
    assert.equal(response.status, 200);
    const { range, days } = response.body.data;
    const today = new Date().toISOString().slice(0, 10);
    assert.equal(range.to, today);
    assert.equal(days.length, 7);
    assert.equal(days[0].date, range.from);
    assert.equal(days[6].date, today);
    assert.equal(range.from, days[0].date);
    assert.ok(range.from < range.to);
  });
});
