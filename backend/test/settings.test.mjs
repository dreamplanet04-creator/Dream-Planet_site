import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import { createApp } from "../src/app.ts";
import { DEFAULT_SETTINGS } from "../src/modules/settings/settings.schemas.ts";

// ---------------------------------------------------------------------------
// In-memory Firestore fake (only the API surface the settings service uses)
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
    /** Raw stored document, bypassing schema validation (for assertions). */
    document(name, id) {
      return clone(collectionMap(name).get(id));
    },
    /** Every document currently stored in a collection, for untouched checks. */
    collection(name) {
      return Object.fromEntries(
        [...collectionMap(name).entries()].map(([id, data]) => [id, clone(data)]),
      );
    },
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
    let body;
    if (requestOptions.body !== undefined) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(requestOptions.body);
    }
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
    return { status: response.status, body: parsed };
  };

  try {
    await run({ request, fake });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

/** Admins, two media records and one destination/package that settings code must never touch. */
function baseSeed() {
  return {
    admins: { "admin-1": { role: "admin", email: "admin@example.com" } },
    media: {
      cover: {
        key: "cover",
        objectKey: "media/site/cover/cover.jpg",
        sourcePath: "src/assets/img/cover.jpg",
        published: true,
      },
      unused: {
        key: "unused",
        objectKey: "media/site/unused/unused.jpg",
        sourcePath: "src/assets/img/unused.jpg",
        published: true,
      },
    },
    destinations: { kashmir: { slug: "kashmir", name: "Kashmir", image: "cover" } },
    packages: { "kashmir-family": { slug: "kashmir-family", destination: "kashmir" } },
  };
}

/** Strips the server-managed document metadata from a CRM settings response. */
function groupsOf(settings) {
  const { id, createdAt, updatedAt, ...groups } = settings;
  return groups;
}

function issuePaths(response) {
  return (response.body.error.details ?? []).map((issue) => issue.path);
}

const protectedCalls = [
  ["GET", "/api/crm/settings"],
  ["PATCH", "/api/crm/settings", { seo: { title: "x" } }],
  ["POST", "/api/crm/settings/restore-defaults"],
];

test("settings endpoints require an authenticated administrator", async () => {
  await withServer(baseSeed(), async ({ request, fake }) => {
    // The public read is anonymous by design.
    const publicRead = await request("/api/settings");
    assert.equal(publicRead.status, 200);

    for (const [method, path, body] of protectedCalls) {
      const anonymous = await request(path, { method, body });
      assert.equal(anonymous.status, 401, `${method} ${path} without a token`);
      assert.equal(anonymous.body.error.code, "UNAUTHENTICATED");

      const notAdmin = await request(path, { method, body, token: "user-token" });
      assert.equal(notAdmin.status, 403, `${method} ${path} as a non-admin`);
      assert.equal(notAdmin.body.error.code, "FORBIDDEN");
    }

    // None of the rejected calls may have written anything.
    assert.equal(fake.document("settings", "general"), undefined);
    assert.equal(fake.counts.writes, 0);
  });
});

test("CRM returns the starting settings before anything is saved", async () => {
  await withServer(baseSeed(), async ({ request, fake }) => {
    const response = await request("/api/crm/settings", { token: ADMIN_TOKEN });
    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.id, "general");
    assert.deepEqual(groupsOf(response.body.data), DEFAULT_SETTINGS);
    assert.equal(response.body.data.createdAt, undefined);
    assert.equal(response.body.data.updatedAt, undefined);
    // Reading the defaults must not create a stored document.
    assert.equal(fake.document("settings", "general"), undefined);

    const publicRead = await request("/api/settings");
    assert.equal(publicRead.status, 200);
    assert.deepEqual(publicRead.body.data, DEFAULT_SETTINGS);
  });
});

test("partial updates keep every field that wasn't sent", async () => {
  await withServer(baseSeed(), async ({ request, fake }) => {
    const first = await request("/api/crm/settings", {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { business: { phone: "+91 83908 80831" } },
    });
    assert.equal(first.status, 200);
    assert.equal(first.body.data.business.phone, "+91 83908 80831");
    assert.equal(first.body.data.business.name, DEFAULT_SETTINGS.business.name);
    assert.equal(first.body.data.business.email, DEFAULT_SETTINGS.business.email);
    assert.deepEqual(first.body.data.social, DEFAULT_SETTINGS.social);
    assert.deepEqual(first.body.data.seo, DEFAULT_SETTINGS.seo);
    assert.deepEqual(first.body.data.website, DEFAULT_SETTINGS.website);

    const stored = fake.document("settings", "general");
    assert.equal(stored.id, "general");
    assert.equal(typeof stored.createdAt, "string");
    assert.equal(typeof stored.updatedAt, "string");

    const second = await request("/api/crm/settings", {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { seo: { title: "Dream Planet Travels" } },
    });
    assert.equal(second.status, 200);
    assert.equal(second.body.data.business.phone, "+91 83908 80831");
    assert.equal(second.body.data.business.name, DEFAULT_SETTINGS.business.name);
    assert.equal(second.body.data.seo.title, "Dream Planet Travels");
    assert.equal(second.body.data.seo.description, DEFAULT_SETTINGS.seo.description);
    assert.equal(second.body.data.createdAt, stored.createdAt);
    assert.equal(fake.counts.writes, 2);
  });
});

test("saving every group reaches the CRM and the public endpoint", async () => {
  await withServer(baseSeed(), async ({ request, fake }) => {
    const social = {
      instagram: "https://instagram.com/dreamplanet",
      facebook: "",
      youtube: "",
      other: [{ label: "Blog", url: "https://blog.dreamplanettravel.in" }],
    };
    const seo = { title: "Dream Planet", description: "Trips for every soul.", image: "cover" };
    const website = {
      headerCtaLabel: "Book now",
      headerCtaLink: "https://dreamplanettravel.in/plan",
      headerPhone: "+91 83908 80831",
      footerDescription: "Short footer.",
      footerCopyright: "© Dream Planet",
      services: ["Tours", "Forex"],
      popupEnabled: false,
      popupDelaySeconds: 12,
      popupHeading: "Hello",
      popupDescription: "Welcome to Dream Planet.",
    };

    const saved = await request("/api/crm/settings", {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: {
        business: { tagline: "Travel, simplified" },
        social,
        seo,
        website,
      },
    });
    assert.equal(saved.status, 200);
    assert.equal(saved.body.data.business.tagline, "Travel, simplified");
    assert.deepEqual(saved.body.data.social, social);
    assert.deepEqual(saved.body.data.seo, seo);
    assert.deepEqual(saved.body.data.website, website);

    const publicRead = await request("/api/settings");
    assert.equal(publicRead.status, 200);
    assert.deepEqual(Object.keys(publicRead.body.data).sort(), [
      "business",
      "seo",
      "social",
      "website",
    ]);
    assert.equal("id" in publicRead.body.data, false);
    assert.equal("createdAt" in publicRead.body.data, false);
    assert.equal("updatedAt" in publicRead.body.data, false);
    assert.deepEqual(publicRead.body.data.social, social);
    assert.deepEqual(publicRead.body.data.seo, seo);
    assert.deepEqual(publicRead.body.data.website, website);
    assert.equal(publicRead.body.data.business.name, DEFAULT_SETTINGS.business.name);
    assert.equal(fake.counts.writes, 1);
  });
});

const invalidUpdates = [
  [
    "blank business name",
    { business: { name: "   " } },
    "business.name",
    "Business name is required.",
  ],
  [
    "over-long business name",
    { business: { name: "x".repeat(121) } },
    "business.name",
    "Business name must be 120 characters or fewer.",
  ],
  [
    "over-long tagline",
    { business: { tagline: "x".repeat(161) } },
    "business.tagline",
    "Tagline must be 160 characters or fewer.",
  ],
  [
    "invalid email",
    { business: { email: "not-an-email" } },
    "business.email",
    "Business email must be a valid email address.",
  ],
  [
    "non-numeric phone",
    { business: { phone: "not a phone" } },
    "business.phone",
    "Business phone can only contain digits",
  ],
  [
    "too-short phone",
    { business: { phone: "123" } },
    "business.phone",
    "Business phone must be at least 6 digits.",
  ],
  [
    "invalid other phones",
    { business: { otherPhones: "8983269562, call-me" } },
    "business.otherPhones",
    "Other phones must be phone numbers separated by commas.",
  ],
  [
    "too-short WhatsApp number",
    { business: { whatsapp: "12" } },
    "business.whatsapp",
    "WhatsApp number must be a phone number with at least 6 digits.",
  ],
  [
    "script website link",
    { business: { website: "javascript:alert(1)" } },
    "business.website",
    "Business website must be a domain like www.example.com or a full http(s) URL.",
  ],
  [
    "Instagram link without scheme",
    { social: { instagram: "instagram.com/dreamplanet" } },
    "social.instagram",
    "Instagram link must start with http:// or https://.",
  ],
  [
    "social link without scheme",
    { social: { other: [{ label: "Blog", url: "blog.example.com" }] } },
    "social.other.0.url",
    "Social link URL must start with http:// or https://.",
  ],
  [
    "too many social links",
    {
      social: {
        other: Array.from({ length: 11 }, (_, i) => ({ label: `L${i}`, url: "https://x.com" })),
      },
    },
    "social.other",
    "At most 10 social links can be added.",
  ],
  [
    "image URL instead of a media key",
    { seo: { image: "https://cdn.example.com/og.png" } },
    "seo.image",
    "SEO image must be a media key",
  ],
  [
    "data URL in SEO image",
    { seo: { image: "data:image/png;base64,AAAA" } },
    "seo.image",
    "SEO image must be a media key",
  ],
  [
    "relative CTA link",
    { website: { headerCtaLink: "plan" } },
    "website.headerCtaLink",
    "Header CTA link must start with / or http(s)://.",
  ],
  [
    "blank CTA label",
    { website: { headerCtaLabel: "  " } },
    "website.headerCtaLabel",
    "Header CTA label is required.",
  ],
  [
    "negative popup delay",
    { website: { popupDelaySeconds: -1 } },
    "website.popupDelaySeconds",
    "Popup delay can't be negative.",
  ],
  [
    "popup delay above the cap",
    { website: { popupDelaySeconds: 121 } },
    "website.popupDelaySeconds",
    "Popup delay must be 120 seconds or fewer.",
  ],
  [
    "fractional popup delay",
    { website: { popupDelaySeconds: 1.5 } },
    "website.popupDelaySeconds",
    "Popup delay must be a whole number of seconds.",
  ],
  [
    "string popup delay",
    { website: { popupDelaySeconds: "8" } },
    "website.popupDelaySeconds",
    "Popup delay must be a number of seconds.",
  ],
  [
    "too many services",
    { website: { services: Array.from({ length: 21 }, (_, i) => `Service ${i}`) } },
    "website.services",
    "At most 20 services can be listed.",
  ],
  [
    "blank service",
    { website: { services: ["Tours", "  "] } },
    "website.services.1",
    "Service names can't be empty.",
  ],
  ["empty body", {}, "(root)", "Provide at least one settings group to update."],
  ["empty group", { business: {} }, "business", "Provide at least one business field to update."],
];

const unknownFieldUpdates = [
  ["unknown group", { theme: { mode: "dark" } }, "theme"],
  ["unknown business field", { business: { nickname: "DP" } }, "nickname"],
  [
    "unknown social link field",
    { social: { other: [{ label: "Blog", url: "https://x.com", handle: "@dp" }] } },
    "handle",
  ],
];

test("invalid settings are rejected field by field without writing", async () => {
  await withServer(baseSeed(), async ({ request, fake }) => {
    for (const [label, body, path, message] of invalidUpdates) {
      const response = await request("/api/crm/settings", {
        method: "PATCH",
        token: ADMIN_TOKEN,
        body,
      });
      assert.equal(response.status, 400, label);
      assert.equal(response.body.error.code, "VALIDATION_ERROR", label);
      const issues = response.body.error.details ?? [];
      const match = issues.find((issue) => issue.path === path && issue.message.includes(message));
      assert.ok(
        match,
        `${label}: expected an issue at "${path}" containing "${message}", got ${JSON.stringify(issues)}`,
      );
    }

    for (const [label, body, key] of unknownFieldUpdates) {
      const response = await request("/api/crm/settings", {
        method: "PATCH",
        token: ADMIN_TOKEN,
        body,
      });
      assert.equal(response.status, 400, label);
      assert.equal(response.body.error.code, "VALIDATION_ERROR", label);
      const issues = response.body.error.details ?? [];
      const match = issues.find(
        (issue) => issue.path === key && issue.message.includes(`Unrecognized field "${key}".`),
      );
      assert.ok(
        match,
        `${label}: expected an unrecognized-field issue for "${key}", got ${JSON.stringify(issues)}`,
      );
    }

    assert.equal(fake.document("settings", "general"), undefined);
    assert.equal(fake.counts.writes, 0);
  });
});

test("the SEO image must be an existing media key", async () => {
  await withServer(baseSeed(), async ({ request, fake }) => {
    const missing = await request("/api/crm/settings", {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { seo: { image: "no-such-media-key" } },
    });
    assert.equal(missing.status, 400);
    assert.equal(missing.body.error.code, "VALIDATION_ERROR");
    assert.deepEqual(issuePaths(missing), ["seo.image"]);
    assert.match(missing.body.error.details[0].message, /does not exist/);
    assert.equal(fake.document("settings", "general"), undefined);

    const existing = await request("/api/crm/settings", {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { seo: { image: "cover" } },
    });
    assert.equal(existing.status, 200);
    assert.equal(existing.body.data.seo.image, "cover");

    const cleared = await request("/api/crm/settings", {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { seo: { image: "" } },
    });
    assert.equal(cleared.status, 200);
    assert.equal(cleared.body.data.seo.image, "");
    assert.equal(cleared.body.data.seo.title, DEFAULT_SETTINGS.seo.title);
  });
});

test("media used as the SEO image cannot be deleted", async () => {
  await withServer(baseSeed(), async ({ request, fake }) => {
    const saved = await request("/api/crm/settings", {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: { seo: { image: "unused" } },
    });
    assert.equal(saved.status, 200);

    const blocked = await request("/api/crm/media/unused", {
      method: "DELETE",
      token: ADMIN_TOKEN,
    });
    assert.equal(blocked.status, 409);
    assert.equal(blocked.body.error.code, "CONFLICT");
    assert.deepEqual(blocked.body.error.details.usages, ["settings/general (SEO image)"]);
    assert.equal(fake.document("media", "unused").key, "unused");
  });
});

test("restore defaults replaces the stored settings", async () => {
  await withServer(baseSeed(), async ({ request, fake }) => {
    // Restoring before anything was saved creates the singleton with the defaults.
    const firstRestore = await request("/api/crm/settings/restore-defaults", {
      method: "POST",
      token: ADMIN_TOKEN,
    });
    assert.equal(firstRestore.status, 200);
    assert.deepEqual(groupsOf(firstRestore.body.data), DEFAULT_SETTINGS);
    assert.equal(typeof firstRestore.body.data.createdAt, "string");
    assert.equal(fake.document("settings", "general").id, "general");

    const createdAt = firstRestore.body.data.createdAt;

    const changed = await request("/api/crm/settings", {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: {
        business: { name: "Temporary name" },
        social: { instagram: "https://instagram.com/temp" },
        seo: { title: "Temporary title" },
        website: { popupEnabled: false, services: ["One service"] },
      },
    });
    assert.equal(changed.status, 200);
    assert.equal(changed.body.data.business.name, "Temporary name");
    assert.deepEqual(changed.body.data.website.services, ["One service"]);

    const restored = await request("/api/crm/settings/restore-defaults", {
      method: "POST",
      token: ADMIN_TOKEN,
    });
    assert.equal(restored.status, 200);
    assert.deepEqual(groupsOf(restored.body.data), DEFAULT_SETTINGS);
    assert.equal(restored.body.data.createdAt, createdAt);
    assert.deepEqual(groupsOf(fake.document("settings", "general")), DEFAULT_SETTINGS);

    const publicRead = await request("/api/settings");
    assert.deepEqual(publicRead.body.data, DEFAULT_SETTINGS);
    assert.equal(fake.counts.writes, 3);
  });
});

test("settings writes leave unrelated collections untouched", async () => {
  await withServer(baseSeed(), async ({ request, fake }) => {
    const before = {
      destinations: fake.collection("destinations"),
      packages: fake.collection("packages"),
      media: fake.collection("media"),
      admins: fake.collection("admins"),
    };

    const saved = await request("/api/crm/settings", {
      method: "PATCH",
      token: ADMIN_TOKEN,
      body: {
        business: { email: "hello@dreamplanettravel.in" },
        social: { facebook: "https://facebook.com/dreamplanet" },
        seo: { image: "cover" },
        website: { footerCopyright: "© Dream Planet" },
      },
    });
    assert.equal(saved.status, 200);

    const restored = await request("/api/crm/settings/restore-defaults", {
      method: "POST",
      token: ADMIN_TOKEN,
    });
    assert.equal(restored.status, 200);

    assert.deepEqual(fake.collection("destinations"), before.destinations);
    assert.deepEqual(fake.collection("packages"), before.packages);
    assert.deepEqual(fake.collection("media"), before.media);
    assert.deepEqual(fake.collection("admins"), before.admins);
    // Both writes went to the single settings document and nowhere else.
    assert.equal(fake.counts.writes, 2);
    assert.equal(Object.keys(fake.collection("settings")).length, 1);
  });
});
