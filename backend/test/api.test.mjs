import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import { createApp } from "../src/app.ts";

// ---------------------------------------------------------------------------
// In-memory Firestore fake (only the API surface the services use)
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
  const createFailures = new Set();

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
        if (createFailures.has(`${name}/${id}`)) {
          createFailures.delete(`${name}/${id}`);
          throw new Error("simulated metadata failure");
        }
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
            const docs = [...collectionMap(name).keys()].map((id) => {
              const ref = makeRef(name, id);
              return {
                id,
                exists: true,
                data: () => clone(collectionMap(name).get(id)),
                ref,
              };
            });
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
    ids(name) {
      return [...collectionMap(name).keys()].sort();
    },
    /** Makes the next `create` call for one document throw (metadata failure test). */
    failNextCreate(name, id) {
      createFailures.add(`${name}/${id}`);
    },
  };
}

// ---------------------------------------------------------------------------
// In-memory Cloudflare R2 fake for the media upload flow
// ---------------------------------------------------------------------------

function createFakeMediaStorage() {
  const objects = new Map();
  const calls = { puts: 0, removes: 0, exists: 0 };

  return {
    objects,
    calls,
    async put({ objectKey, body, contentType }) {
      calls.puts += 1;
      objects.set(objectKey, { bytes: new Uint8Array(body), contentType });
    },
    async exists(objectKey) {
      calls.exists += 1;
      return objects.has(objectKey);
    },
    async remove(objectKey) {
      calls.removes += 1;
      objects.delete(objectKey);
    },
  };
}

const PNG_BYTES = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);
const PDF_BYTES = new TextEncoder().encode(
  "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n",
);

// ---------------------------------------------------------------------------
// Catalog fixtures: a published document, a legacy document (no `published`
// field, as written by the Phase 2 migration) and an unpublished draft.
// ---------------------------------------------------------------------------

function createBaseSeed() {
  return {
    destinations: {
      kashmir: {
        slug: "kashmir",
        name: "Kashmir",
        region: "domestic",
        country: "India",
        image: "kashmir",
        mood: "Paradise on earth",
        blurb: "Shikaras gliding across Dal Lake.",
        bestTime: "Mar – Oct",
        published: true,
      },
      maldives: {
        slug: "maldives",
        name: "Maldives",
        region: "international",
        country: "Maldives",
        image: "maldives",
        mood: "Barefoot luxury",
        blurb: "Overwater villas and impossible blues.",
        bestTime: "Nov – Apr",
      },
      dubai: {
        slug: "dubai",
        name: "Dubai",
        region: "international",
        country: "UAE",
        image: "dubai",
        mood: "Desert & skyline",
        blurb: "Golden dunes and a skyline above the clouds.",
        bestTime: "Nov – Mar",
        published: false,
      },
    },
    packages: {
      "kashmir-paradise-escape": {
        slug: "kashmir-paradise-escape",
        title: "Kashmir Paradise Escape",
        destination: "kashmir",
        image: "kashmir",
        gallery: ["kashmir"],
        nights: 5,
        days: 6,
        price: 32900,
        priceNote: "indicative, per person",
        category: "Honeymoon",
        popularity: 95,
        summary: "Houseboat nights on Dal Lake.",
        highlights: ["Dal Lake houseboat"],
        itinerary: [{ title: "Srinagar arrival", text: "Check in to a houseboat." }],
        inclusions: ["Hotels & houseboat"],
        exclusions: ["Airfare"],
        info: ["Sample package"],
        departures: ["mumbai", "delhi"],
      },
      "dubai-draft-package": {
        slug: "dubai-draft-package",
        title: "Dubai Draft Package",
        destination: "kashmir",
        image: "kashmir",
        gallery: ["hero"],
        nights: 4,
        days: 5,
        price: 99000,
        priceNote: "indicative, per person",
        category: "Group",
        popularity: 50,
        summary: "Not published yet.",
        highlights: ["Burj Khalifa"],
        itinerary: [{ title: "Arrival", text: "Arrive in Dubai." }],
        inclusions: ["Hotels"],
        exclusions: ["Airfare"],
        info: ["Draft"],
        published: false,
      },
    },
    departureCities: {
      mumbai: {
        slug: "mumbai",
        name: "Mumbai",
        code: "BOM",
        landmark: "Gateway of India",
        hue: 40,
        image: "mumbai",
      },
      delhi: {
        slug: "delhi",
        name: "Delhi NCR",
        code: "DEL",
        landmark: "India Gate",
        hue: 22,
        image: "delhi",
        published: true,
      },
      kochi: {
        slug: "kochi",
        name: "Kochi",
        code: "COK",
        landmark: "Fort Kochi",
        hue: 172,
        image: "kochi",
        published: false,
      },
    },
    media: {
      kashmir: { key: "kashmir", sourcePath: "src/assets/img/kashmir.jpg", objectKey: "media/site/kashmir/kashmir.jpg", url: null },
      maldives: { key: "maldives", sourcePath: "src/assets/img/maldives.jpg", objectKey: "media/site/maldives/maldives.jpg", url: null },
      dubai: { key: "dubai", sourcePath: "src/assets/img/dubai.jpg", objectKey: "media/site/dubai/dubai.jpg", url: null, published: false },
      mumbai: { key: "mumbai", sourcePath: "src/assets/img/mumbai.webp", objectKey: "media/site/mumbai/mumbai.webp", url: null },
      delhi: { key: "delhi", sourcePath: "src/assets/img/delhi.webp", objectKey: "media/site/delhi/delhi.webp", url: null },
      kochi: { key: "kochi", sourcePath: "src/assets/img/kochi.webp", objectKey: "media/site/kochi/kochi.webp", url: null },
      hero: { key: "hero", sourcePath: "src/assets/img/hero.jpg", objectKey: "media/site/hero/hero.jpg", url: null },
    },
    admins: {
      "admin-1": { role: "admin", email: "admin@example.com" },
    },
  };
}

// ---------------------------------------------------------------------------
// Firebase ID token verifier fake + HTTP harness
// ---------------------------------------------------------------------------

async function verifyToken(token) {
  if (token === "admin-token") return { uid: "admin-1", email: "admin@example.com" };
  if (token === "visitor-token") return { uid: "visitor-1", email: "visitor@example.com" };
  if (token === "user-token") return { uid: "user-1", email: null };
  if (token === "expired-token") {
    throw Object.assign(new Error("Token expired"), { code: "auth/id-token-expired" });
  }
  throw Object.assign(new Error("Invalid token"), { code: "auth/argument-error" });
}

const ADMIN_TOKEN = "admin-token";
/** Verified Firebase token of an ordinary signed-in Website traveller. */
const VISITOR_TOKEN = "visitor-token";
const PUBLIC_BASE_URL = "https://media.dreamplanet.example/";

async function withServer(options, run) {
  const {
    seed = createBaseSeed(),
    r2PublicBaseUrl = PUBLIC_BASE_URL,
    verifyToken: verifier = verifyToken,
    mediaStorage = null,
  } = options;
  const fake = createFakeFirestore(seed);
  const app = createApp({
    db: fake.db,
    verifyToken: verifier,
    r2PublicBaseUrl,
    mediaStorage,
  });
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
        : typeof requestOptions.body === "string" ||
            requestOptions.body instanceof Uint8Array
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
// Public endpoints: published content only
// ---------------------------------------------------------------------------

test("public destinations return published content only and validate params", async () => {
  await withServer({}, async ({ request, fake }) => {
    const list = await request("/api/destinations");
    assert.equal(list.status, 200);
    assert.equal(list.body.success, true);
    assert.deepEqual(list.body.data.map((item) => item.slug), ["kashmir", "maldives"]);
    assert.equal(
      list.body.data.some((item) => item.slug === "dubai"),
      false,
    );

    // A legacy document without a `published` field is treated as published.
    const legacy = await request("/api/destinations/maldives");
    assert.equal(legacy.status, 200);
    assert.equal(legacy.body.data.published, true);

    // Drafts are hidden from public reads.
    const draft = await request("/api/destinations/dubai");
    assert.equal(draft.status, 404);
    assert.equal(draft.body.error.code, "NOT_FOUND");

    const domestic = await request("/api/destinations?region=domestic");
    assert.equal(domestic.status, 200);
    assert.deepEqual(domestic.body.data.map((item) => item.slug), ["kashmir"]);

    const badRegion = await request("/api/destinations?region=mars");
    assert.equal(badRegion.status, 400);
    assert.equal(badRegion.body.error.code, "VALIDATION_ERROR");

    const badSlug = await request("/api/destinations/Kashmir");
    assert.equal(badSlug.status, 400);
    assert.equal(badSlug.body.error.code, "VALIDATION_ERROR");

    const missing = await request("/api/destinations/unknown-place");
    assert.equal(missing.status, 404);
    assert.equal(missing.body.error.code, "NOT_FOUND");

    // Public reads never write.
    assert.equal(fake.counts.writes, 0);
  });
});

test("public packages return published content only and support filters", async () => {
  await withServer({}, async ({ request }) => {
    const list = await request("/api/packages");
    assert.equal(list.status, 200);
    assert.deepEqual(list.body.data.map((item) => item.slug), ["kashmir-paradise-escape"]);

    const draft = await request("/api/packages/dubai-draft-package");
    assert.equal(draft.status, 404);
    assert.equal(draft.body.error.code, "NOT_FOUND");

    const byDestination = await request("/api/packages?destination=kashmir");
    assert.equal(byDestination.status, 200);
    assert.deepEqual(
      byDestination.body.data.map((item) => item.slug),
      ["kashmir-paradise-escape"],
    );

    const byOtherDestination = await request("/api/packages?destination=maldives");
    assert.deepEqual(byOtherDestination.body.data, []);

    const byCategory = await request("/api/packages?category=Honeymoon");
    assert.deepEqual(byCategory.body.data.map((item) => item.slug), ["kashmir-paradise-escape"]);

    const badCategory = await request("/api/packages?category=Party");
    assert.equal(badCategory.status, 400);
    assert.equal(badCategory.body.error.code, "VALIDATION_ERROR");

    const badSlug = await request("/api/packages/Bad_Slug");
    assert.equal(badSlug.status, 400);
  });
});

test("public departure cities return published content only", async () => {
  await withServer({}, async ({ request }) => {
    const list = await request("/api/departure-cities");
    assert.equal(list.status, 200);
    // mumbai is legacy (no published field) so it is public; kochi is a draft.
    assert.deepEqual(list.body.data.map((item) => item.slug), ["delhi", "mumbai"]);

    assert.equal((await request("/api/departure-cities/mumbai")).status, 200);
    assert.equal((await request("/api/departure-cities/kochi")).status, 404);
    assert.equal((await request("/api/departure-cities/not-a-city")).status, 404);
    assert.equal((await request("/api/departure-cities/Bad City")).status, 400);
  });
});

test("public media resolves R2 URLs and hides unpublished records", async () => {
  await withServer({}, async ({ request }) => {
    const list = await request("/api/media");
    assert.equal(list.status, 200);
    assert.deepEqual(
      list.body.data.map((item) => item.key),
      ["delhi", "hero", "kashmir", "kochi", "maldives", "mumbai"],
    );

    const kashmir = await request("/api/media/kashmir");
    assert.equal(kashmir.status, 200);
    assert.equal(
      kashmir.body.data.url,
      "https://media.dreamplanet.example/media/site/kashmir/kashmir.jpg",
    );

    assert.equal((await request("/api/media/dubai")).status, 404);
    assert.equal((await request("/api/media/BadKey")).status, 400);
  });
});

test("media falls back to the stored URL when no R2 public base URL is configured", async () => {
  const seed = {
    media: {
      logo: {
        key: "logo",
        objectKey: "media/site/logo/dream-planet-logo.webp",
        url: "https://stored.example/logo.webp",
      },
      hero: {
        key: "hero",
        sourcePath: "src/assets/img/hero.jpg",
        objectKey: "media/site/hero/hero.jpg",
        url: null,
      },
    },
  };
  await withServer({ seed, r2PublicBaseUrl: null }, async ({ request }) => {
    const logo = await request("/api/media/logo");
    assert.equal(logo.status, 200);
    assert.equal(logo.body.data.url, "https://stored.example/logo.webp");

    const hero = await request("/api/media/hero");
    assert.equal(hero.status, 200);
    assert.equal(hero.body.data.url, null);
  });
});

// ---------------------------------------------------------------------------
// Authentication and admin authorization
// ---------------------------------------------------------------------------

test("CRM endpoints require a valid Firebase token and admin access", async () => {
  await withServer({}, async ({ request, fake }) => {
    const noHeader = await request("/api/crm/destinations");
    assert.equal(noHeader.status, 401);
    assert.equal(noHeader.body.success, false);
    assert.equal(noHeader.body.error.code, "UNAUTHENTICATED");

    const malformedScheme = await request("/api/crm/destinations", {
      headers: { Authorization: "Basic abc123" },
    });
    assert.equal(malformedScheme.status, 401);
    assert.equal(malformedScheme.body.error.code, "UNAUTHENTICATED");

    const invalidToken = await request("/api/crm/destinations", { token: "garbage" });
    assert.equal(invalidToken.status, 401);
    assert.equal(invalidToken.body.error.message, "Invalid authentication token.");

    const expiredToken = await request("/api/crm/destinations", { token: "expired-token" });
    assert.equal(expiredToken.status, 401);
    assert.equal(expiredToken.body.error.message, "Authentication token has expired.");

    // A valid token without an admins/{uid} document is forbidden.
    const nonAdmin = await request("/api/crm/destinations", { token: "user-token" });
    assert.equal(nonAdmin.status, 403);
    assert.equal(nonAdmin.body.error.code, "FORBIDDEN");

    // Non-admin writes are rejected before touching Firestore.
    const writesBefore = fake.counts.writes;
    const nonAdminWrite = await request("/api/crm/destinations", {
      method: "POST",
      token: "user-token",
      body: { slug: "bali" },
    });
    assert.equal(nonAdminWrite.status, 403);
    assert.equal(fake.counts.writes, writesBefore);

    // Every CRM module is protected.
    for (const path of [
      "/api/crm/packages",
      "/api/crm/departure-cities",
      "/api/crm/media",
      "/api/crm/enquiries",
      "/api/crm/form-settings",
      "/api/crm/reviews",
      "/api/crm/me",
    ]) {
      const response = await request(path);
      assert.equal(response.status, 401, path);
      assert.equal(response.body.error.code, "UNAUTHENTICATED", path);
    }

    // Admins see drafts as well as published content.
    const adminList = await request("/api/crm/destinations", { token: "admin-token" });
    assert.equal(adminList.status, 200);
    assert.deepEqual(
      adminList.body.data.map((item) => item.slug),
      ["dubai", "kashmir", "maldives"],
    );

    const me = await request("/api/crm/me", { token: "admin-token" });
    assert.equal(me.status, 200);
    assert.deepEqual(me.body.data, { uid: "admin-1", email: "admin@example.com" });
  });
});

test("revoking the admins/{uid} document immediately removes CRM access", async () => {
  const seed = createBaseSeed();
  delete seed.admins["admin-1"];
  await withServer({ seed }, async ({ request }) => {
    const response = await request("/api/crm/destinations", { token: ADMIN_TOKEN });
    assert.equal(response.status, 403);
    assert.equal(response.body.error.code, "FORBIDDEN");
  });
});

// ---------------------------------------------------------------------------
// Standard response envelope and centralized error handling
// ---------------------------------------------------------------------------

test("standard response envelope and error handling", async () => {
  await withServer({}, async ({ request, fake }) => {
    const health = await request("/api/health");
    assert.equal(health.status, 200);
    assert.deepEqual(health.body, { success: true, message: "API is healthy" });

    const unknown = await request("/api/does-not-exist");
    assert.equal(unknown.status, 404);
    assert.deepEqual(unknown.body, {
      success: false,
      error: { code: "NOT_FOUND", message: "Route not found" },
    });

    const malformed = await request("/api/crm/destinations", {
      method: "POST",
      token: ADMIN_TOKEN,
      body: "{not-json",
    });
    assert.equal(malformed.status, 400);
    assert.equal(malformed.body.success, false);
    assert.equal(malformed.body.error.code, "BAD_REQUEST");
    assert.equal(malformed.body.error.message, "Request body must be valid JSON.");

    // Corrupted stored data produces a generic 500 without leaking details.
    await fake.db.collection("destinations").doc("broken").set({ slug: "broken", name: 42 });
    const corrupted = await request("/api/destinations/broken");
    assert.equal(corrupted.status, 500);
    assert.equal(corrupted.body.success, false);
    assert.equal(corrupted.body.error.code, "INTERNAL_ERROR");
    assert.equal(corrupted.body.error.message, "Internal server error.");
  });
});

// ---------------------------------------------------------------------------
// CRM CRUD: destinations
// ---------------------------------------------------------------------------

test("CRM destination CRUD validates input, enforces uniqueness and publishes explicitly", async () => {
  await withServer({}, async ({ request, fake }) => {
    const payload = {
      slug: "bali",
      name: "Bali",
      region: "international",
      country: "Indonesia",
      image: "hero",
      mood: "Island of the gods",
      blurb: "Emerald rice terraces and cliffside sunsets.",
      bestTime: "Apr – Oct",
    };

    const created = await request("/api/crm/destinations", {
      method: "POST",
      token: ADMIN_TOKEN,
      body: payload,
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.success, true);
    assert.equal(created.body.data.slug, "bali");
    assert.equal(created.body.data.published, false);
    assert.equal(typeof created.body.data.createdAt, "string");
    assert.equal(typeof created.body.data.updatedAt, "string");
    assert.equal(fake.document("destinations", "bali").published, false);

    // A new document starts as a draft and is hidden from the public API.
    assert.equal((await request("/api/destinations/bali")).status, 404);
    const publicList = await request("/api/destinations");
    assert.equal(publicList.body.data.some((item) => item.slug === "bali"), false);
    const crmList = await request("/api/crm/destinations", { token: ADMIN_TOKEN });
    assert.equal(crmList.body.data.some((item) => item.slug === "bali"), true);

    const duplicate = await request("/api/crm/destinations", {
      method: "POST",
      token: ADMIN_TOKEN,
      body: payload,
    });
    assert.equal(duplicate.status, 409);
    assert.equal(duplicate.body.error.code, "CONFLICT");

    const invalid = await request("/api/crm/destinations", {
      method: "POST",
      token: ADMIN_TOKEN,
      body: { ...payload, slug: "Bali Island", region: "mars", unexpected: true },
    });
    assert.equal(invalid.status, 400);
    assert.equal(invalid.body.error.code, "VALIDATION_ERROR");
    const issuePaths = invalid.body.error.details.map((issue) => issue.path);
    assert.ok(issuePaths.includes("slug"));
    assert.ok(issuePaths.includes("region"));
    assert.ok(issuePaths.includes("unexpected"));

    const missingMedia = await request("/api/crm/destinations", {
      method: "POST",
      token: ADMIN_TOKEN,
      body: { ...payload, slug: "bali-two", image: "does-not-exist" },
    });
    assert.equal(missingMedia.status, 400);
    assert.equal(missingMedia.body.error.details[0].path, "image");

    const publish = await request("/api/crm/destinations/bali", {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { published: true },
    });
    assert.equal(publish.status, 200);
    assert.equal(publish.body.data.published, true);
    assert.equal(publish.body.data.name, "Bali");
    assert.equal((await request("/api/destinations/bali")).status, 200);

    // Slugs are immutable identifiers and empty patches are rejected.
    const slugChange = await request("/api/crm/destinations/bali", {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { slug: "bali-2" },
    });
    assert.equal(slugChange.status, 400);
    assert.equal(slugChange.body.error.code, "VALIDATION_ERROR");

    const emptyPatch = await request("/api/crm/destinations/bali", {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: {},
    });
    assert.equal(emptyPatch.status, 400);

    assert.equal(
      (
        await request("/api/crm/destinations/not-real", {
          method: "PATCH",
          token: ADMIN_TOKEN,
          body: { name: "Nowhere" },
        })
      ).status,
      404,
    );

    // Destinations still referenced by a package cannot be deleted.
    const blocked = await request("/api/crm/destinations/kashmir", {
      method: "DELETE",
      token: ADMIN_TOKEN,
    });
    assert.equal(blocked.status, 409);
    assert.equal(blocked.body.error.code, "CONFLICT");
    assert.ok(fake.document("destinations", "kashmir"));

    const deleted = await request("/api/crm/destinations/bali", {
      method: "DELETE",
      token: ADMIN_TOKEN,
    });
    assert.equal(deleted.status, 200);
    assert.equal(deleted.body.data.slug, "bali");
    assert.equal(fake.document("destinations", "bali"), undefined);
    assert.equal(
      (
        await request("/api/crm/destinations/bali", {
          method: "DELETE",
          token: ADMIN_TOKEN,
        })
      ).status,
      404,
    );
  });
});

// ---------------------------------------------------------------------------
// CRM CRUD: packages
// ---------------------------------------------------------------------------

test("CRM package CRUD validates body and references, and publishes explicitly", async () => {
  await withServer({}, async ({ request, fake }) => {
    const payload = {
      slug: "bali-soul-journey",
      title: "Bali Soul Journey",
      destination: "maldives",
      image: "kashmir",
      gallery: ["hero"],
      nights: 6,
      days: 7,
      price: 54900,
      priceNote: "indicative, per person",
      category: "Honeymoon",
      popularity: 86,
      summary: "Ubud rice terraces, Uluwatu cliffs and Nusa Penida.",
      highlights: ["Ubud swing"],
      itinerary: [{ title: "Arrival", text: "Transfer to your private pool villa." }],
      inclusions: ["Hotels"],
      exclusions: ["Airfare"],
      info: ["Sample package"],
      departures: ["mumbai"],
    };

    const created = await request("/api/crm/packages", {
      method: "POST",
      token: ADMIN_TOKEN,
      body: payload,
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.data.published, false);
    assert.equal(created.body.data.title, "Bali Soul Journey");
    assert.equal((await request("/api/packages/bali-soul-journey")).status, 404);

    const duplicate = await request("/api/crm/packages", {
      method: "POST",
      token: ADMIN_TOKEN,
      body: payload,
    });
    assert.equal(duplicate.status, 409);

    const badReferences = await request("/api/crm/packages", {
      method: "POST",
      token: ADMIN_TOKEN,
      body: {
        ...payload,
        slug: "bad-references",
        destination: "atlantis",
        departures: ["mumbai", "nowhere"],
        image: "missing-image",
        gallery: ["hero", "missing-gallery"],
      },
    });
    assert.equal(badReferences.status, 400);
    assert.equal(badReferences.body.error.code, "VALIDATION_ERROR");
    assert.deepEqual(
      badReferences.body.error.details.map((issue) => issue.path).sort(),
      ["departures", "destination", "gallery", "image"],
    );

    const invalidBody = await request("/api/crm/packages", {
      method: "POST",
      token: ADMIN_TOKEN,
      body: {
        ...payload,
        slug: "bad-body",
        nights: 5.5,
        days: 0,
        category: "Party",
        itinerary: [{ title: "Only a title" }],
      },
    });
    assert.equal(invalidBody.status, 400);
    assert.equal(invalidBody.body.error.code, "VALIDATION_ERROR");
    const bodyPaths = invalidBody.body.error.details.map((issue) => issue.path);
    assert.ok(bodyPaths.includes("nights"));
    assert.ok(bodyPaths.includes("days"));
    assert.ok(bodyPaths.includes("category"));
    assert.ok(bodyPaths.includes("itinerary.0.text"));

    const publish = await request("/api/crm/packages/bali-soul-journey", {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { published: true, price: 55000 },
    });
    assert.equal(publish.status, 200);
    assert.equal(publish.body.data.published, true);
    assert.equal(publish.body.data.price, 55000);
    assert.equal(publish.body.data.title, "Bali Soul Journey");

    const filtered = await request("/api/packages?destination=maldives&category=Honeymoon");
    assert.equal(filtered.status, 200);
    assert.deepEqual(
      filtered.body.data.map((item) => item.slug),
      ["bali-soul-journey"],
    );
    assert.equal((await request("/api/packages?category=Party")).status, 400);

    const badPatch = await request("/api/crm/packages/bali-soul-journey", {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { departures: ["nowhere"] },
    });
    assert.equal(badPatch.status, 400);
    assert.equal(badPatch.body.error.details[0].path, "departures");

    assert.equal(
      (
        await request("/api/crm/packages/not-real", {
          method: "PATCH",
          token: ADMIN_TOKEN,
          body: { published: true },
        })
      ).status,
      404,
    );

    const deleted = await request("/api/crm/packages/bali-soul-journey", {
      method: "DELETE",
      token: ADMIN_TOKEN,
    });
    assert.equal(deleted.status, 200);
    assert.equal(deleted.body.data.slug, "bali-soul-journey");
    assert.equal(fake.document("packages", "bali-soul-journey"), undefined);
  });
});

// ---------------------------------------------------------------------------
// CRM CRUD: departure cities
// ---------------------------------------------------------------------------

test("CRM departure city CRUD handles optional artwork and blocks in-use deletes", async () => {
  await withServer({}, async ({ request, fake }) => {
    const payload = {
      slug: "pune",
      name: "Pune",
      code: "PNQ",
      landmark: "Shaniwar Wada",
      hue: 330,
    };

    const created = await request("/api/crm/departure-cities", {
      method: "POST",
      token: ADMIN_TOKEN,
      body: payload,
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.data.published, false);
    assert.equal("image" in created.body.data, false);

    const duplicate = await request("/api/crm/departure-cities", {
      method: "POST",
      token: ADMIN_TOKEN,
      body: payload,
    });
    assert.equal(duplicate.status, 409);

    const invalid = await request("/api/crm/departure-cities", {
      method: "POST",
      token: ADMIN_TOKEN,
      body: { slug: "pune", name: "", code: "PNQ", landmark: "x", hue: 500 },
    });
    assert.equal(invalid.status, 400);
    const invalidPaths = invalid.body.error.details.map((issue) => issue.path);
    assert.ok(invalidPaths.includes("name"));
    assert.ok(invalidPaths.includes("hue"));

    const missingImage = await request("/api/crm/departure-cities", {
      method: "POST",
      token: ADMIN_TOKEN,
      body: { ...payload, slug: "pune-two", image: "does-not-exist" },
    });
    assert.equal(missingImage.status, 400);
    assert.equal(missingImage.body.error.details[0].path, "image");

    const withImage = await request("/api/crm/departure-cities", {
      method: "POST",
      token: ADMIN_TOKEN,
      body: { ...payload, slug: "pune-two", image: "hero" },
    });
    assert.equal(withImage.status, 201);
    assert.equal(withImage.body.data.image, "hero");

    // Publishing exposes the city; `image: null` clears optional artwork.
    const patched = await request("/api/crm/departure-cities/pune-two", {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { published: true, image: null },
    });
    assert.equal(patched.status, 200);
    assert.equal(patched.body.data.published, true);
    assert.equal("image" in patched.body.data, false);

    assert.equal((await request("/api/departure-cities/pune")).status, 404);
    const publicList = await request("/api/departure-cities");
    assert.deepEqual(
      publicList.body.data.map((item) => item.slug),
      ["delhi", "mumbai", "pune-two"],
    );

    // A city used by a package cannot be deleted.
    const blocked = await request("/api/crm/departure-cities/mumbai", {
      method: "DELETE",
      token: ADMIN_TOKEN,
    });
    assert.equal(blocked.status, 409);
    assert.equal(blocked.body.error.code, "CONFLICT");
    assert.ok(fake.document("departureCities", "mumbai"));

    const deleted = await request("/api/crm/departure-cities/pune-two", {
      method: "DELETE",
      token: ADMIN_TOKEN,
    });
    assert.equal(deleted.status, 200);
    assert.equal(fake.document("departureCities", "pune-two"), undefined);
  });
});

// ---------------------------------------------------------------------------
// CRM CRUD: media
// ---------------------------------------------------------------------------

test("CRM media CRUD resolves R2 URLs, rejects unsafe object keys and blocks in-use deletes", async () => {
  await withServer({}, async ({ request, fake }) => {
    const payload = {
      key: "switzerland",
      objectKey: "media/site/switzerland/switzerland.jpg",
      sourcePath: "src/assets/img/switzerland.jpg",
    };

    const created = await request("/api/crm/media", {
      method: "POST",
      token: ADMIN_TOKEN,
      body: payload,
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.data.published, false);
    assert.equal(
      created.body.data.url,
      "https://media.dreamplanet.example/media/site/switzerland/switzerland.jpg",
    );
    assert.equal((await request("/api/media/switzerland")).status, 404);

    const duplicate = await request("/api/crm/media", {
      method: "POST",
      token: ADMIN_TOKEN,
      body: payload,
    });
    assert.equal(duplicate.status, 409);

    const traversal = await request("/api/crm/media", {
      method: "POST",
      token: ADMIN_TOKEN,
      body: { key: "unsafe", objectKey: "../secrets.txt" },
    });
    assert.equal(traversal.status, 400);
    assert.equal(traversal.body.error.details[0].path, "objectKey");

    const badKey = await request("/api/crm/media", {
      method: "POST",
      token: ADMIN_TOKEN,
      body: { key: "Bad Key", objectKey: "media/site/x.jpg" },
    });
    assert.equal(badKey.status, 400);
    assert.equal(badKey.body.error.details[0].path, "key");

    // Publishing and moving the object key updates the resolved URL.
    const patched = await request("/api/crm/media/switzerland", {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { published: true, objectKey: "media/site/switzerland/alps.webp" },
    });
    assert.equal(patched.status, 200);
    assert.equal(
      patched.body.data.url,
      "https://media.dreamplanet.example/media/site/switzerland/alps.webp",
    );

    const publicItem = await request("/api/media/switzerland");
    assert.equal(publicItem.status, 200);
    assert.equal(publicItem.body.data.objectKey, "media/site/switzerland/alps.webp");

    // Legacy records store `url: null`; the R2 base URL still resolves them.
    const legacy = await request("/api/media/kashmir");
    assert.equal(legacy.status, 200);
    assert.equal(
      legacy.body.data.url,
      "https://media.dreamplanet.example/media/site/kashmir/kashmir.jpg",
    );

    // Media used by destinations or packages cannot be deleted.
    const blocked = await request("/api/crm/media/kashmir", {
      method: "DELETE",
      token: ADMIN_TOKEN,
    });
    assert.equal(blocked.status, 409);
    assert.equal(blocked.body.error.code, "CONFLICT");
    assert.ok(blocked.body.error.details.usages.includes("destinations/kashmir"));
    assert.ok(
      blocked.body.error.details.usages.includes(
        "packages/kashmir-paradise-escape (image)",
      ),
    );
    assert.ok(fake.document("media", "kashmir"));

    const deleted = await request("/api/crm/media/switzerland", {
      method: "DELETE",
      token: ADMIN_TOKEN,
    });
    assert.equal(deleted.status, 200);
    assert.equal(fake.document("media", "switzerland"), undefined);

    assert.equal(
      (
        await request("/api/crm/media/switzerland", {
          method: "PATCH",
          token: ADMIN_TOKEN,
          body: { published: true },
        })
      ).status,
      404,
    );
  });
});

// ---------------------------------------------------------------------------
// CRM media uploads (Cloudflare R2)
// ---------------------------------------------------------------------------

test("CRM image and PDF uploads write bytes to R2, persist metadata and resolve URLs", async () => {
  const storage = createFakeMediaStorage();
  await withServer({ mediaStorage: storage }, async ({ request, fake }) => {
    const image = await request(
      "/api/crm/media/uploads?kind=image&folder=destinations&filename=Kashmir%20Test.PNG",
      {
        method: "POST",
        token: ADMIN_TOKEN,
        headers: { "Content-Type": "image/png" },
        body: PNG_BYTES,
      },
    );
    assert.equal(image.status, 201);
    assert.match(image.body.data.key, /^destinations-kashmir-test-[a-f0-9]{8}$/);
    assert.match(
      image.body.data.objectKey,
      /^media\/images\/destinations\/[a-f0-9-]+-kashmir-test\.png$/,
    );
    assert.equal(image.body.data.kind, "image");
    assert.equal(image.body.data.folder, "destinations");
    assert.equal(image.body.data.filename, "Kashmir Test.PNG");
    assert.equal(image.body.data.contentType, "image/png");
    assert.equal(image.body.data.size, PNG_BYTES.byteLength);
    assert.equal(image.body.data.published, true);
    assert.equal(
      image.body.data.url,
      `${PUBLIC_BASE_URL}${image.body.data.objectKey}`,
    );

    const storedImage = storage.objects.get(image.body.data.objectKey);
    assert.ok(storedImage);
    assert.equal(storedImage.contentType, "image/png");
    assert.deepEqual([...storedImage.bytes], [...PNG_BYTES]);
    assert.ok(fake.document("media", image.body.data.key));

    const publicImage = await request(`/api/media/${image.body.data.key}`);
    assert.equal(publicImage.status, 200);
    assert.equal(publicImage.body.data.url, image.body.data.url);

    const pdf = await request(
      "/api/crm/media/uploads?kind=pdf&folder=itineraries&filename=kashmir-itinerary.pdf",
      {
        method: "POST",
        token: ADMIN_TOKEN,
        headers: { "Content-Type": "application/pdf" },
        body: PDF_BYTES,
      },
    );
    assert.equal(pdf.status, 201);
    assert.match(
      pdf.body.data.objectKey,
      /^media\/pdfs\/itineraries\/[a-f0-9-]+-kashmir-itinerary\.pdf$/,
    );
    assert.equal(pdf.body.data.kind, "pdf");
    assert.equal(pdf.body.data.contentType, "application/pdf");
    assert.ok(fake.document("media", pdf.body.data.key));
    const storedPdf = storage.objects.get(pdf.body.data.objectKey);
    assert.ok(storedPdf);
    assert.deepEqual([...storedPdf.bytes], [...PDF_BYTES]);
    const publicPdf = await request(`/api/media/${pdf.body.data.key}`);
    assert.equal(publicPdf.status, 200);
    assert.ok(publicPdf.body.data.url.endsWith(".pdf"));
  });
});

test("CRM uploads require an admin and reject mismatched, unsafe or oversized files", async () => {
  const storage = createFakeMediaStorage();
  await withServer({ mediaStorage: storage }, async ({ request, fake }) => {
    const upload = (path, options = {}) =>
      request(path, {
        method: "POST",
        headers: { "Content-Type": "image/png" },
        body: PNG_BYTES,
        ...options,
      });
    const base = "/api/crm/media/uploads?kind=image&folder=destinations&filename=a.png";

    // No token, non-admin token and invalid tokens never reach storage or Firestore.
    assert.equal((await upload(base)).status, 401);
    assert.equal((await upload(base, { token: "user-token" })).status, 403);
    assert.equal((await upload(base, { token: "expired-token" })).status, 401);
    assert.equal(storage.calls.puts, 0);

    const badFolder = await upload(
      "/api/crm/media/uploads?kind=image&folder=secrets&filename=a.png",
      { token: ADMIN_TOKEN },
    );
    assert.equal(badFolder.status, 400);
    assert.equal(badFolder.body.error.details[0].path, "folder");
    const pdfFolderForImage = await upload(
      "/api/crm/media/uploads?kind=image&folder=itineraries&filename=a.png",
      { token: ADMIN_TOKEN },
    );
    assert.equal(pdfFolderForImage.status, 400);
    const badMime = await upload(base, {
      token: ADMIN_TOKEN,
      headers: { "Content-Type": "image/svg+xml" },
    });
    assert.equal(badMime.status, 400);
    const mismatchedExtension = await upload(
      "/api/crm/media/uploads?kind=image&folder=destinations&filename=a.jpg",
      { token: ADMIN_TOKEN },
    );
    assert.equal(mismatchedExtension.status, 400);
    assert.equal(mismatchedExtension.body.error.details[0].path, "filename");
    // Declared MIME must match the real bytes, not just the header and extension.
    const disguised = await upload(base, {
      token: ADMIN_TOKEN,
      body: new TextEncoder().encode("<script>alert(1)</script>"),
    });
    assert.equal(disguised.status, 400);
    assert.equal(storage.calls.puts, 0);

    // Path traversal in the file name is stripped before keys are generated.
    const cleaned = await upload(
      "/api/crm/media/uploads?kind=image&folder=destinations&filename=..%2F..%2Fevil.png",
      { token: ADMIN_TOKEN },
    );
    assert.equal(cleaned.status, 201);
    assert.equal(cleaned.body.data.filename, "evil.png");
    assert.ok(cleaned.body.data.objectKey.startsWith("media/images/destinations/"));
    assert.equal(cleaned.body.data.objectKey.includes(".."), false);

    // Existing media records (and their objects) can never be overwritten.
    const duplicate = await upload(`${base}&key=kashmir`, { token: ADMIN_TOKEN });
    assert.equal(duplicate.status, 409);
    assert.equal(
      fake.document("media", "kashmir").objectKey,
      "media/site/kashmir/kashmir.jpg",
    );
    assert.equal(storage.calls.puts, 1);

    // Images over 8 MB are rejected; bodies beyond the 10 MB parser limit get 413.
    const oversizedImage = new Uint8Array(8 * 1024 * 1024 + 1);
    oversizedImage.set(PNG_BYTES);
    const tooBigImage = await upload(base, { token: ADMIN_TOKEN, body: oversizedImage });
    assert.equal(tooBigImage.status, 400);
    assert.equal(tooBigImage.body.error.details[0].path, "file");

    const oversizedPdf = new Uint8Array(10 * 1024 * 1024 + 1);
    oversizedPdf.set(PDF_BYTES);
    const tooBigPdf = await upload(
      "/api/crm/media/uploads?kind=pdf&folder=itineraries&filename=big.pdf",
      {
        token: ADMIN_TOKEN,
        headers: { "Content-Type": "application/pdf" },
        body: oversizedPdf,
      },
    );
    assert.equal(tooBigPdf.status, 413);
    assert.equal(tooBigPdf.body.error.code, "BAD_REQUEST");
    assert.equal(storage.calls.puts, 1);
  });
});

test("failed metadata persistence removes the new R2 object and missing storage rejects uploads", async () => {
  const storage = createFakeMediaStorage();
  await withServer({ mediaStorage: storage }, async ({ request, fake }) => {
    fake.failNextCreate("media", "destinations-cleanup-test");
    const failed = await request(
      "/api/crm/media/uploads?kind=image&folder=destinations&filename=cleanup-test.png&key=destinations-cleanup-test",
      {
        method: "POST",
        token: ADMIN_TOKEN,
        headers: { "Content-Type": "image/png" },
        body: PNG_BYTES,
      },
    );
    assert.equal(failed.status, 500);
    assert.equal(fake.document("media", "destinations-cleanup-test"), undefined);
    assert.equal(storage.calls.puts, 1);
    assert.equal(storage.calls.removes, 1);
    assert.equal(storage.objects.size, 0);
  });

  await withServer({}, async ({ request }) => {
    const unavailable = await request(
      "/api/crm/media/uploads?kind=image&folder=destinations&filename=a.png",
      {
        method: "POST",
        token: ADMIN_TOKEN,
        headers: { "Content-Type": "image/png" },
        body: PNG_BYTES,
      },
    );
    assert.equal(unavailable.status, 503);
    assert.equal(unavailable.body.error.code, "SERVICE_UNAVAILABLE");
  });
});

test("destination itinerary PDFs reference R2 media and protect it from deletion", async () => {
  const storage = createFakeMediaStorage();
  await withServer({ mediaStorage: storage }, async ({ request, fake }) => {
    const pdf = await request(
      "/api/crm/media/uploads?kind=pdf&folder=itineraries&filename=kashmir-days.pdf",
      {
        method: "POST",
        token: ADMIN_TOKEN,
        headers: { "Content-Type": "application/pdf" },
        body: PDF_BYTES,
      },
    );
    assert.equal(pdf.status, 201);
    const pdfKey = pdf.body.data.key;

    // Only existing PDF media records can be attached.
    const notPdf = await request("/api/crm/destinations/kashmir", {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { itineraryPdf: "kashmir" },
    });
    assert.equal(notPdf.status, 400);
    assert.equal(notPdf.body.error.details[0].path, "itineraryPdf");

    const missing = await request("/api/crm/destinations/kashmir", {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { itineraryPdf: "no-such-pdf" },
    });
    assert.equal(missing.status, 400);

    const linked = await request("/api/crm/destinations/kashmir", {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { itineraryPdf: pdfKey },
    });
    assert.equal(linked.status, 200);
    assert.equal(linked.body.data.itineraryPdf, pdfKey);

    // Legacy destinations without the optional field still read cleanly.
    const legacy = await request("/api/crm/destinations/maldives", { token: ADMIN_TOKEN });
    assert.equal(legacy.status, 200);
    assert.equal(legacy.body.data.itineraryPdf, undefined);

    // A referenced PDF cannot be deleted, so its R2 object stays intact.
    const blocked = await request(`/api/crm/media/${pdfKey}`, {
      method: "DELETE",
      token: ADMIN_TOKEN,
    });
    assert.equal(blocked.status, 409);
    assert.ok(
      blocked.body.error.details.usages.includes("destinations/kashmir (itinerary PDF)"),
    );
    assert.ok(storage.objects.has(pdf.body.data.objectKey));

    // Clearing the reference allows deletion, which also removes the R2 object.
    const cleared = await request("/api/crm/destinations/kashmir", {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { itineraryPdf: null },
    });
    assert.equal(cleared.status, 200);
    assert.equal(cleared.body.data.itineraryPdf, null);

    const removed = await request(`/api/crm/media/${pdfKey}`, {
      method: "DELETE",
      token: ADMIN_TOKEN,
    });
    assert.equal(removed.status, 200);
    assert.equal(fake.document("media", pdfKey), undefined);
    assert.equal(storage.objects.has(pdf.body.data.objectKey), false);
    assert.equal(storage.calls.removes, 1);

    // Migrated-style records (registered without an upload, no `kind`) never own
    // an R2 object, so deleting them leaves R2 untouched.
    const legacyRecord = await request("/api/crm/media", {
      method: "POST",
      token: ADMIN_TOKEN,
      body: {
        key: "legacy-migrated",
        objectKey: "media/site/legacy/migrated.jpg",
        sourcePath: "src/assets/img/migrated.jpg",
      },
    });
    assert.equal(legacyRecord.status, 201);
    const legacyDelete = await request("/api/crm/media/legacy-migrated", {
      method: "DELETE",
      token: ADMIN_TOKEN,
    });
    assert.equal(legacyDelete.status, 200);
    assert.equal(storage.calls.removes, 1);
  });
});

// ---------------------------------------------------------------------------
// Signed-in Website form submissions (enquiries, reviews, review photos)
// ---------------------------------------------------------------------------

test("public website form writes reject unauthenticated callers with 401", async () => {
  await withServer({}, async ({ request, fake }) => {
    const body = { type: "Contact", name: "Ravi", phone: "9000000000" };
    const cases = [
      { label: "no header", options: {} },
      {
        label: "malformed scheme",
        options: { headers: { Authorization: "Basic abc123" } },
      },
      { label: "invalid token", options: { token: "garbage" } },
      { label: "expired token", options: { token: "expired-token" } },
    ];
    for (const { label, options } of cases) {
      const response = await request("/api/enquiries", {
        method: "POST",
        body,
        ...options,
      });
      assert.equal(response.status, 401, `enquiries: ${label}`);
      assert.equal(response.body.success, false, `enquiries: ${label}`);
      assert.equal(response.body.error.code, "UNAUTHENTICATED", `enquiries: ${label}`);
    }
    assert.equal(fake.counts.writes, 0);

    // Public reads remain anonymous and unchanged.
    assert.equal((await request("/api/destinations")).status, 200);
    assert.equal((await request("/api/packages")).status, 200);
    assert.equal((await request("/api/reviews")).status, 200);
  });

  await withServer({}, async ({ request, fake }) => {
    const response = await request("/api/reviews", {
      method: "POST",
      body: publicReviewBody(),
      token: "garbage",
    });
    assert.equal(response.status, 401);
    assert.equal(response.body.error.code, "UNAUTHENTICATED");
    assert.equal(fake.counts.writes, 0);
  });

  await withServer({}, async ({ request, fake }) => {
    const response = await request("/api/reviews/images?filename=a.png", {
      method: "POST",
      headers: { "Content-Type": "image/png" },
      body: PNG_BYTES,
    });
    assert.equal(response.status, 401);
    assert.equal(response.body.error.code, "UNAUTHENTICATED");
    assert.equal(fake.counts.writes, 0);
  });
});

test("signed-in Website submissions persist the verified Firebase uid and email", async () => {
  await withServer({}, async ({ request, fake }) => {
    const enquiry = await request("/api/enquiries", {
      method: "POST",
      token: VISITOR_TOKEN,
      body: {
        type: "Contact",
        name: "Ravi",
        phone: "9000000000",
        // Client-supplied identity fields are rejected instead of trusted.
        submittedByUid: "admin-1",
      },
    });
    assert.equal(enquiry.status, 400);
    assert.equal(enquiry.body.error.details[0].path, "submittedByUid");

    const createdEnquiry = await request("/api/enquiries", {
      method: "POST",
      token: VISITOR_TOKEN,
      body: { type: "Contact", name: "Ravi", phone: "9000000000" },
    });
    assert.equal(createdEnquiry.status, 201);
    const storedEnquiry = fake.document("enquiries", createdEnquiry.body.data.id);
    assert.equal(storedEnquiry.submittedByUid, "visitor-1");
    assert.equal(storedEnquiry.submittedByEmail, "visitor@example.com");
  });

  await withServer({}, async ({ request, fake }) => {
    const createdReview = await request("/api/reviews", {
      method: "POST",
      token: VISITOR_TOKEN,
      body: publicReviewBody(),
    });
    assert.equal(createdReview.status, 201);
    const id = createdReview.body.data.id;
    const storedReview = fake.document("reviews", id);
    assert.equal(storedReview.submittedByUid, "visitor-1");
    assert.equal(storedReview.submittedByEmail, "visitor@example.com");

    // Admin approval publishes the review, but the public payload never leaks identity.
    await request(`/api/crm/reviews/${id}`, {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { status: "published" },
    });
    const publicList = await request("/api/reviews");
    assert.equal(publicList.status, 200);
    assert.equal(publicList.body.data[0].id, id);
    assert.equal("submittedByUid" in publicList.body.data[0], false);
    assert.equal("submittedByEmail" in publicList.body.data[0], false);
    const publicOne = await request(`/api/reviews/${id}`);
    assert.equal(publicOne.status, 200);
    assert.equal("submittedByUid" in publicOne.body.data, false);
    assert.equal("submittedByEmail" in publicOne.body.data, false);

    // The CRM still sees the verified submitter identity for moderation.
    const crmReview = await request(`/api/crm/reviews/${id}`, { token: ADMIN_TOKEN });
    assert.equal(crmReview.status, 200);
    assert.equal(crmReview.body.data.submittedByUid, "visitor-1");
    assert.equal(crmReview.body.data.submittedByEmail, "visitor@example.com");
  });
});

// ---------------------------------------------------------------------------
// Public enquiries
// ---------------------------------------------------------------------------

test("public enquiry submission sanitizes input, generates ids and hides internal fields", async () => {
  await withServer({}, async ({ request, fake }) => {
    const created = await request("/api/enquiries", {
      method: "POST", token: VISITOR_TOKEN,
      body: {
        type: "Package enquiry",
        name: "  Asha Rao  ",
        phone: " +91 98765 43210 ",
        email: " Asha@Example.com ",
        destinationId: " kashmir ",
        packageId: "kashmir-paradise-escape",
        departureCityId: "mumbai",
        message: "Please call\u0007 me back about the houseboat.",
        fields: [
          { label: " Travel month ", value: " May " },
          { label: "Travellers", value: "2" },
        ],
      },
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.success, true);

    // The public caller only receives a receipt, never workflow or internal fields.
    assert.deepEqual(Object.keys(created.body.data).sort(), ["id", "submittedAt"]);
    assert.match(created.body.data.id, /^enq-[0-9a-f-]{36}$/);
    assert.ok(!Number.isNaN(Date.parse(created.body.data.submittedAt)));

    const stored = fake.document("enquiries", created.body.data.id);
    assert.ok(stored);
    assert.equal(stored.id, created.body.data.id);
    assert.equal(stored.type, "Package enquiry");
    assert.equal(stored.name, "Asha Rao");
    assert.equal(stored.phone, "+91 98765 43210");
    assert.equal(stored.email, "Asha@Example.com");
    assert.equal(stored.destinationId, "kashmir");
    assert.equal(stored.packageId, "kashmir-paradise-escape");
    assert.equal(stored.departureCityId, "mumbai");
    assert.equal(stored.message, "Please call me back about the houseboat.");
    assert.deepEqual(stored.fields, [
      { label: "Travel month", value: "May" },
      { label: "Travellers", value: "2" },
    ]);
    assert.equal(stored.status, "New");
    assert.deepEqual(stored.notes, []);
    assert.equal(stored.followUpDate, "");
    assert.equal(stored.submittedAt, created.body.data.submittedAt);
    assert.equal(typeof stored.createdAt, "string");
    assert.equal(typeof stored.updatedAt, "string");

    // Referenced catalog records are only read, never modified.
    assert.equal(fake.document("destinations", "kashmir").published, true);
    assert.equal(fake.document("packages", "kashmir-paradise-escape").published, undefined);
    assert.equal(fake.document("departureCities", "mumbai").name, "Mumbai");

    // Optional fields fall back to empty defaults.
    const minimal = await request("/api/enquiries", {
      method: "POST", token: VISITOR_TOKEN,
      body: { type: "Contact", name: "Ravi", phone: "9000000000" },
    });
    assert.equal(minimal.status, 201);
    const minimalStored = fake.document("enquiries", minimal.body.data.id);
    assert.equal(minimalStored.email, "");
    assert.equal(minimalStored.destinationId, "");
    assert.equal(minimalStored.packageId, "");
    assert.equal(minimalStored.departureCityId, "");
    assert.equal(minimalStored.message, "");
    assert.deepEqual(minimalStored.fields, []);
    assert.equal(minimalStored.status, "New");
  });
});

test("public enquiry submission rejects internal fields, invalid input and unknown references", async () => {
  await withServer({}, async ({ request, fake }) => {
    const valid = { type: "Contact", name: "Ravi", phone: "9000000000" };
    const submit = (body) => request("/api/enquiries", { method: "POST", token: VISITOR_TOKEN, body });

    const injectedStatus = await submit({ ...valid, status: "Converted" });
    assert.equal(injectedStatus.status, 400);
    assert.equal(injectedStatus.body.error.code, "VALIDATION_ERROR");
    assert.deepEqual(injectedStatus.body.error.details, [
      { path: "status", message: 'Unrecognized field "status".' },
    ]);

    const injectedNotes = await submit({
      ...valid,
      notes: [{ id: "note-1", text: "internal", at: "2026-01-01T00:00:00.000Z" }],
    });
    assert.equal(injectedNotes.status, 400);
    assert.equal(injectedNotes.body.error.details[0].path, "notes");

    const injectedInternalNotes = await submit({ ...valid, internalNotes: "called twice" });
    assert.equal(injectedInternalNotes.status, 400);
    assert.equal(injectedInternalNotes.body.error.details[0].path, "internalNotes");

    const injectedFollowUp = await submit({ ...valid, followUpDate: "2026-02-01" });
    assert.equal(injectedFollowUp.status, 400);
    assert.equal(injectedFollowUp.body.error.details[0].path, "followUpDate");

    const missing = await submit({ type: "Contact" });
    assert.equal(missing.status, 400);
    assert.deepEqual(
      missing.body.error.details.map((issue) => issue.path).sort(),
      ["name", "phone"],
    );

    const invalidValues = await submit({
      type: "Contact",
      name: "   ",
      phone: "call-me",
      email: "not-an-email",
    });
    assert.equal(invalidValues.status, 400);
    const invalidPaths = invalidValues.body.error.details.map((issue) => issue.path);
    assert.ok(invalidPaths.includes("name"));
    assert.ok(invalidPaths.includes("phone"));
    assert.ok(invalidPaths.includes("email"));

    const invalidType = await submit({ ...valid, type: "Complaint" });
    assert.equal(invalidType.status, 400);
    assert.equal(invalidType.body.error.details[0].path, "type");

    const longMessage = await submit({ ...valid, message: "x".repeat(4001) });
    assert.equal(longMessage.status, 400);
    assert.equal(longMessage.body.error.details[0].path, "message");

    const unknownRefs = await submit({
      ...valid,
      destinationId: "atlantis",
      packageId: "no-such-package",
      departureCityId: "mars",
    });
    assert.equal(unknownRefs.status, 400);
    assert.equal(unknownRefs.body.error.code, "VALIDATION_ERROR");
    assert.equal(unknownRefs.body.error.message, "Enquiry validation failed.");
    assert.deepEqual(
      unknownRefs.body.error.details.map((issue) => issue.path).sort(),
      ["departureCityId", "destinationId", "packageId"],
    );

    // None of the rejected submissions wrote anything.
    assert.equal(fake.counts.writes, 0);
    assert.deepEqual(fake.ids("enquiries"), []);
  });
});

test("public enquiry endpoint rejects malformed JSON and oversized bodies", async () => {
  await withServer({}, async ({ request, fake }) => {
    const malformed = await request("/api/enquiries", {
      method: "POST", token: VISITOR_TOKEN,
      body: "{not-json",
    });
    assert.equal(malformed.status, 400);
    assert.equal(malformed.body.success, false);
    assert.equal(malformed.body.error.code, "BAD_REQUEST");
    assert.equal(malformed.body.error.message, "Request body must be valid JSON.");

    const oversized = await request("/api/enquiries", {
      method: "POST", token: VISITOR_TOKEN,
      body: { type: "Contact", name: "Ravi", phone: "9000000000", message: "x".repeat(40000) },
    });
    assert.equal(oversized.status, 413);
    assert.equal(oversized.body.success, false);
    assert.equal(oversized.body.error.code, "BAD_REQUEST");
    assert.equal(oversized.body.error.message, "Request body is too large.");

    assert.equal(fake.counts.writes, 0);
  });
});

test("public enquiry endpoint rate limits submission floods", async () => {
  await withServer({}, async ({ request, fake }) => {
    const body = { type: "Contact", name: "Rate Tester", phone: "9000000000" };
    for (let attempt = 1; attempt <= 10; attempt += 1) {
      const allowed = await request("/api/enquiries", { method: "POST", token: VISITOR_TOKEN, body });
      assert.equal(allowed.status, 201, `submission ${attempt}`);
    }

    const limited = await request("/api/enquiries", { method: "POST", token: VISITOR_TOKEN, body });
    assert.equal(limited.status, 429);
    assert.equal(limited.body.success, false);
    assert.equal(limited.body.error.code, "RATE_LIMITED");
    assert.ok(Number(limited.headers.get("retry-after")) >= 1);
    assert.equal(fake.ids("enquiries").length, 10);
  });
});

// ---------------------------------------------------------------------------
// CRM CRUD: enquiries
// ---------------------------------------------------------------------------

test("public enquiry submission stores a custom destination without creating a destination record", async () => {
  await withServer({}, async ({ request, fake }) => {
    const submit = (body) => request("/api/enquiries", { method: "POST", token: VISITOR_TOKEN, body });
    const destinationsBefore = fake.ids("destinations");

    const created = await submit({
      type: "Contact",
      name: "Ravi",
      phone: "9000000000",
      customDestination: "  Japan  ",
    });
    assert.equal(created.status, 201);
    // The public caller still receives only its receipt.
    assert.deepEqual(Object.keys(created.body.data).sort(), ["id", "submittedAt"]);

    const stored = fake.document("enquiries", created.body.data.id);
    assert.equal(stored.customDestination, "Japan");
    // A custom destination is never stored as a destination slug or id.
    assert.equal(stored.destinationId, "");
    // No destination record is invented for the visitor's text.
    assert.deepEqual(fake.ids("destinations"), destinationsBefore);

    // Blank, overly long and conflicting destination payloads are rejected.
    const blank = await submit({
      type: "Contact",
      name: "Ravi",
      phone: "9000000000",
      customDestination: "   ",
    });
    assert.equal(blank.status, 400);
    assert.equal(blank.body.error.details[0].path, "customDestination");
    assert.equal(blank.body.error.details[0].message, "Enter your destination.");

    const tooLong = await submit({
      type: "Contact",
      name: "Ravi",
      phone: "9000000000",
      customDestination: "x".repeat(121),
    });
    assert.equal(tooLong.status, 400);
    assert.equal(tooLong.body.error.details[0].path, "customDestination");

    const conflicting = await submit({
      type: "Contact",
      name: "Ravi",
      phone: "9000000000",
      destinationId: "kashmir",
      customDestination: "Japan",
    });
    assert.equal(conflicting.status, 400);
    assert.equal(conflicting.body.error.code, "VALIDATION_ERROR");
    assert.equal(conflicting.body.error.details[0].path, "customDestination");

    // Only the one valid submission was stored.
    assert.equal(fake.ids("enquiries").length, 1);
  });
});

test("CRM enquiry CRUD validates input, enforces references and round-trips notes", async () => {
  await withServer({}, async ({ request, fake }) => {
    // CRM enquiry routes require an admin.
    const anonymous = await request("/api/crm/enquiries");
    assert.equal(anonymous.status, 401);
    assert.equal(anonymous.body.error.code, "UNAUTHENTICATED");
    const forbidden = await request("/api/crm/enquiries", { token: "user-token" });
    assert.equal(forbidden.status, 403);
    assert.equal(forbidden.body.error.code, "FORBIDDEN");

    const emptyList = await request("/api/crm/enquiries", { token: ADMIN_TOKEN });
    assert.equal(emptyList.status, 200);
    assert.deepEqual(emptyList.body.data, []);

    // Public submissions land in the same inbox with workflow defaults.
    const submitted = await request("/api/enquiries", {
      method: "POST", token: VISITOR_TOKEN,
      body: {
        type: "Package enquiry",
        name: "Asha Rao",
        phone: "9876543210",
        destinationId: "kashmir",
      },
    });
    assert.equal(submitted.status, 201);

    const created = await request("/api/crm/enquiries", {
      method: "POST",
      token: ADMIN_TOKEN,
      body: {
        type: "Custom trip",
        name: "  Manual Lead  ",
        phone: "+91 99999 11111",
        email: "",
        destinationId: "maldives",
        packageId: "",
        status: "Contacted",
        message: "Called the customer.",
        notes: [{ id: "note-1", text: " First call ", at: "2026-01-02T10:00:00.000Z" }],
        followUpDate: "2026-02-01",
      },
    });
    assert.equal(created.status, 201);
    assert.match(created.body.data.id, /^enq-/);
    assert.equal(created.body.data.name, "Manual Lead");
    assert.equal(created.body.data.status, "Contacted");
    assert.equal(created.body.data.followUpDate, "2026-02-01");
    assert.deepEqual(created.body.data.notes, [
      { id: "note-1", text: "First call", at: "2026-01-02T10:00:00.000Z" },
    ]);

    const enquiryId = created.body.data.id;
    const submittedAt = created.body.data.submittedAt;

    // Workflow defaults apply when CRM create omits them.
    const defaulted = await request("/api/crm/enquiries", {
      method: "POST",
      token: ADMIN_TOKEN,
      body: { type: "Contact", name: "Walk In", phone: "9811111111" },
    });
    assert.equal(defaulted.status, 201);
    assert.equal(defaulted.body.data.status, "New");
    assert.deepEqual(defaulted.body.data.notes, []);
    assert.equal(defaulted.body.data.followUpDate, "");
    assert.equal(defaulted.body.data.email, "");
    assert.equal(defaulted.body.data.destinationId, "");

    const invalidCreate = await request("/api/crm/enquiries", {
      method: "POST",
      token: ADMIN_TOKEN,
      body: { type: "Contact", name: "Walk In", phone: "9811111111", unexpected: true },
    });
    assert.equal(invalidCreate.status, 400);
    assert.equal(invalidCreate.body.error.details[0].path, "unexpected");

    // The inbox lists every enquiry newest first.
    const list = await request("/api/crm/enquiries", { token: ADMIN_TOKEN });
    assert.equal(list.status, 200);
    assert.equal(list.body.data.length, 3);
    assert.ok(list.body.data.some((item) => item.id === submitted.body.data.id));
    const times = list.body.data.map((item) => item.submittedAt);
    assert.deepEqual(times, [...times].sort().reverse());

    const fetched = await request(`/api/crm/enquiries/${enquiryId}`, { token: ADMIN_TOKEN });
    assert.equal(fetched.status, 200);
    assert.equal(fetched.body.data.name, "Manual Lead");

    // PATCH updates workflow fields and notes without touching `submittedAt`.
    const patched = await request(`/api/crm/enquiries/${enquiryId}`, {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: {
        status: "Converted",
        followUpDate: "",
        notes: [
          { id: "note-1", text: "First call", at: "2026-01-02T10:00:00.000Z" },
          { id: "note-2", text: "Booked the Bali package.", at: "2026-01-05T09:30:00.000Z" },
        ],
      },
    });
    assert.equal(patched.status, 200);
    assert.equal(patched.body.data.status, "Converted");
    assert.equal(patched.body.data.followUpDate, "");
    assert.equal(patched.body.data.notes.length, 2);
    assert.equal(patched.body.data.submittedAt, submittedAt);
    assert.equal(patched.body.data.name, "Manual Lead");

    const badDate = await request(`/api/crm/enquiries/${enquiryId}`, {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { followUpDate: "01/02/2026" },
    });
    assert.equal(badDate.status, 400);
    assert.equal(badDate.body.error.details[0].path, "followUpDate");

    const badRefs = await request(`/api/crm/enquiries/${enquiryId}`, {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: {
        destinationId: "atlantis",
        packageId: "no-such-package",
        departureCityId: "mars",
      },
    });
    assert.equal(badRefs.status, 400);
    assert.equal(badRefs.body.error.code, "VALIDATION_ERROR");
    assert.deepEqual(
      badRefs.body.error.details.map((issue) => issue.path).sort(),
      ["departureCityId", "destinationId", "packageId"],
    );
    assert.equal(fake.document("enquiries", enquiryId).status, "Converted");

    const emptyPatch = await request(`/api/crm/enquiries/${enquiryId}`, {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: {},
    });
    assert.equal(emptyPatch.status, 400);
    assert.equal(emptyPatch.body.error.code, "VALIDATION_ERROR");

    const unknownPatchField = await request(`/api/crm/enquiries/${enquiryId}`, {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { sample: true },
    });
    assert.equal(unknownPatchField.status, 400);
    assert.equal(unknownPatchField.body.error.details[0].path, "sample");

    // Empty strings clear optional references.
    const cleared = await request(`/api/crm/enquiries/${enquiryId}`, {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { destinationId: "" },
    });
    assert.equal(cleared.status, 200);
    assert.equal(cleared.body.data.destinationId, "");

    const invalidId = await request("/api/crm/enquiries/Bad%20Id", { token: ADMIN_TOKEN });
    assert.equal(invalidId.status, 400);
    assert.equal(invalidId.body.error.code, "VALIDATION_ERROR");

    const missingEnquiry = await request("/api/crm/enquiries/enq-missing", {
      token: ADMIN_TOKEN,
    });
    assert.equal(missingEnquiry.status, 404);
    assert.equal(missingEnquiry.body.error.code, "NOT_FOUND");

    const deleted = await request(`/api/crm/enquiries/${enquiryId}`, {
      method: "DELETE",
      token: ADMIN_TOKEN,
    });
    assert.equal(deleted.status, 200);
    assert.equal(deleted.body.data.id, enquiryId);
    assert.equal(fake.document("enquiries", enquiryId), undefined);
    assert.equal(
      (
        await request(`/api/crm/enquiries/${enquiryId}`, {
          method: "DELETE",
          token: ADMIN_TOKEN,
        })
      ).status,
      404,
    );
  });
});

test("CRM enquiries keep custom destinations across edits and reject ambiguous combinations", async () => {
  await withServer({}, async ({ request, fake }) => {
    // Legacy record stored before custom destinations existed.
    const legacy = await request("/api/crm/enquiries", {
      method: "POST",
      token: ADMIN_TOKEN,
      body: {
        type: "Custom trip",
        name: "Legacy Traveller",
        phone: "9000000001",
        destinationId: "kashmir",
      },
    });
    assert.equal(legacy.status, 201);
    assert.equal(legacy.body.data.customDestination, "");

    const custom = await request("/api/crm/enquiries", {
      method: "POST",
      token: ADMIN_TOKEN,
      body: {
        type: "Custom trip",
        name: "Custom Traveller",
        phone: "9000000002",
        customDestination: "Japan",
      },
    });
    assert.equal(custom.status, 201);
    const customId = custom.body.data.id;
    assert.equal(custom.body.data.customDestination, "Japan");
    assert.equal(custom.body.data.destinationId, "");

    // The CRM list returns the stored custom destination.
    const list = await request("/api/crm/enquiries", { token: ADMIN_TOKEN });
    assert.equal(list.status, 200);
    const listed = list.body.data.find((item) => item.id === customId);
    assert.equal(listed.customDestination, "Japan");

    // A status-only patch leaves the custom destination untouched.
    const statusOnly = await request(`/api/crm/enquiries/${customId}`, {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { status: "Contacted" },
    });
    assert.equal(statusOnly.status, 200);
    assert.equal(statusOnly.body.data.status, "Contacted");
    assert.equal(statusOnly.body.data.customDestination, "Japan");
    assert.equal(fake.document("enquiries", customId).customDestination, "Japan");

    // Adding a listed destination without clearing the custom one is rejected.
    const conflicting = await request(`/api/crm/enquiries/${customId}`, {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { destinationId: "kashmir" },
    });
    assert.equal(conflicting.status, 400);
    assert.equal(conflicting.body.error.code, "VALIDATION_ERROR");
    assert.equal(conflicting.body.error.details[0].path, "customDestination");
    assert.equal(fake.document("enquiries", customId).destinationId, "");

    // Switching to a listed destination clears the custom one in one edit.
    const switched = await request(`/api/crm/enquiries/${customId}`, {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { destinationId: "kashmir", customDestination: "" },
    });
    assert.equal(switched.status, 200);
    assert.equal(switched.body.data.destinationId, "kashmir");
    assert.equal(switched.body.data.customDestination, "");

    // Records stored without the new field still load and edit normally.
    const legacyId = legacy.body.data.id;
    const legacyStored = fake.document("enquiries", legacyId);
    delete legacyStored.customDestination;
    await fake.db.collection("enquiries").doc(legacyId).set(legacyStored);
    const legacyList = await request("/api/crm/enquiries", { token: ADMIN_TOKEN });
    assert.equal(legacyList.status, 200);
    assert.ok(legacyList.body.data.some((item) => item.id === legacyId));
    const legacyStatus = await request(`/api/crm/enquiries/${legacyId}`, {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { status: "Follow-up" },
    });
    assert.equal(legacyStatus.status, 200);
    assert.equal(legacyStatus.body.data.destinationId, "kashmir");
  });
});

// ---------------------------------------------------------------------------
// Form settings
// ---------------------------------------------------------------------------

function formSettingFixture(overrides = {}) {
  return {
    id: "general",
    name: "General enquiry",
    usedOn: "/plan, /contact, package pages",
    heading: "Tell us the dream. We'll draw the map.",
    description: "Share a few details and our planners will shape an itinerary around you.",
    fields: [
      { key: "name", label: "Name", kind: "input", placeholder: "Your full name", help: "", required: true, options: [] },
      { key: "phone", label: "Phone", kind: "input", placeholder: "Mobile number", help: "", required: true, options: [] },
      { key: "email", label: "Email", kind: "input", placeholder: "you@email.com", help: "", required: false, options: [] },
      {
        key: "budget",
        label: "Budget per person",
        kind: "select",
        placeholder: "",
        help: "",
        required: false,
        options: ["Under ₹40,000", "Above ₹1,00,000", "Flexible"],
      },
      {
        key: "message",
        label: "Requirements",
        kind: "textarea",
        placeholder: "Hotels, special occasions, departure city…",
        help: "",
        required: false,
        options: [],
      },
    ],
    submitLabel: "Send enquiry",
    successMessage: "Thank you! For a quick reply, please call or WhatsApp us.",
    popupEnabled: true,
    popupHeading: "A journey shaped around you.",
    popupDescription: "Tell us what inspires you.",
    active: true,
    ...overrides,
  };
}

function corporateFormFixture(overrides = {}) {
  return formSettingFixture({
    id: "corporate",
    name: "Corporate Travel enquiry",
    usedOn: "/experiences/corporate",
    heading: "Corporate Travel enquiry",
    fields: [
      { key: "name", label: "Contact person name", kind: "input", placeholder: "Your full name", help: "", required: true, options: [] },
      { key: "company", label: "Company name", kind: "input", placeholder: "Company or organisation", help: "", required: true, options: [] },
      { key: "email", label: "Work email", kind: "input", placeholder: "you@company.com", help: "", required: true, options: [] },
      { key: "eventType", label: "Event type", kind: "select", placeholder: "", help: "", required: true, options: ["Meeting", "Conference"] },
      { key: "message", label: "Additional message", kind: "textarea", placeholder: "", help: "", required: false, options: [] },
    ],
    ...overrides,
  });
}

test("CRM form settings CRUD validates configuration and requires admin access", async () => {
  await withServer({}, async ({ request, fake }) => {
    const anonymous = await request("/api/crm/form-settings");
    assert.equal(anonymous.status, 401);
    const forbidden = await request("/api/crm/form-settings", { token: "user-token" });
    assert.equal(forbidden.status, 403);

    const empty = await request("/api/crm/form-settings", { token: ADMIN_TOKEN });
    assert.equal(empty.status, 200);
    assert.deepEqual(empty.body.data, []);

    const general = formSettingFixture();
    const created = await request("/api/crm/form-settings", {
      method: "POST",
      token: ADMIN_TOKEN,
      body: general,
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.data.id, "general");
    assert.equal(created.body.data.active, true);
    assert.equal(typeof created.body.data.createdAt, "string");
    assert.equal(typeof created.body.data.updatedAt, "string");
    const stored = fake.document("formSettings", "general");
    assert.equal(stored.heading, "Tell us the dream. We'll draw the map.");
    assert.equal(stored.fields.length, 5);

    // A minimal create body gets the documented defaults.
    const minimal = await request("/api/crm/form-settings", {
      method: "POST",
      token: ADMIN_TOKEN,
      body: {
        id: "minimal",
        name: "Minimal form",
        submitLabel: "Send",
        fields: [{ key: "name", label: "Name", kind: "input" }],
      },
    });
    assert.equal(minimal.status, 201);
    assert.equal(minimal.body.data.active, true);
    assert.equal(minimal.body.data.popupEnabled, false);
    assert.equal(minimal.body.data.usedOn, "");
    assert.deepEqual(minimal.body.data.fields[0], {
      key: "name",
      label: "Name",
      kind: "input",
      placeholder: "",
      help: "",
      required: false,
      options: [],
    });

    // Document IDs are unique.
    const duplicate = await request("/api/crm/form-settings", {
      method: "POST",
      token: ADMIN_TOKEN,
      body: general,
    });
    assert.equal(duplicate.status, 409);
    assert.equal(duplicate.body.error.code, "CONFLICT");

    const inactiveCorporate = await request("/api/crm/form-settings", {
      method: "POST",
      token: ADMIN_TOKEN,
      body: corporateFormFixture({ active: false }),
    });
    assert.equal(inactiveCorporate.status, 201);
    assert.equal(inactiveCorporate.body.data.active, false);

    // Invalid configurations never reach Firestore.
    const invalidBodies = [
      { ...general, id: "duplicate-keys", fields: [general.fields[0], general.fields[0]] },
      {
        ...general,
        id: "missing-options",
        fields: [{ key: "budget", label: "Budget", kind: "select", options: [] }],
      },
      {
        ...general,
        id: "stray-options",
        fields: [{ key: "name", label: "Name", kind: "input", options: ["A"] }],
      },
      {
        ...general,
        id: "duplicate-options",
        fields: [{ key: "budget", label: "Budget", kind: "select", options: ["A", "A"] }],
      },
      {
        ...general,
        id: "blank-label",
        fields: [{ key: "name", label: "   ", kind: "input", options: [] }],
      },
      {
        ...general,
        id: "unknown-field-property",
        fields: [{ key: "name", label: "Name", kind: "input", options: [], internal: true }],
      },
      { ...general, id: "unknown-property", status: "published" },
      { ...general, id: "no-fields", fields: [] },
      { ...general, id: "Bad Id" },
    ];
    for (const body of invalidBodies) {
      const response = await request("/api/crm/form-settings", {
        method: "POST",
        token: ADMIN_TOKEN,
        body,
      });
      assert.equal(response.status, 400, body.id);
      assert.equal(response.body.error.code, "VALIDATION_ERROR", body.id);
    }
    assert.deepEqual(fake.ids("formSettings"), ["corporate", "general", "minimal"]);

    const list = await request("/api/crm/form-settings", { token: ADMIN_TOKEN });
    assert.equal(list.status, 200);
    // The fallback general form is listed first, the rest alphabetically.
    assert.deepEqual(
      list.body.data.map((form) => form.id),
      ["general", "corporate", "minimal"],
    );
    assert.equal(list.body.data[1].active, false);

    const fetched = await request("/api/crm/form-settings/general", { token: ADMIN_TOKEN });
    assert.equal(fetched.status, 200);
    assert.equal(fetched.body.data.name, "General enquiry");

    // A minimal patch only changes the supplied properties.
    const patched = await request("/api/crm/form-settings/general", {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { heading: "  Plan your trip  ", active: false },
    });
    assert.equal(patched.status, 200);
    assert.equal(patched.body.data.heading, "Plan your trip");
    assert.equal(patched.body.data.active, false);
    assert.equal(patched.body.data.submitLabel, "Send enquiry");
    assert.equal(fake.document("formSettings", "general").fields.length, 5);

    // Supplying `fields` replaces the list, so order, labels and rules update together.
    const reordered = await request("/api/crm/form-settings/general", {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: {
        fields: [...general.fields].reverse().map((field) => ({
          ...field,
          required: field.key === "email",
        })),
      },
    });
    assert.equal(reordered.status, 200);
    assert.equal(reordered.body.data.fields[0].key, "message");
    assert.equal(
      reordered.body.data.fields.find((field) => field.key === "email").required,
      true,
    );

    const emptyPatch = await request("/api/crm/form-settings/general", {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: {},
    });
    assert.equal(emptyPatch.status, 400);
    assert.equal(emptyPatch.body.error.code, "VALIDATION_ERROR");

    const invalidPatch = await request("/api/crm/form-settings/general", {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { fields: [{ key: "budget", label: "Budget", kind: "select", options: [] }] },
    });
    assert.equal(invalidPatch.status, 400);
    assert.equal(invalidPatch.body.error.code, "VALIDATION_ERROR");

    const unknownPatch = await request("/api/crm/form-settings/general", {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { createdAt: "2020-01-01T00:00:00.000Z" },
    });
    assert.equal(unknownPatch.status, 400);
    assert.equal(unknownPatch.body.error.details[0].path, "createdAt");

    const invalidId = await request("/api/crm/form-settings/Bad%20Id", { token: ADMIN_TOKEN });
    assert.equal(invalidId.status, 400);
    assert.equal(invalidId.body.error.code, "VALIDATION_ERROR");

    const missing = await request("/api/crm/form-settings/luxury", { token: ADMIN_TOKEN });
    assert.equal(missing.status, 404);
    assert.equal(missing.body.error.code, "NOT_FOUND");

    // Deleting forms is intentionally not exposed: deactivate them instead.
    const deleted = await request("/api/crm/form-settings/general", {
      method: "DELETE",
      token: ADMIN_TOKEN,
    });
    assert.equal(deleted.status, 404);
    assert.equal(fake.document("formSettings", "general").id, "general");
  });
});

test("public form settings expose only active forms without admin metadata", async () => {
  const seed = {
    ...createBaseSeed(),
    formSettings: {
      general: formSettingFixture(),
      corporate: corporateFormFixture({ active: false }),
    },
  };
  await withServer({ seed }, async ({ request }) => {
    const list = await request("/api/form-settings");
    assert.equal(list.status, 200);
    assert.deepEqual(
      list.body.data.map((form) => form.id),
      ["general"],
    );
    const published = list.body.data[0];
    assert.deepEqual(Object.keys(published).sort(), [
      "description",
      "fields",
      "heading",
      "id",
      "name",
      "popupDescription",
      "popupEnabled",
      "popupHeading",
      "submitLabel",
      "successMessage",
      "usedOn",
    ]);
    assert.equal("active" in published, false);
    assert.equal("createdAt" in published, false);
    assert.equal("updatedAt" in published, false);
    assert.deepEqual(
      published.fields.map((field) => field.key),
      ["name", "phone", "email", "budget", "message"],
    );

    const one = await request("/api/form-settings/general");
    assert.equal(one.status, 200);
    assert.equal(one.body.data.heading, "Tell us the dream. We'll draw the map.");

    const inactive = await request("/api/form-settings/corporate");
    assert.equal(inactive.status, 404);
    assert.equal(inactive.body.error.code, "NOT_FOUND");

    const missing = await request("/api/form-settings/luxury");
    assert.equal(missing.status, 404);

    const invalid = await request("/api/form-settings/Bad%20Id");
    assert.equal(invalid.status, 400);
    assert.equal(invalid.body.error.code, "VALIDATION_ERROR");

    // Public reads never need a Firebase token, and CRM reads still require one.
    const crmList = await request("/api/crm/form-settings");
    assert.equal(crmList.status, 401);
  });
});

test("public enquiry submission validates against the stored form configuration", async () => {
  const seed = {
    ...createBaseSeed(),
    formSettings: {
      general: formSettingFixture(),
      corporate: corporateFormFixture(),
    },
  };
  await withServer({ seed }, async ({ request, fake }) => {
    const submit = (body) => request("/api/enquiries", { method: "POST", token: VISITOR_TOKEN, body });

    // Contact has no dedicated form, so the general form applies.
    const generalOk = await submit({
      type: "Contact",
      name: "Ravi",
      phone: "9000000000",
      fields: [
        { label: "Budget per person", value: "Flexible" },
        { label: "Requirements", value: "March trip" },
      ],
    });
    assert.equal(generalOk.status, 201);
    assert.deepEqual(Object.keys(generalOk.body.data).sort(), ["id", "submittedAt"]);

    // Optional fields stay optional; the corporate form's required fields are enforced.
    const missingRequired = await submit({
      type: "Corporate",
      name: "Meera",
      phone: "9000000001",
      email: "meera@example.test",
    });
    assert.equal(missingRequired.status, 400);
    assert.equal(missingRequired.body.error.code, "VALIDATION_ERROR");
    const missingPaths = missingRequired.body.error.details.map((issue) => issue.path);
    assert.ok(missingPaths.includes("fields.company"), JSON.stringify(missingRequired.body));
    assert.ok(missingPaths.includes("fields.eventType"), JSON.stringify(missingRequired.body));
    assert.ok(
      missingRequired.body.error.details.some(
        (issue) => issue.message === "Company name is required.",
      ),
    );

    // Dropdown values must match the configured options.
    const badOption = await submit({
      type: "Corporate",
      name: "Meera",
      phone: "9000000001",
      email: "meera@example.test",
      fields: [
        { label: "Company name", value: "Ridgeway" },
        { label: "Event type", value: "Party" },
      ],
    });
    assert.equal(badOption.status, 400);
    assert.deepEqual(
      badOption.body.error.details.map((issue) => issue.path),
      ["fields.eventType"],
    );
    assert.equal(
      badOption.body.error.details[0].message,
      "Choose a valid option for Event type.",
    );

    // Unknown question/answer pairs are rejected instead of stored blindly.
    const unknownField = await submit({
      type: "Contact",
      name: "Ravi",
      phone: "9000000000",
      fields: [{ label: "Internal margin", value: "40%" }],
    });
    assert.equal(unknownField.status, 400);
    assert.equal(unknownField.body.error.details[0].path, "fields");
    assert.match(unknownField.body.error.details[0].message, /Internal margin/);

    // Internal workflow fields are still rejected by the base schema.
    const internal = await submit({
      type: "Contact",
      name: "Ravi",
      phone: "9000000000",
      status: "Converted",
    });
    assert.equal(internal.status, 400);
    assert.equal(internal.body.error.details[0].path, "status");

    // Required base fields cannot be relaxed by a form configuration.
    const missingPhone = await submit({ type: "Contact", name: "Ravi" });
    assert.equal(missingPhone.status, 400);

    const corporateOk = await submit({
      type: "Corporate",
      name: "Meera",
      phone: "9000000001",
      email: "meera@example.test",
      fields: [
        { label: "Company name", value: "Ridgeway" },
        { label: "Event type", value: "Conference" },
      ],
    });
    assert.equal(corporateOk.status, 201);
    assert.equal(fake.ids("enquiries").length, 2);
    const stored = fake.document("enquiries", corporateOk.body.data.id);
    assert.equal(stored.status, "New");
    assert.deepEqual(stored.notes, []);
    assert.deepEqual(stored.fields, [
      { label: "Company name", value: "Ridgeway" },
      { label: "Event type", value: "Conference" },
    ]);
  });
});

test("a custom destination satisfies a configured destination question without matching its options", async () => {
  const destinationForm = formSettingFixture({
    fields: [
      { key: "name", label: "Name", kind: "input", placeholder: "", help: "", required: true, options: [] },
      { key: "phone", label: "Phone", kind: "input", placeholder: "", help: "", required: true, options: [] },
      {
        key: "destination",
        label: "Destination",
        kind: "select",
        placeholder: "",
        help: "",
        required: true,
        options: ["Dubai", "Thailand"],
      },
    ],
  });
  const seed = { ...createBaseSeed(), formSettings: { general: destinationForm } };
  await withServer({ seed }, async ({ request, fake }) => {
    const submit = (body) => request("/api/enquiries", { method: "POST", token: VISITOR_TOKEN, body });

    const custom = await submit({
      type: "Contact",
      name: "Ravi",
      phone: "9000000000",
      customDestination: "Japan",
    });
    assert.equal(custom.status, 201, JSON.stringify(custom.body));
    const customStored = fake.document("enquiries", custom.body.data.id);
    assert.equal(customStored.customDestination, "Japan");
    assert.equal(customStored.destinationId, "");

    const listed = await submit({
      type: "Contact",
      name: "Ravi",
      phone: "9000000000",
      destinationId: "kashmir",
      fields: [{ label: "Destination", value: "Dubai" }],
    });
    assert.equal(listed.status, 201, JSON.stringify(listed.body));
    assert.equal(fake.document("enquiries", listed.body.data.id).destinationId, "kashmir");

    // Without a custom destination the configured option list still applies.
    const invalidOption = await submit({
      type: "Contact",
      name: "Ravi",
      phone: "9000000000",
      fields: [{ label: "Destination", value: "Japan" }],
    });
    assert.equal(invalidOption.status, 400);
    assert.equal(invalidOption.body.error.details[0].path, "fields.destination");

    // The required destination question is still enforced when nothing is chosen.
    const missingDestination = await submit({
      type: "Contact",
      name: "Ravi",
      phone: "9000000000",
    });
    assert.equal(missingDestination.status, 400);
    assert.equal(missingDestination.body.error.details[0].path, "fields.destination");
  });
});

test("inactive forms stop public submissions while unconfigured types keep the base contract", async () => {
  const seed = {
    ...createBaseSeed(),
    formSettings: {
      general: formSettingFixture({ active: false }),
      corporate: corporateFormFixture(),
    },
  };
  await withServer({ seed }, async ({ request, fake }) => {
    const rejected = await request("/api/enquiries", {
      method: "POST", token: VISITOR_TOKEN,
      body: { type: "Contact", name: "Ravi", phone: "9000000000" },
    });
    assert.equal(rejected.status, 400);
    assert.equal(rejected.body.error.code, "VALIDATION_ERROR");
    assert.deepEqual(rejected.body.error.details, [
      { path: "type", message: "The General enquiry form is not accepting submissions." },
    ]);

    // Types with an active dedicated form still work while the fallback is inactive.
    const corporateOk = await request("/api/enquiries", {
      method: "POST", token: VISITOR_TOKEN,
      body: {
        type: "Corporate",
        name: "Meera",
        phone: "9000000001",
        email: "meera@example.test",
        fields: [
          { label: "Company name", value: "Ridgeway" },
          { label: "Event type", value: "Meeting" },
        ],
      },
    });
    assert.equal(corporateOk.status, 201);

    // Admins can still record enquiries by hand for an inactive form.
    const manual = await request("/api/crm/enquiries", {
      method: "POST",
      token: ADMIN_TOKEN,
      body: { type: "Contact", name: "Walk In", phone: "9811111111" },
    });
    assert.equal(manual.status, 201);
    assert.equal(fake.ids("enquiries").length, 2);
  });

  // With no form settings stored at all, the Phase 6 public contract is unchanged.
  await withServer({}, async ({ request }) => {
    const unconfigured = await request("/api/enquiries", {
      method: "POST", token: VISITOR_TOKEN,
      body: { type: "Corporate", name: "Meera", phone: "9000000001" },
    });
    assert.equal(unconfigured.status, 201);
  });
});

// ---------------------------------------------------------------------------
// Phase 8: reviews
// ---------------------------------------------------------------------------

function reviewFixture(overrides = {}) {
  return {
    id: "rev-1",
    name: "Aarav Mehta",
    rating: 5,
    title: "Kashmir, beyond the postcards",
    text: "Dal Lake at sunrise and a houseboat that felt like home.",
    destinationId: "kashmir",
    images: ["kashmir"],
    status: "published",
    featured: true,
    createdAt: "2026-01-15T10:00:00.000Z",
    updatedAt: "2026-01-15T10:00:00.000Z",
    ...overrides,
  };
}

test("CRM review CRUD moderates submissions and validates body and references", async () => {
  await withServer({}, async ({ request, fake }) => {
    const anonymous = await request("/api/crm/reviews");
    assert.equal(anonymous.status, 401);
    const forbidden = await request("/api/crm/reviews", { token: "user-token" });
    assert.equal(forbidden.status, 403);

    const empty = await request("/api/crm/reviews", { token: ADMIN_TOKEN });
    assert.equal(empty.status, 200);
    assert.deepEqual(empty.body.data, []);

    const payload = {
      name: "  Aarav Mehta  ",
      rating: 5,
      title: "Kashmir, beyond the postcards",
      text: "Dal Lake at sunrise and a houseboat that felt like home.",
      destinationId: "kashmir",
      images: ["kashmir", "hero"],
      featured: true,
    };
    const created = await request("/api/crm/reviews", {
      method: "POST",
      token: ADMIN_TOKEN,
      body: payload,
    });
    assert.equal(created.status, 201);
    const review = created.body.data;
    assert.match(review.id, /^rev-[0-9a-f-]{36}$/);
    assert.equal(review.name, "Aarav Mehta");
    assert.equal(review.status, "pending");
    assert.equal(review.featured, true);
    assert.deepEqual(review.images, ["kashmir", "hero"]);
    assert.equal(typeof review.createdAt, "string");
    assert.equal(typeof review.updatedAt, "string");
    const stored = fake.document("reviews", review.id);
    assert.equal(stored.rating, 5);
    assert.equal(stored.destinationId, "kashmir");

    // Optional fields fall back to documented defaults.
    const minimal = await request("/api/crm/reviews", {
      method: "POST",
      token: ADMIN_TOKEN,
      body: {
        name: "Diya Sharma",
        rating: 4,
        title: "Maldives in monsoon",
        text: "Short showers, warm seas, wonderful staff.",
        destinationId: "maldives",
      },
    });
    assert.equal(minimal.status, 201);
    assert.equal(minimal.body.data.status, "pending");
    assert.equal(minimal.body.data.featured, false);
    assert.deepEqual(minimal.body.data.images, []);

    // Invalid bodies are rejected before any write happens.
    const writesBefore = fake.counts.writes;
    const invalidBodies = [
      [{ ...payload, rating: 0 }, "rating"],
      [{ ...payload, rating: 6 }, "rating"],
      [{ ...payload, rating: 4.5 }, "rating"],
      [{ ...payload, rating: "5" }, "rating"],
      [{ ...payload, name: "   " }, "name"],
      [{ ...payload, title: "" }, "title"],
      [{ ...payload, text: "x".repeat(4001) }, "text"],
      [{ ...payload, destinationId: "not-real" }, "destinationId"],
      [{ ...payload, destinationId: "Bad Slug" }, "destinationId"],
      [{ ...payload, images: ["missing-media"] }, "images.0"],
      [{ ...payload, images: ["../escape"] }, "images.0"],
      [{ ...payload, status: "archived" }, "status"],
      [{ ...payload, featured: "yes" }, "featured"],
    ];
    for (const [body, path] of invalidBodies) {
      const response = await request("/api/crm/reviews", {
        method: "POST",
        token: ADMIN_TOKEN,
        body,
      });
      assert.equal(response.status, 400, path);
      assert.equal(response.body.error.code, "VALIDATION_ERROR", path);
      assert.ok(
        response.body.error.details.some((issue) => issue.path === path),
        `expected an issue at ${path}: ${JSON.stringify(response.body.error.details)}`,
      );
    }
    const unknownField = await request("/api/crm/reviews", {
      method: "POST",
      token: ADMIN_TOKEN,
      body: { ...payload, id: "rev-custom" },
    });
    assert.equal(unknownField.status, 400);
    assert.equal(unknownField.body.error.details[0].path, "id");
    assert.equal(fake.counts.writes, writesBefore);

    // Moderation: publish, unfeature and edit in one patch.
    const published = await request(`/api/crm/reviews/${review.id}`, {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { status: "published", featured: false, rating: 4 },
    });
    assert.equal(published.status, 200);
    assert.equal(published.body.data.status, "published");
    assert.equal(published.body.data.featured, false);
    assert.equal(published.body.data.rating, 4);
    assert.equal(published.body.data.createdAt, review.createdAt);
    assert.equal(published.body.data.name, "Aarav Mehta");

    const invalidPatch = await request(`/api/crm/reviews/${review.id}`, {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { status: "archived" },
    });
    assert.equal(invalidPatch.status, 400);
    assert.equal(invalidPatch.body.error.code, "VALIDATION_ERROR");

    const emptyPatch = await request(`/api/crm/reviews/${review.id}`, {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: {},
    });
    assert.equal(emptyPatch.status, 400);

    const unknownPatch = await request(`/api/crm/reviews/${review.id}`, {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { createdAt: "2020-01-01T00:00:00.000Z" },
    });
    assert.equal(unknownPatch.status, 400);
    assert.equal(unknownPatch.body.error.details[0].path, "createdAt");

    const danglingPatch = await request(`/api/crm/reviews/${review.id}`, {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { destinationId: "not-real" },
    });
    assert.equal(danglingPatch.status, 400);
    assert.equal(danglingPatch.body.error.details[0].path, "destinationId");

    const invalidId = await request("/api/crm/reviews/Bad%20Id", { token: ADMIN_TOKEN });
    assert.equal(invalidId.status, 400);

    const missing = await request("/api/crm/reviews/rev-missing", {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { status: "rejected" },
    });
    assert.equal(missing.status, 404);
    assert.equal(missing.body.error.code, "NOT_FOUND");

    const fetched = await request(`/api/crm/reviews/${review.id}`, { token: ADMIN_TOKEN });
    assert.equal(fetched.status, 200);
    assert.equal(fetched.body.data.rating, 4);

    // Rejected reviews stay visible to the CRM but disappear from the website.
    const rejected = await request(`/api/crm/reviews/${review.id}`, {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { status: "rejected" },
    });
    assert.equal(rejected.body.data.status, "rejected");
    assert.equal((await request(`/api/reviews/${review.id}`)).status, 404);

    const deleted = await request(`/api/crm/reviews/${review.id}`, {
      method: "DELETE",
      token: ADMIN_TOKEN,
    });
    assert.equal(deleted.status, 200);
    assert.equal(deleted.body.data.id, review.id);
    assert.equal(fake.document("reviews", review.id), undefined);
    assert.equal(
      (
        await request(`/api/crm/reviews/${review.id}`, {
          method: "DELETE",
          token: ADMIN_TOKEN,
        })
      ).status,
      404,
    );
  });
});









test("public reviews expose published content only, newest first", async () => {
  const seed = {
    ...createBaseSeed(),
    reviews: {
      publishedOld: reviewFixture({
        id: "publishedOld",
        createdAt: "2025-11-02T09:00:00.000Z",
        featured: false,
      }),
      publishedNew: reviewFixture({
        id: "publishedNew",
        name: "Ishita Rao",
        destinationId: "maldives",
        images: [],
        createdAt: "2026-02-10T09:00:00.000Z",
      }),
      pendingOne: reviewFixture({
        id: "pendingOne",
        status: "pending",
        createdAt: "2026-03-01T09:00:00.000Z",
      }),
      rejectedOne: reviewFixture({
        id: "rejectedOne",
        status: "rejected",
        createdAt: "2026-03-02T09:00:00.000Z",
      }),
    },
  };
  await withServer({ seed }, async ({ request }) => {
    const list = await request("/api/reviews");
    assert.equal(list.status, 200);
    assert.deepEqual(
      list.body.data.map((review) => review.id),
      ["publishedNew", "publishedOld"],
    );
    assert.deepEqual(list.body.data[0], {
      id: "publishedNew",
      name: "Ishita Rao",
      rating: 5,
      title: "Kashmir, beyond the postcards",
      text: "Dal Lake at sunrise and a houseboat that felt like home.",
      destinationId: "maldives",
      images: [],
      status: "published",
      featured: true,
      createdAt: "2026-02-10T09:00:00.000Z",
    });

    const one = await request("/api/reviews/publishedOld");
    assert.equal(one.status, 200);
    assert.equal(one.body.data.id, "publishedOld");

    const pending = await request("/api/reviews/pendingOne");
    assert.equal(pending.status, 404);
    assert.equal(pending.body.error.code, "NOT_FOUND");
    assert.equal((await request("/api/reviews/rejectedOne")).status, 404);
    assert.equal((await request("/api/reviews/rev-missing")).status, 404);
    assert.equal((await request("/api/reviews/Bad%20Id")).status, 400);

    // The CRM still sees every moderation state.
    const crmList = await request("/api/crm/reviews", { token: ADMIN_TOKEN });
    assert.equal(crmList.status, 200);
    assert.deepEqual(
      crmList.body.data.map((review) => review.id),
      ["rejectedOne", "pendingOne", "publishedNew", "publishedOld"],
    );
  });
});

// ---------------------------------------------------------------------------
// Phase 8: public review submission workflow
// (Website form -> POST /api/reviews -> CRM moderation -> public reads)
// ---------------------------------------------------------------------------

function publicReviewBody(overrides = {}) {
  return {
    name: "  Sneha Patil  ",
    rating: 4,
    title: "Kashmir, planned to the minute",
    text: "Dal Lake at sunrise and a houseboat that felt like home.",
    destinationId: "kashmir",
    ...overrides,
  };
}

test("public review submission stores reviews as pending and publishes only after CRM approval", async () => {
  await withServer({}, async ({ request, fake }) => {
    const created = await request("/api/reviews", { method: "POST", token: VISITOR_TOKEN, body: publicReviewBody() });
    assert.equal(created.status, 201);
    assert.equal(created.body.success, true);

    // The public caller only receives a receipt, never moderation or server fields.
    assert.deepEqual(Object.keys(created.body.data).sort(), ["createdAt", "id", "status"]);
    assert.match(created.body.data.id, /^rev-[0-9a-f-]{36}$/);
    assert.equal(created.body.data.status, "pending");

    const id = created.body.data.id;
    const stored = fake.document("reviews", id);
    assert.equal(stored.id, id);
    assert.equal(stored.name, "Sneha Patil");
    assert.equal(stored.rating, 4);
    assert.equal(stored.title, "Kashmir, planned to the minute");
    assert.equal(stored.text, "Dal Lake at sunrise and a houseboat that felt like home.");
    assert.equal(stored.destinationId, "kashmir");
    assert.deepEqual(stored.images, []);
    // Moderation is server-owned: a visitor never publishes or features a review.
    assert.equal(stored.status, "pending");
    assert.equal(stored.featured, false);
    assert.equal(stored.createdAt, created.body.data.createdAt);
    assert.equal(typeof stored.updatedAt, "string");

    // Pending reviews stay invisible on the website ...
    assert.deepEqual((await request("/api/reviews")).body.data, []);
    assert.equal((await request(`/api/reviews/${id}`)).status, 404);

    // ... but appear in the CRM as pending for moderation.
    const crmPending = await request("/api/crm/reviews", { token: ADMIN_TOKEN });
    assert.equal(crmPending.status, 200);
    assert.deepEqual(
      crmPending.body.data.map((review) => [review.id, review.status, review.featured]),
      [[id, "pending", false]],
    );

    // Approving it in the CRM publishes it to the website.
    const approved = await request(`/api/crm/reviews/${id}`, {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { status: "published" },
    });
    assert.equal(approved.status, 200);
    assert.equal(approved.body.data.status, "published");
    assert.deepEqual(
      (await request("/api/reviews")).body.data.map((review) => review.id),
      [id],
    );
    assert.equal((await request(`/api/reviews/${id}`)).status, 200);

    // Rejecting a second submission keeps that one hidden from the website.
    const second = await request("/api/reviews", {
      method: "POST", token: VISITOR_TOKEN,
      body: publicReviewBody({ name: "Imran Shaikh", title: "Good, with a hiccup" }),
    });
    assert.equal(second.status, 201);
    const secondId = second.body.data.id;
    const rejected = await request(`/api/crm/reviews/${secondId}`, {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { status: "rejected" },
    });
    assert.equal(rejected.status, 200);
    assert.equal(rejected.body.data.status, "rejected");
    assert.deepEqual(
      (await request("/api/reviews")).body.data.map((review) => review.id),
      [id],
    );
    assert.equal((await request(`/api/reviews/${secondId}`)).status, 404);

    // The CRM keeps both moderation states visible.
    const crmAfter = await request("/api/crm/reviews", { token: ADMIN_TOKEN });
    assert.deepEqual(
      crmAfter.body.data.map((review) => review.status).sort(),
      ["published", "rejected"],
    );
  });
});

test("public review submission rejects moderation fields, invalid input and unknown references", async () => {
  // The write route is rate limited per client IP, so every group below runs against
  // a fresh app with its own limit window.
  const submit = async (body) => {
    let response;
    await withServer({}, async ({ request, fake }) => {
      response = await request("/api/reviews", { method: "POST", token: VISITOR_TOKEN, body });
      // Nothing a rejected submission sends may be written.
      assert.equal(fake.counts.writes, 0, JSON.stringify(body).slice(0, 80));
      assert.deepEqual(fake.ids("reviews"), []);
    });
    return response;
  };

  // A visitor can never publish, feature or re-identify their own review.
  const injectedStatus = await submit({ ...publicReviewBody(), status: "published" });
  assert.equal(injectedStatus.status, 400);
  assert.equal(injectedStatus.body.error.code, "VALIDATION_ERROR");
  assert.deepEqual(injectedStatus.body.error.details, [
    { path: "status", message: 'Unrecognized field "status".' },
  ]);
  assert.equal((await submit({ ...publicReviewBody(), featured: true })).body.error.details[0].path, "featured");
  assert.equal((await submit({ ...publicReviewBody(), id: "rev-custom" })).body.error.details[0].path, "id");
  assert.equal(
    (await submit({ ...publicReviewBody(), createdAt: "2020-01-01T00:00:00.000Z" })).body.error
      .details[0].path,
    "createdAt",
  );

  // Required fields and their bounds are validated with the shared review schema.
  const missing = await submit({ destinationId: "kashmir" });
  assert.equal(missing.status, 400);
  assert.deepEqual(
    missing.body.error.details.map((issue) => issue.path).sort(),
    ["name", "rating", "text", "title"],
  );

  const invalidBodies = [
    [{ ...publicReviewBody(), rating: 0 }, "rating"],
    [{ ...publicReviewBody(), rating: 6 }, "rating"],
    [{ ...publicReviewBody(), rating: 4.5 }, "rating"],
    [{ ...publicReviewBody(), rating: "5" }, "rating"],
    [{ ...publicReviewBody(), name: "   " }, "name"],
    [{ ...publicReviewBody(), title: "" }, "title"],
    [{ ...publicReviewBody(), text: "   " }, "text"],
    [{ ...publicReviewBody(), text: "x".repeat(4001) }, "text"],
    [{ ...publicReviewBody(), destinationId: "Bad Slug" }, "destinationId"],
    [{ ...publicReviewBody(), images: [123] }, "images.0"],
    [{ ...publicReviewBody(), images: ["../escape"] }, "images.0"],
    [{ ...publicReviewBody(), images: new Array(9).fill("reviews-photo") }, "images"],
  ];
  for (const [body, path] of invalidBodies) {
    const response = await submit(body);
    assert.equal(response.status, 400, path);
    assert.equal(response.body.error.code, "VALIDATION_ERROR", path);
    assert.ok(
      response.body.error.details.some((issue) => issue.path === path),
      `expected an issue at ${path}: ${JSON.stringify(response.body.error.details)}`,
    );
  }

  // References are checked against Firestore before anything is stored.
  const unknownDestination = await submit({ ...publicReviewBody(), destinationId: "not-real" });
  assert.equal(unknownDestination.status, 400);
  assert.equal(unknownDestination.body.error.message, "Review validation failed.");
  assert.deepEqual(unknownDestination.body.error.details, [
    { path: "destinationId", message: 'Destination "not-real" does not exist.' },
  ]);

  // Photos must be review photos uploaded through the public upload route: site
  // artwork and unknown keys are both refused.
  for (const key of ["kashmir", "reviews-missing-key"]) {
    const foreignPhoto = await submit({ ...publicReviewBody(), images: [key] });
    assert.equal(foreignPhoto.status, 400, key);
    assert.equal(foreignPhoto.body.error.code, "VALIDATION_ERROR", key);
    assert.deepEqual(foreignPhoto.body.error.details, [
      {
        path: "images.0",
        message: "Review photos must be uploaded through the review photo upload first.",
      },
    ]);
  }
});

test("public review submissions accept a custom destination without creating a destination record", async () => {
  await withServer({}, async ({ request, fake }) => {
    const submit = (body) => request("/api/reviews", { method: "POST", token: VISITOR_TOKEN, body });
    const { destinationId: _listed, ...reviewWithoutDestination } = publicReviewBody();
    const destinationsBefore = fake.ids("destinations");

    const created = await submit({
      ...reviewWithoutDestination,
      customDestination: "  Japan  ",
    });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    // The public caller still receives only its receipt.
    assert.deepEqual(Object.keys(created.body.data).sort(), ["createdAt", "id", "status"]);

    const id = created.body.data.id;
    const stored = fake.document("reviews", id);
    assert.equal(stored.customDestination, "Japan");
    // A custom destination is never stored as a destination slug or id.
    assert.equal(stored.destinationId, "");
    assert.equal(stored.status, "pending");
    // No destination record is invented for the traveller's text.
    assert.deepEqual(fake.ids("destinations"), destinationsBefore);

    const crmPending = await request("/api/crm/reviews", { token: ADMIN_TOKEN });
    assert.equal(crmPending.status, 200);
    assert.equal(crmPending.body.data[0].customDestination, "Japan");

    // Approving keeps the custom destination and publishes it to the website.
    const approved = await request(`/api/crm/reviews/${id}`, {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { status: "published" },
    });
    assert.equal(approved.status, 200);
    assert.equal(approved.body.data.customDestination, "Japan");
    const publicList = await request("/api/reviews");
    assert.equal(publicList.status, 200);
    assert.equal(publicList.body.data[0].id, id);
    assert.equal(publicList.body.data[0].customDestination, "Japan");
    assert.equal(publicList.body.data[0].destinationId, "");

    // Blank, over-long, ambiguous and missing destination choices are rejected.
    const blank = await submit({ ...reviewWithoutDestination, customDestination: "   " });
    assert.equal(blank.status, 400);
    assert.equal(blank.body.error.details[0].path, "customDestination");
    assert.equal(blank.body.error.details[0].message, "Enter your destination.");

    const tooLong = await submit({
      ...reviewWithoutDestination,
      customDestination: "x".repeat(121),
    });
    assert.equal(tooLong.status, 400);
    assert.equal(tooLong.body.error.details[0].path, "customDestination");

    const conflicting = await submit({
      ...publicReviewBody(),
      customDestination: "Japan",
    });
    assert.equal(conflicting.status, 400);
    assert.equal(conflicting.body.error.details[0].path, "customDestination");

    const missing = await submit(reviewWithoutDestination);
    assert.equal(missing.status, 400);
    assert.equal(missing.body.error.details[0].path, "destinationId");

    // A CRM edit cannot create an ambiguous destination pair either.
    const conflictPatch = await request(`/api/crm/reviews/${id}`, {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { destinationId: "kashmir" },
    });
    assert.equal(conflictPatch.status, 400);
    assert.equal(conflictPatch.body.error.code, "VALIDATION_ERROR");
    assert.equal(conflictPatch.body.error.details[0].path, "customDestination");

    // Switching to a listed destination clears the custom one in a single edit.
    const switched = await request(`/api/crm/reviews/${id}`, {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { destinationId: "kashmir", customDestination: "" },
    });
    assert.equal(switched.status, 200);
    assert.equal(switched.body.data.destinationId, "kashmir");
    assert.equal(switched.body.data.customDestination, "");

    // Records stored before customDestination existed still load and publish.
    const legacy = fake.document("reviews", id);
    legacy.destinationId = "maldives";
    delete legacy.customDestination;
    await fake.db.collection("reviews").doc(id).set(legacy);
    const legacyList = await request("/api/reviews");
    assert.equal(legacyList.status, 200);
    assert.equal(legacyList.body.data[0].id, id);
    assert.equal(legacyList.body.data[0].destinationId, "maldives");
  });
});

test("public review photos upload to R2 under the reviews folder and attach to a review", async () => {
  const storage = createFakeMediaStorage();
  await withServer({ mediaStorage: storage }, async ({ request, fake }) => {
    const upload = (query, options = {}) =>
      request(`/api/reviews/images?${query}`, {
        method: "POST", token: VISITOR_TOKEN,
        headers: { "Content-Type": "image/png" },
        body: PNG_BYTES,
        ...options,
      });

    const uploaded = await upload("filename=Beach%20Day.PNG");
    assert.equal(uploaded.status, 201);
    // The public caller receives the media key only; the folder, media key and R2
    // object key are all generated by the server.
    assert.deepEqual(Object.keys(uploaded.body.data).sort(), ["key", "url"]);
    assert.match(uploaded.body.data.key, /^reviews-beach-day-[a-f0-9]{8}$/);

    const media = fake.document("media", uploaded.body.data.key);
    assert.equal(media.kind, "image");
    assert.equal(media.folder, "reviews");
    assert.match(media.objectKey, /^media\/images\/reviews\/[a-f0-9-]+-beach-day\.png$/);
    assert.equal(media.contentType, "image/png");
    assert.equal(media.published, true);
    assert.equal(uploaded.body.data.url, `${PUBLIC_BASE_URL}${media.objectKey}`);
    const storedObject = storage.objects.get(media.objectKey);
    assert.ok(storedObject);
    assert.deepEqual([...storedObject.bytes], [...PNG_BYTES]);

    // The uploaded photo is a normal media record, so the website can resolve it.
    const publicMedia = await request(`/api/media/${uploaded.body.data.key}`);
    assert.equal(publicMedia.status, 200);
    assert.equal(publicMedia.body.data.url, uploaded.body.data.url);

    // A review may reference the uploaded key; it stays pending until approved.
    const created = await request("/api/reviews", {
      method: "POST", token: VISITOR_TOKEN,
      body: publicReviewBody({ images: [uploaded.body.data.key] }),
    });
    assert.equal(created.status, 201);
    assert.deepEqual(fake.document("reviews", created.body.data.id).images, [
      uploaded.body.data.key,
    ]);
    assert.deepEqual((await request("/api/reviews")).body.data, []);

    await request(`/api/crm/reviews/${created.body.data.id}`, {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { status: "published" },
    });
    const published = await request("/api/reviews");
    assert.deepEqual(
      published.body.data.map((review) => review.images),
      [[uploaded.body.data.key]],
    );

    // Bytes, extension and content type are all validated before anything reaches R2.
    const badMime = await upload("filename=a.png", { headers: { "Content-Type": "image/svg+xml" } });
    assert.equal(badMime.status, 400);
    const mismatchedExtension = await upload("filename=a.jpg");
    assert.equal(mismatchedExtension.status, 400);
    assert.equal(mismatchedExtension.body.error.details[0].path, "filename");
    const missingFilename = await upload("");
    assert.equal(missingFilename.status, 400);
    assert.equal(missingFilename.body.error.details[0].path, "filename");
    const disguised = await upload("filename=a.png", {
      body: new TextEncoder().encode("<script>alert(1)</script>"),
    });
    assert.equal(disguised.status, 400);
    assert.equal(disguised.body.error.details[0].path, "file");
    assert.equal(storage.calls.puts, 1);
  });

  // Without R2 configured the upload is refused with a clear service error.
  await withServer({}, async ({ request }) => {
    const unavailable = await request("/api/reviews/images?filename=a.png", {
      method: "POST",
      token: VISITOR_TOKEN,
      headers: { "Content-Type": "image/png" },
      body: PNG_BYTES,
    });
    assert.equal(unavailable.status, 503);
    assert.equal(unavailable.body.error.code, "SERVICE_UNAVAILABLE");
  });
});

test("public review endpoint rejects malformed JSON and oversized bodies", async () => {
  await withServer({}, async ({ request, fake }) => {
    const malformed = await request("/api/reviews", {
      method: "POST", token: VISITOR_TOKEN,
      body: "{not-json",
    });
    assert.equal(malformed.status, 400);
    assert.equal(malformed.body.success, false);
    assert.equal(malformed.body.error.code, "BAD_REQUEST");
    assert.equal(malformed.body.error.message, "Request body must be valid JSON.");

    const oversized = await request("/api/reviews", {
      method: "POST", token: VISITOR_TOKEN,
      body: publicReviewBody({ text: "x".repeat(20000) }),
    });
    assert.equal(oversized.status, 413);
    assert.equal(oversized.body.success, false);
    assert.equal(oversized.body.error.code, "BAD_REQUEST");
    assert.equal(oversized.body.error.message, "Request body is too large.");

    assert.equal(fake.counts.writes, 0);
  });
});

test("public review endpoint rate limits submission floods", async () => {
  await withServer({}, async ({ request, fake }) => {
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      const allowed = await request("/api/reviews", { method: "POST", token: VISITOR_TOKEN, body: publicReviewBody() });
      assert.equal(allowed.status, 201, `submission ${attempt}`);
    }

    const limited = await request("/api/reviews", { method: "POST", token: VISITOR_TOKEN, body: publicReviewBody() });
    assert.equal(limited.status, 429);
    assert.equal(limited.body.success, false);
    assert.equal(limited.body.error.code, "RATE_LIMITED");
    assert.ok(Number(limited.headers.get("retry-after")) >= 1);
    assert.equal(fake.ids("reviews").length, 5);
  });
});



test("reviews protect referenced destinations and media from deletion", async () => {
  const base = createBaseSeed();
  const seed = {
    ...base,
    media: {
      ...base.media,
      "traveller-photo": {
        key: "traveller-photo",
        sourcePath: "src/assets/img/traveller.jpg",
        objectKey: "media/site/traveller-photo/traveller.jpg",
        url: null,
      },
    },
    reviews: {
      maldivesReview: reviewFixture({
        id: "maldivesReview",
        destinationId: "maldives",
        images: ["traveller-photo"],
      }),
    },
  };
  await withServer({ seed }, async ({ request, fake }) => {
    // Maldives has no packages but is still referenced by a review.
    const blockedDestination = await request("/api/crm/destinations/maldives", {
      method: "DELETE",
      token: ADMIN_TOKEN,
    });
    assert.equal(blockedDestination.status, 409);
    assert.equal(blockedDestination.body.error.code, "CONFLICT");
    assert.deepEqual(blockedDestination.body.error.details, {
      reviews: ["reviews/maldivesReview"],
    });
    assert.ok(fake.document("destinations", "maldives"));

    const blockedMedia = await request("/api/crm/media/traveller-photo", {
      method: "DELETE",
      token: ADMIN_TOKEN,
    });
    assert.equal(blockedMedia.status, 409);
    assert.equal(blockedMedia.body.error.code, "CONFLICT");
    assert.deepEqual(blockedMedia.body.error.details, {
      usages: ["reviews/maldivesReview (image)"],
    });
    assert.ok(fake.document("media", "traveller-photo"));

    // Once the review is gone both deletes succeed.
    assert.equal(
      (
        await request("/api/crm/reviews/maldivesReview", {
          method: "DELETE",
          token: ADMIN_TOKEN,
        })
      ).status,
      200,
    );
    const deletedMedia = await request("/api/crm/media/traveller-photo", {
      method: "DELETE",
      token: ADMIN_TOKEN,
    });
    assert.equal(deletedMedia.status, 200);
    const deletedDestination = await request("/api/crm/destinations/maldives", {
      method: "DELETE",
      token: ADMIN_TOKEN,
    });
    assert.equal(deletedDestination.status, 200);
  });
});

// ---------------------------------------------------------------------------
// Phase 9: sales
// ---------------------------------------------------------------------------

function saleFixture(overrides = {}) {
  return {
    id: "sale-1",
    customerName: "Aarav Mehta",
    phone: "+91 90000 00001",
    packageId: "kashmir-paradise-escape",
    travelDate: "2027-01-12",
    travellers: 4,
    saleAmount: 120000,
    advanceAmount: 30000,
    remainingAmount: 90000,
    saleDate: "2026-12-07",
    source: "Website enquiry",
    notes: "Deposit collected.",
    paymentStatus: "Partially Paid",
    createdAt: "2026-12-07T10:00:00.000Z",
    updatedAt: "2026-12-07T10:00:00.000Z",
    ...overrides,
  };
}

test("CRM sale CRUD derives balances and validates amounts, dates and references", async () => {
  await withServer({}, async ({ request, fake }) => {
    const anonymous = await request("/api/crm/sales");
    assert.equal(anonymous.status, 401);
    const forbidden = await request("/api/crm/sales", { token: "user-token" });
    assert.equal(forbidden.status, 403);

    // Sales are internal business records: there is no public API.
    assert.equal((await request("/api/sales")).status, 404);

    const empty = await request("/api/crm/sales", { token: ADMIN_TOKEN });
    assert.equal(empty.status, 200);
    assert.deepEqual(empty.body.data, []);

    const payload = {
      customerName: "  Aarav Mehta  ",
      phone: "+91 90000 00001",
      packageId: "kashmir-paradise-escape",
      travelDate: "2027-01-12",
      travellers: 4,
      saleAmount: 120000,
      advanceAmount: 30000,
      saleDate: "2026-12-07",
      source: "Website enquiry",
      notes: "Deposit collected.",
    };
    const created = await request("/api/crm/sales", {
      method: "POST",
      token: ADMIN_TOKEN,
      body: payload,
    });
    assert.equal(created.status, 201);
    const sale = created.body.data;
    assert.match(sale.id, /^sale-[0-9a-f-]{36}$/);
    assert.equal(sale.customerName, "Aarav Mehta");
    assert.equal(sale.remainingAmount, 90000);
    assert.equal(sale.paymentStatus, "Partially Paid");
    assert.equal(typeof sale.createdAt, "string");
    assert.equal(typeof sale.updatedAt, "string");
    const stored = fake.document("sales", sale.id);
    assert.equal(stored.remainingAmount, 90000);
    assert.equal(stored.packageId, "kashmir-paradise-escape");

    // Optional fields fall back to documented defaults; nothing paid yet.
    const minimal = await request("/api/crm/sales", {
      method: "POST",
      token: ADMIN_TOKEN,
      body: {
        customerName: "Diya Sharma",
        phone: "9000000002",
        packageId: "dubai-draft-package",
        travelDate: "2027-03-04",
        saleAmount: 45000,
        saleDate: "2026-12-08",
      },
    });
    assert.equal(minimal.status, 201);
    assert.equal(minimal.body.data.travellers, 1);
    assert.equal(minimal.body.data.advanceAmount, 0);
    assert.equal(minimal.body.data.remainingAmount, 45000);
    assert.equal(minimal.body.data.paymentStatus, "Pending");
    assert.equal(minimal.body.data.source, "");
    assert.equal(minimal.body.data.notes, "");

    // An advance covering the full total marks the sale Paid.
    const paid = await request("/api/crm/sales", {
      method: "POST",
      token: ADMIN_TOKEN,
      body: { ...payload, saleAmount: 50000, advanceAmount: 50000 },
    });
    assert.equal(paid.status, 201);
    assert.equal(paid.body.data.remainingAmount, 0);
    assert.equal(paid.body.data.paymentStatus, "Paid");

    // Invalid bodies are rejected before any write happens.
    const writesBefore = fake.counts.writes;
    const invalidBodies = [
      [{ ...payload, customerName: "   " }, "customerName"],
      [{ ...payload, phone: "call me" }, "phone"],
      [{ ...payload, phone: "123" }, "phone"],
      [{ ...payload, packageId: "not-a-package" }, "packageId"],
      [{ ...payload, packageId: "Bad Slug" }, "packageId"],
      [{ ...payload, travelDate: "" }, "travelDate"],
      [{ ...payload, travelDate: "12-01-2027" }, "travelDate"],
      [{ ...payload, travelDate: "2027-02-31" }, "travelDate"],
      [{ ...payload, saleDate: "2026-13-01" }, "saleDate"],
      [{ ...payload, travellers: 0 }, "travellers"],
      [{ ...payload, travellers: 101 }, "travellers"],
      [{ ...payload, travellers: 2.5 }, "travellers"],
      [{ ...payload, travellers: "4" }, "travellers"],
      [{ ...payload, saleAmount: 0 }, "saleAmount"],
      [{ ...payload, saleAmount: 1500.5 }, "saleAmount"],
      [{ ...payload, advanceAmount: -1 }, "advanceAmount"],
      [{ ...payload, advanceAmount: 120001 }, "advanceAmount"],
      [{ ...payload, notes: "x".repeat(2001) }, "notes"],
    ];
    for (const [body, path] of invalidBodies) {
      const response = await request("/api/crm/sales", {
        method: "POST",
        token: ADMIN_TOKEN,
        body,
      });
      assert.equal(response.status, 400, path);
      assert.equal(response.body.error.code, "VALIDATION_ERROR", path);
      assert.ok(
        response.body.error.details.some((issue) => issue.path === path),
        `expected an issue at ${path}: ${JSON.stringify(response.body.error.details)}`,
      );
    }

    // Server-owned and derived fields are rejected, never trusted.
    for (const [body, path] of [
      [{ ...payload, id: "sale-custom" }, "id"],
      [{ ...payload, remainingAmount: 1 }, "remainingAmount"],
      [{ ...payload, paymentStatus: "Paid" }, "paymentStatus"],
      [{ ...payload, createdAt: "2026-01-01T00:00:00.000Z" }, "createdAt"],
    ]) {
      const response = await request("/api/crm/sales", {
        method: "POST",
        token: ADMIN_TOKEN,
        body,
      });
      assert.equal(response.status, 400, path);
      assert.ok(
        response.body.error.details.some((issue) => issue.path === path),
        `expected an issue at ${path}: ${JSON.stringify(response.body.error.details)}`,
      );
    }
    assert.equal(fake.counts.writes, writesBefore);

    // Paying the balance in full flips the derived status.
    const settled = await request(`/api/crm/sales/${sale.id}`, {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { advanceAmount: 120000 },
    });
    assert.equal(settled.status, 200);
    assert.equal(settled.body.data.advanceAmount, 120000);
    assert.equal(settled.body.data.remainingAmount, 0);
    assert.equal(settled.body.data.paymentStatus, "Paid");
    assert.equal(settled.body.data.createdAt, sale.createdAt);
    assert.equal(settled.body.data.customerName, "Aarav Mehta");

    // Editing details recomputes the balance from the stored amounts.
    const edited = await request(`/api/crm/sales/${sale.id}`, {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { customerName: "  Aarav Mehta Jr  ", travellers: 6, saleAmount: 150000 },
    });
    assert.equal(edited.status, 200);
    assert.equal(edited.body.data.customerName, "Aarav Mehta Jr");
    assert.equal(edited.body.data.travellers, 6);
    assert.equal(edited.body.data.remainingAmount, 30000);
    assert.equal(edited.body.data.paymentStatus, "Partially Paid");

    // Patches that would push the advance past the total are rejected both ways.
    const combinedOverAdvance = await request(`/api/crm/sales/${sale.id}`, {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { saleAmount: 100000, advanceAmount: 120000 },
    });
    assert.equal(combinedOverAdvance.status, 400);
    assert.equal(combinedOverAdvance.body.error.details[0].path, "advanceAmount");

    const advanceAboveStoredTotal = await request(`/api/crm/sales/${sale.id}`, {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { advanceAmount: 200000 },
    });
    assert.equal(advanceAboveStoredTotal.status, 400);
    assert.equal(advanceAboveStoredTotal.body.error.details[0].path, "advanceAmount");

    const totalBelowStoredAdvance = await request(`/api/crm/sales/${sale.id}`, {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { saleAmount: 100000 },
    });
    assert.equal(totalBelowStoredAdvance.status, 400);
    assert.equal(totalBelowStoredAdvance.body.error.details[0].path, "advanceAmount");

    const emptyPatch = await request(`/api/crm/sales/${sale.id}`, {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: {},
    });
    assert.equal(emptyPatch.status, 400);

    const derivedPatch = await request(`/api/crm/sales/${sale.id}`, {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { remainingAmount: 0 },
    });
    assert.equal(derivedPatch.status, 400);
    assert.equal(derivedPatch.body.error.details[0].path, "remainingAmount");

    const danglingPatch = await request(`/api/crm/sales/${sale.id}`, {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { packageId: "not-a-package" },
    });
    assert.equal(danglingPatch.status, 400);
    assert.equal(danglingPatch.body.error.details[0].path, "packageId");

    // The rejected patches left the stored record untouched.
    const fetched = await request(`/api/crm/sales/${sale.id}`, { token: ADMIN_TOKEN });
    assert.equal(fetched.status, 200);
    assert.equal(fetched.body.data.saleAmount, 150000);
    assert.equal(fetched.body.data.advanceAmount, 120000);

    const invalidId = await request("/api/crm/sales/Bad%20Id", { token: ADMIN_TOKEN });
    assert.equal(invalidId.status, 400);

    const missing = await request("/api/crm/sales/sale-missing", {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { notes: "Nothing here" },
    });
    assert.equal(missing.status, 404);
    assert.equal(missing.body.error.code, "NOT_FOUND");

    const deleted = await request(`/api/crm/sales/${sale.id}`, {
      method: "DELETE",
      token: ADMIN_TOKEN,
    });
    assert.equal(deleted.status, 200);
    assert.equal(deleted.body.data.id, sale.id);
    assert.equal(fake.document("sales", sale.id), undefined);
    assert.equal(
      (await request(`/api/crm/sales/${sale.id}`, { token: ADMIN_TOKEN })).status,
      404,
    );
  });
});

test("CRM sales list newest sale date first and keep stored balances", async () => {
  const seed = {
    ...createBaseSeed(),
    sales: {
      older: saleFixture({
        id: "older",
        saleDate: "2026-10-01",
        createdAt: "2026-10-01T09:00:00.000Z",
      }),
      newer: saleFixture({
        id: "newer",
        saleDate: "2026-12-15",
        advanceAmount: 120000,
        remainingAmount: 0,
        paymentStatus: "Paid",
        createdAt: "2026-12-15T09:00:00.000Z",
      }),
      sameDayLater: saleFixture({
        id: "sameDayLater",
        saleDate: "2026-12-15",
        advanceAmount: 0,
        remainingAmount: 120000,
        paymentStatus: "Pending",
        createdAt: "2026-12-15T12:00:00.000Z",
      }),
    },
  };
  await withServer({ seed }, async ({ request }) => {
    const list = await request("/api/crm/sales", { token: ADMIN_TOKEN });
    assert.equal(list.status, 200);
    assert.deepEqual(
      list.body.data.map((sale) => sale.id),
      ["sameDayLater", "newer", "older"],
    );
    assert.deepEqual(list.body.data[2], saleFixture({ id: "older", saleDate: "2026-10-01", createdAt: "2026-10-01T09:00:00.000Z" }));
    assert.equal(list.body.data[0].paymentStatus, "Pending");
    assert.equal(list.body.data[1].paymentStatus, "Paid");

    const one = await request("/api/crm/sales/newer", { token: ADMIN_TOKEN });
    assert.equal(one.status, 200);
    assert.equal(one.body.data.remainingAmount, 0);
  });
});

// ---------------------------------------------------------------------------
// Phase 10: payments
// ---------------------------------------------------------------------------

function paymentFixture(overrides = {}) {
  return {
    id: "payment-1",
    saleId: "sale-1",
    amount: 25000,
    method: "UPI",
    paymentDate: "2026-12-10",
    reference: "UTR-20261210",
    notes: "",
    createdAt: "2026-12-10T10:00:00.000Z",
    updatedAt: "2026-12-10T10:00:00.000Z",
    ...overrides,
  };
}

/** Seed used by the payments CRUD test: an open sale, a second open sale and a fully paid one. */
function createPaymentsSeed() {
  return {
    ...createBaseSeed(),
    sales: {
      "sale-1": saleFixture(),
      "sale-2": saleFixture({
        id: "sale-2",
        customerName: "Diya Sharma",
        saleAmount: 40000,
        advanceAmount: 0,
        remainingAmount: 40000,
        paymentStatus: "Pending",
      }),
      "sale-paid": saleFixture({
        id: "sale-paid",
        customerName: "Kabir Singh",
        saleAmount: 50000,
        advanceAmount: 50000,
        remainingAmount: 0,
        paymentStatus: "Paid",
      }),
    },
  };
}

test("CRM payment CRUD validates receipts against the sale balance and protects paid sales", async () => {
  await withServer({ seed: createPaymentsSeed() }, async ({ request, fake }) => {
    const anonymous = await request("/api/crm/payments");
    assert.equal(anonymous.status, 401);
    const forbidden = await request("/api/crm/payments", { token: "user-token" });
    assert.equal(forbidden.status, 403);

    // Payments are internal financial records: there is no public API.
    assert.equal((await request("/api/payments")).status, 404);

    const empty = await request("/api/crm/payments", { token: ADMIN_TOKEN });
    assert.equal(empty.status, 200);
    assert.deepEqual(empty.body.data, []);

    // sale-1: 120000 total, 30000 advance, so 90000 is outstanding.
    const first = await request("/api/crm/payments", {
      method: "POST",
      token: ADMIN_TOKEN,
      body: {
        saleId: "sale-1",
        amount: 25000,
        method: "UPI",
        paymentDate: "2026-12-10",
        reference: "  UTR-20261210  ",
        notes: "  Second instalment  ",
      },
    });
    assert.equal(first.status, 201);
    const receipt = first.body.data;
    assert.match(receipt.id, /^payment-[0-9a-f-]{36}$/);
    assert.equal(receipt.saleId, "sale-1");
    assert.equal(receipt.amount, 25000);
    assert.equal(receipt.method, "UPI");
    assert.equal(receipt.paymentDate, "2026-12-10");
    assert.equal(receipt.reference, "UTR-20261210");
    assert.equal(receipt.notes, "Second instalment");
    assert.equal(typeof receipt.createdAt, "string");
    assert.equal(typeof receipt.updatedAt, "string");
    assert.deepEqual(fake.document("payments", receipt.id), receipt);

    // Optional fields fall back to documented defaults.
    const minimal = await request("/api/crm/payments", {
      method: "POST",
      token: ADMIN_TOKEN,
      body: { saleId: "sale-1", amount: 5000, paymentDate: "2026-12-11" },
    });
    assert.equal(minimal.status, 201);
    const cash = minimal.body.data;
    assert.equal(cash.method, "Bank transfer");
    assert.equal(cash.reference, "");
    assert.equal(cash.notes, "");

    const valid = {
      saleId: "sale-1",
      amount: 1000,
      method: "Cash",
      paymentDate: "2026-12-12",
      reference: "RCPT-1",
      notes: "Balance",
    };
    const writesBefore = fake.counts.writes;
    const missingAmount = { ...valid };
    delete missingAmount.amount;
    const missingSale = { ...valid };
    delete missingSale.saleId;
    const invalidBodies = [
      [{ ...valid, saleId: "" }, "saleId"],
      [{ ...valid, saleId: "sale missing" }, "saleId"],
      [{ ...valid, saleId: "sale-missing" }, "saleId"],
      [missingSale, "saleId"],
      [{ ...valid, amount: 0 }, "amount"],
      [{ ...valid, amount: -5 }, "amount"],
      [{ ...valid, amount: 1500.5 }, "amount"],
      [{ ...valid, amount: "5000" }, "amount"],
      [missingAmount, "amount"],
      [{ ...valid, method: "Bitcoin" }, "method"],
      [{ ...valid, paymentDate: "" }, "paymentDate"],
      [{ ...valid, paymentDate: "10-12-2026" }, "paymentDate"],
      [{ ...valid, paymentDate: "2027-02-31" }, "paymentDate"],
      [{ ...valid, reference: "x".repeat(121) }, "reference"],
      [{ ...valid, notes: "x".repeat(2001) }, "notes"],
    ];
    for (const [body, path] of invalidBodies) {
      const response = await request("/api/crm/payments", {
        method: "POST",
        token: ADMIN_TOKEN,
        body,
      });
      assert.equal(response.status, 400, path);
      assert.equal(response.body.error.code, "VALIDATION_ERROR", path);
      assert.ok(
        response.body.error.details.some((issue) => issue.path === path),
        `expected an issue at ${path}: ${JSON.stringify(response.body.error.details)}`,
      );
    }

    // Server-owned and derived fields are rejected, never trusted.
    for (const [body, path] of [
      [{ ...valid, id: "payment-custom" }, "id"],
      [{ ...valid, status: "Paid" }, "status"],
      [{ ...valid, remainingAmount: 0 }, "remainingAmount"],
      [{ ...valid, createdAt: "2026-12-12T00:00:00.000Z" }, "createdAt"],
    ]) {
      const response = await request("/api/crm/payments", {
        method: "POST",
        token: ADMIN_TOKEN,
        body,
      });
      assert.equal(response.status, 400, path);
      assert.ok(
        response.body.error.details.some((issue) => issue.path === path),
        `expected an issue at ${path}: ${JSON.stringify(response.body.error.details)}`,
      );
    }
    assert.equal(fake.counts.writes, writesBefore, "rejected payments must not write");

    // sale-1 has 60000 left after the two receipts: one rupee more is rejected.
    const overpaid = await request("/api/crm/payments", {
      method: "POST",
      token: ADMIN_TOKEN,
      body: { saleId: "sale-1", amount: 60001, paymentDate: "2026-12-12" },
    });
    assert.equal(overpaid.status, 400);
    assert.equal(overpaid.body.error.details[0].path, "amount");

    const settled = await request("/api/crm/payments", {
      method: "POST",
      token: ADMIN_TOKEN,
      body: { ...valid, amount: 60000, method: "Cheque" },
    });
    assert.equal(settled.status, 201);
    const finalReceipt = settled.body.data;
    assert.equal(finalReceipt.amount, 60000);

    // The advance and earlier receipts count as received, so a settled sale accepts nothing more.
    const blockedByAdvance = await request("/api/crm/payments", {
      method: "POST",
      token: ADMIN_TOKEN,
      body: { saleId: "sale-paid", amount: 100, paymentDate: "2026-12-12" },
    });
    assert.equal(blockedByAdvance.status, 400);
    assert.equal(blockedByAdvance.body.error.details[0].path, "amount");

    const blockedByReceipts = await request("/api/crm/payments", {
      method: "POST",
      token: ADMIN_TOKEN,
      body: { saleId: "sale-1", amount: 1, paymentDate: "2026-12-12" },
    });
    assert.equal(blockedByReceipts.status, 400);
    assert.equal(blockedByReceipts.body.error.details[0].path, "amount");

    // An edit leaves its own amount out of the total: 90000 received, 60000 still allowed.
    const shrunk = await request(`/api/crm/payments/${finalReceipt.id}`, {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { amount: 59000 },
    });
    assert.equal(shrunk.status, 200);
    assert.equal(shrunk.body.data.amount, 59000);
    assert.equal(shrunk.body.data.createdAt, finalReceipt.createdAt);
    assert.equal(shrunk.body.data.saleId, "sale-1");

    const regrown = await request(`/api/crm/payments/${finalReceipt.id}`, {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { amount: 60001 },
    });
    assert.equal(regrown.status, 400);
    assert.equal(regrown.body.error.details[0].path, "amount");

    const editedDetails = await request(`/api/crm/payments/${cash.id}`, {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { method: "Card", reference: "  CARD-77  ", notes: "  Top-up  " },
    });
    assert.equal(editedDetails.status, 200);
    assert.equal(editedDetails.body.data.amount, 5000);
    assert.equal(editedDetails.body.data.method, "Card");
    assert.equal(editedDetails.body.data.reference, "CARD-77");
    assert.equal(editedDetails.body.data.notes, "Top-up");

    const emptyPatch = await request(`/api/crm/payments/${cash.id}`, {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: {},
    });
    assert.equal(emptyPatch.status, 400);

    for (const [body, path] of [
      [{ status: "Paid" }, "status"],
      [{ id: "payment-other" }, "id"],
      [{ saleId: "sale-missing" }, "saleId"],
      [{ amount: 0 }, "amount"],
      [{ method: "Bitcoin" }, "method"],
    ]) {
      const response = await request(`/api/crm/payments/${cash.id}`, {
        method: "PATCH",
        token: ADMIN_TOKEN,
        body,
      });
      assert.equal(response.status, 400, path);
      assert.equal(response.body.error.details[0].path, path);
    }

    // Moving a receipt to a settled sale is rejected as an overpayment.
    const movedToSettled = await request(`/api/crm/payments/${cash.id}`, {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { saleId: "sale-paid" },
    });
    assert.equal(movedToSettled.status, 400);
    assert.equal(movedToSettled.body.error.details[0].path, "amount");

    const movedToOpenSale = await request(`/api/crm/payments/${cash.id}`, {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { saleId: "sale-2" },
    });
    assert.equal(movedToOpenSale.status, 200);
    assert.equal(movedToOpenSale.body.data.saleId, "sale-2");

    const missingPayment = await request("/api/crm/payments/payment-missing", {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { notes: "Nothing here" },
    });
    assert.equal(missingPayment.status, 404);
    assert.equal(missingPayment.body.error.code, "NOT_FOUND");

    const invalidId = await request("/api/crm/payments/Bad%20Id", { token: ADMIN_TOKEN });
    assert.equal(invalidId.status, 400);

    // sale-1 now holds 84000 in receipts plus its 30000 advance.
    const belowReceipts = await request("/api/crm/sales/sale-1", {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { saleAmount: 100000 },
    });
    assert.equal(belowReceipts.status, 400);
    assert.equal(belowReceipts.body.error.details[0].path, "saleAmount");

    const saleWithPayments = await request("/api/crm/sales/sale-1", {
      method: "DELETE",
      token: ADMIN_TOKEN,
    });
    assert.equal(saleWithPayments.status, 409);
    assert.equal(saleWithPayments.body.error.code, "CONFLICT");
    assert.deepEqual(
      saleWithPayments.body.error.details.payments,
      [`payments/${receipt.id}`, `payments/${finalReceipt.id}`].sort(),
    );
    assert.ok(fake.document("sales", "sale-1"));

    const deleted = await request(`/api/crm/payments/${receipt.id}`, {
      method: "DELETE",
      token: ADMIN_TOKEN,
    });
    assert.equal(deleted.status, 200);
    assert.equal(deleted.body.data.id, receipt.id);
    assert.equal(fake.document("payments", receipt.id), undefined);
    assert.equal(
      (await request(`/api/crm/payments/${receipt.id}`, { token: ADMIN_TOKEN })).status,
      404,
    );

    // Removing the receipts unblocks deleting the sale.
    for (const id of [finalReceipt.id, cash.id]) {
      const response = await request(`/api/crm/payments/${id}`, {
        method: "DELETE",
        token: ADMIN_TOKEN,
      });
      assert.equal(response.status, 200);
    }
    const saleDeleted = await request("/api/crm/sales/sale-1", {
      method: "DELETE",
      token: ADMIN_TOKEN,
    });
    assert.equal(saleDeleted.status, 200);

    const emptied = await request("/api/crm/payments", { token: ADMIN_TOKEN });
    assert.equal(emptied.status, 200);
    assert.deepEqual(emptied.body.data, []);
  });
});

test("CRM payments list newest payment date first and keep stored receipts", async () => {
  const seed = {
    ...createBaseSeed(),
    payments: {
      older: paymentFixture({
        id: "older",
        paymentDate: "2026-10-01",
        createdAt: "2026-10-01T09:00:00.000Z",
      }),
      newer: paymentFixture({
        id: "newer",
        paymentDate: "2026-12-15",
        method: "Card",
        amount: 45000,
        createdAt: "2026-12-15T09:00:00.000Z",
      }),
      sameDayLater: paymentFixture({
        id: "sameDayLater",
        saleId: "sale-2",
        paymentDate: "2026-12-15",
        createdAt: "2026-12-15T12:00:00.000Z",
      }),
    },
  };
  await withServer({ seed }, async ({ request }) => {
    const list = await request("/api/crm/payments", { token: ADMIN_TOKEN });
    assert.equal(list.status, 200);
    assert.deepEqual(
      list.body.data.map((payment) => payment.id),
      ["sameDayLater", "newer", "older"],
    );
    assert.deepEqual(
      list.body.data[2],
      paymentFixture({
        id: "older",
        paymentDate: "2026-10-01",
        createdAt: "2026-10-01T09:00:00.000Z",
      }),
    );
    assert.equal(list.body.data[1].method, "Card");
    assert.equal(list.body.data[1].amount, 45000);
    assert.equal(list.body.data[0].saleId, "sale-2");

    const one = await request("/api/crm/payments/newer", { token: ADMIN_TOKEN });
    assert.equal(one.status, 200);
    assert.equal(one.body.data.amount, 45000);
  });
});

// ---------------------------------------------------------------------------
// Phase 11: confirmed clients
// ---------------------------------------------------------------------------

function confirmedClientFixture(overrides = {}) {
  return {
    id: "client-1",
    fullName: "Aarav Mehta",
    phone: "+91 90000 00001",
    email: "aarav@example.com",
    address: "12 Marine Drive, Mumbai",
    travellers: 4,
    emergencyContact: "+91 90000 00009",
    packageId: "kashmir-paradise-escape",
    departureCity: "Mumbai",
    startDate: "2027-01-12",
    endDate: "2027-01-17",
    days: 6,
    nights: 5,
    hotel: "Dal Lake houseboat",
    transport: "Private cab",
    pickup: "Srinagar airport",
    inclusions: "Hotels & houseboat",
    exclusions: "Airfare",
    specialInstructions: "Late check-in",
    notes: "Deposit collected.",
    totalAmount: 120000,
    advanceReceived: 30000,
    remainingAmount: 90000,
    paymentStatus: "Partially Paid",
    documents: [{ id: "doc-1", name: "Kerala itinerary.pdf", kind: "Itinerary" }],
    createdAt: "2026-12-07T10:00:00.000Z",
    updatedAt: "2026-12-07T10:00:00.000Z",
    ...overrides,
  };
}

test("CRM confirmed client CRUD derives balances and validates amounts, dates and references", async () => {
  await withServer({}, async ({ request, fake }) => {
    const anonymous = await request("/api/crm/confirmed-clients");
    assert.equal(anonymous.status, 401);
    const forbidden = await request("/api/crm/confirmed-clients", { token: "user-token" });
    assert.equal(forbidden.status, 403);

    // Confirmed clients hold customer and payment details: there is no public API.
    assert.equal((await request("/api/confirmed-clients")).status, 404);

    const empty = await request("/api/crm/confirmed-clients", { token: ADMIN_TOKEN });
    assert.equal(empty.status, 200);
    assert.deepEqual(empty.body.data, []);

    const payload = {
      fullName: "  Aarav Mehta  ",
      phone: "+91 90000 00001",
      email: "aarav@example.com",
      address: "12 Marine Drive, Mumbai",
      travellers: 4,
      emergencyContact: "+91 90000 00009",
      packageId: "kashmir-paradise-escape",
      departureCity: "Mumbai",
      startDate: "2027-01-12",
      endDate: "2027-01-17",
      days: 6,
      nights: 5,
      hotel: "Dal Lake houseboat",
      transport: "Private cab",
      pickup: "Srinagar airport",
      inclusions: "Hotels & houseboat",
      exclusions: "Airfare",
      specialInstructions: "Late check-in",
      notes: "Deposit collected.",
      totalAmount: 120000,
      advanceReceived: 30000,
      documents: [{ id: "doc-1", name: "Kerala itinerary.pdf", kind: "Itinerary" }],
    };
    const created = await request("/api/crm/confirmed-clients", {
      method: "POST",
      token: ADMIN_TOKEN,
      body: payload,
    });
    assert.equal(created.status, 201);
    const client = created.body.data;
    assert.match(client.id, /^client-[0-9a-f-]{36}$/);
    assert.equal(client.fullName, "Aarav Mehta");
    assert.equal(client.packageId, "kashmir-paradise-escape");
    assert.equal(client.remainingAmount, 90000);
    assert.equal(client.paymentStatus, "Partially Paid");
    assert.equal(typeof client.createdAt, "string");
    assert.equal(typeof client.updatedAt, "string");
    assert.deepEqual(client.documents, [
      { id: "doc-1", name: "Kerala itinerary.pdf", kind: "Itinerary" },
    ]);
    const stored = fake.document("confirmedClients", client.id);
    assert.equal(stored.remainingAmount, 90000);
    assert.equal(stored.paymentStatus, "Partially Paid");

    // Optional fields fall back to documented defaults; nothing paid yet.
    const minimal = await request("/api/crm/confirmed-clients", {
      method: "POST",
      token: ADMIN_TOKEN,
      body: {
        fullName: "Diya Sharma",
        phone: "9000000002",
        packageId: "dubai-draft-package",
        startDate: "2027-03-04",
        endDate: "2027-03-08",
        totalAmount: 45000,
      },
    });
    assert.equal(minimal.status, 201);
    assert.equal(minimal.body.data.email, "");
    assert.equal(minimal.body.data.address, "");
    assert.equal(minimal.body.data.emergencyContact, "");
    assert.equal(minimal.body.data.departureCity, "");
    assert.equal(minimal.body.data.travellers, 1);
    assert.equal(minimal.body.data.days, 1);
    assert.equal(minimal.body.data.nights, 0);
    assert.equal(minimal.body.data.hotel, "");
    assert.equal(minimal.body.data.advanceReceived, 0);
    assert.equal(minimal.body.data.remainingAmount, 45000);
    assert.equal(minimal.body.data.paymentStatus, "Pending");
    assert.deepEqual(minimal.body.data.documents, []);

    // An advance covering the full total marks the client Paid.
    const paid = await request("/api/crm/confirmed-clients", {
      method: "POST",
      token: ADMIN_TOKEN,
      body: { ...payload, totalAmount: 50000, advanceReceived: 50000 },
    });
    assert.equal(paid.status, 201);
    assert.equal(paid.body.data.remainingAmount, 0);
    assert.equal(paid.body.data.paymentStatus, "Paid");

    // Invalid bodies are rejected before any write happens.
    const writesBefore = fake.counts.writes;
    const invalidBodies = [
      [{ ...payload, fullName: "   " }, "fullName"],
      [{ ...payload, phone: "call me" }, "phone"],
      [{ ...payload, phone: "123" }, "phone"],
      [{ ...payload, email: "x".repeat(161) }, "email"],
      [{ ...payload, emergencyContact: "x".repeat(41) }, "emergencyContact"],
      [{ ...payload, packageId: "not-a-package" }, "packageId"],
      [{ ...payload, packageId: "Bad Slug" }, "packageId"],
      [{ ...payload, startDate: "" }, "startDate"],
      [{ ...payload, startDate: "12-01-2027" }, "startDate"],
      [{ ...payload, endDate: "2027-02-31" }, "endDate"],
      [{ ...payload, endDate: "2027-01-11" }, "endDate"],
      [{ ...payload, travellers: 0 }, "travellers"],
      [{ ...payload, travellers: 101 }, "travellers"],
      [{ ...payload, travellers: 2.5 }, "travellers"],
      [{ ...payload, travellers: "4" }, "travellers"],
      [{ ...payload, days: 0 }, "days"],
      [{ ...payload, nights: -1 }, "nights"],
      [{ ...payload, totalAmount: -1 }, "totalAmount"],
      [{ ...payload, totalAmount: 1500.5 }, "totalAmount"],
      [{ ...payload, advanceReceived: -1 }, "advanceReceived"],
      [{ ...payload, advanceReceived: 120001 }, "advanceReceived"],
      [{ ...payload, notes: "x".repeat(2001) }, "notes"],
      [
        {
          ...payload,
          documents: Array.from({ length: 21 }, (_, index) => ({
            id: `doc-${index}`,
            name: `Doc ${index}.pdf`,
            kind: "Other",
          })),
        },
        "documents",
      ],
      [{ ...payload, documents: [{ id: "doc-1", name: "", kind: "Itinerary" }] }, "documents"],
    ];
    for (const [body, path] of invalidBodies) {
      const response = await request("/api/crm/confirmed-clients", {
        method: "POST",
        token: ADMIN_TOKEN,
        body,
      });
      assert.equal(response.status, 400, path);
      assert.equal(response.body.error.code, "VALIDATION_ERROR", path);
      assert.ok(
        response.body.error.details.some((issue) => issue.path.startsWith(path)),
        `expected an issue at ${path}: ${JSON.stringify(response.body.error.details)}`,
      );
    }

    // Server-owned and derived fields are rejected, never trusted.
    for (const [body, path] of [
      [{ ...payload, id: "client-custom" }, "id"],
      [{ ...payload, remainingAmount: 1 }, "remainingAmount"],
      [{ ...payload, paymentStatus: "Paid" }, "paymentStatus"],
      [{ ...payload, createdAt: "2026-01-01T00:00:00.000Z" }, "createdAt"],
    ]) {
      const response = await request("/api/crm/confirmed-clients", {
        method: "POST",
        token: ADMIN_TOKEN,
        body,
      });
      assert.equal(response.status, 400, path);
      assert.ok(
        response.body.error.details.some((issue) => issue.path === path),
        `expected an issue at ${path}: ${JSON.stringify(response.body.error.details)}`,
      );
    }
    assert.equal(fake.counts.writes, writesBefore);

    // Paying the balance in full flips the derived status.
    const paidPatch = await request(`/api/crm/confirmed-clients/${client.id}`, {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { advanceReceived: 120000 },
    });
    assert.equal(paidPatch.status, 200);
    assert.equal(paidPatch.body.data.remainingAmount, 0);
    assert.equal(paidPatch.body.data.paymentStatus, "Paid");

    // Raising only the total re-derives the balance from the stored advance.
    const raisedTotal = await request(`/api/crm/confirmed-clients/${client.id}`, {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { totalAmount: 150000 },
    });
    assert.equal(raisedTotal.status, 200);
    assert.equal(raisedTotal.body.data.advanceReceived, 120000);
    assert.equal(raisedTotal.body.data.remainingAmount, 30000);
    assert.equal(raisedTotal.body.data.paymentStatus, "Partially Paid");

    // Rejected patches: merged amounts, merged dates, empty body, derived fields, dangling refs.
    const advanceAboveStoredTotal = await request(`/api/crm/confirmed-clients/${client.id}`, {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { advanceReceived: 150001 },
    });
    assert.equal(advanceAboveStoredTotal.status, 400);
    assert.equal(advanceAboveStoredTotal.body.error.details[0].path, "advanceReceived");

    const totalBelowStoredAdvance = await request(`/api/crm/confirmed-clients/${client.id}`, {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { totalAmount: 100000 },
    });
    assert.equal(totalBelowStoredAdvance.status, 400);
    assert.equal(totalBelowStoredAdvance.body.error.details[0].path, "advanceReceived");

    const endBeforeStoredStart = await request(`/api/crm/confirmed-clients/${client.id}`, {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { endDate: "2027-01-01" },
    });
    assert.equal(endBeforeStoredStart.status, 400);
    assert.equal(endBeforeStoredStart.body.error.details[0].path, "endDate");

    const emptyPatch = await request(`/api/crm/confirmed-clients/${client.id}`, {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: {},
    });
    assert.equal(emptyPatch.status, 400);

    const derivedPatch = await request(`/api/crm/confirmed-clients/${client.id}`, {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { remainingAmount: 0 },
    });
    assert.equal(derivedPatch.status, 400);
    assert.equal(derivedPatch.body.error.details[0].path, "remainingAmount");

    const danglingPatch = await request(`/api/crm/confirmed-clients/${client.id}`, {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { packageId: "not-a-package" },
    });
    assert.equal(danglingPatch.status, 400);
    assert.equal(danglingPatch.body.error.details[0].path, "packageId");

    // The rejected patches left the stored record untouched.
    const fetched = await request(`/api/crm/confirmed-clients/${client.id}`, {
      token: ADMIN_TOKEN,
    });
    assert.equal(fetched.status, 200);
    assert.equal(fetched.body.data.totalAmount, 150000);
    assert.equal(fetched.body.data.advanceReceived, 120000);

    const invalidId = await request("/api/crm/confirmed-clients/Bad%20Id", {
      token: ADMIN_TOKEN,
    });
    assert.equal(invalidId.status, 400);

    const missing = await request("/api/crm/confirmed-clients/client-missing", {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { notes: "Nothing here" },
    });
    assert.equal(missing.status, 404);
    assert.equal(missing.body.error.code, "NOT_FOUND");

    const deleted = await request(`/api/crm/confirmed-clients/${client.id}`, {
      method: "DELETE",
      token: ADMIN_TOKEN,
    });
    assert.equal(deleted.status, 200);
    assert.equal(deleted.body.data.id, client.id);
    assert.equal(fake.document("confirmedClients", client.id), undefined);
    assert.equal(
      (await request(`/api/crm/confirmed-clients/${client.id}`, { token: ADMIN_TOKEN })).status,
      404,
    );
  });
});

test("CRM confirmed clients list newest start date first and keep stored details", async () => {
  const seed = {
    ...createBaseSeed(),
    confirmedClients: {
      older: confirmedClientFixture({
        id: "older",
        startDate: "2026-11-02",
        endDate: "2026-11-06",
        createdAt: "2026-10-01T09:00:00.000Z",
      }),
      newer: confirmedClientFixture({
        id: "newer",
        startDate: "2027-02-14",
        endDate: "2027-02-19",
        advanceReceived: 120000,
        remainingAmount: 0,
        paymentStatus: "Paid",
        createdAt: "2026-12-15T09:00:00.000Z",
      }),
      sameDayLater: confirmedClientFixture({
        id: "sameDayLater",
        startDate: "2027-02-14",
        endDate: "2027-02-16",
        advanceReceived: 0,
        remainingAmount: 120000,
        paymentStatus: "Pending",
        documents: [],
        createdAt: "2026-12-15T12:00:00.000Z",
      }),
    },
  };
  await withServer({ seed }, async ({ request }) => {
    const list = await request("/api/crm/confirmed-clients", { token: ADMIN_TOKEN });
    assert.equal(list.status, 200);
    assert.deepEqual(
      list.body.data.map((client) => client.id),
      ["sameDayLater", "newer", "older"],
    );
    assert.equal(list.body.data[0].paymentStatus, "Pending");
    assert.equal(list.body.data[1].paymentStatus, "Paid");
    assert.deepEqual(
      list.body.data[2],
      confirmedClientFixture({
        id: "older",
        startDate: "2026-11-02",
        endDate: "2026-11-06",
        createdAt: "2026-10-01T09:00:00.000Z",
      }),
    );

    const one = await request("/api/crm/confirmed-clients/newer", { token: ADMIN_TOKEN });
    assert.equal(one.status, 200);
    assert.equal(one.body.data.remainingAmount, 0);
    assert.equal(one.body.data.packageId, "kashmir-paradise-escape");
  });
});