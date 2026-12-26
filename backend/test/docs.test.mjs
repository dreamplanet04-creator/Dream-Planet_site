import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import { createApp } from "../src/app.ts";

// ---------------------------------------------------------------------------
// Stubs: the reference routes never read application data, so the app only
// needs a Firestore stub and a verifier that rejects every token.
// ---------------------------------------------------------------------------

function createStubFirestore() {
  const ref = {
    id: "stub",
    path: "_system/stub",
    async get() {
      return { id: "stub", exists: false, data: () => undefined };
    },
    async create() {
      throw new Error("The reference tests do not write data.");
    },
    async set() {
      throw new Error("The reference tests do not write data.");
    },
    async delete() {
      throw new Error("The reference tests do not write data.");
    },
  };
  return {
    collection: () => ({
      doc: () => ref,
      async get() {
        return { docs: [] };
      },
    }),
    doc: () => ref,
  };
}

async function verifyToken() {
  throw Object.assign(new Error("Invalid token"), { code: "auth/argument-error" });
}

const HTTP_METHODS = ["get", "post", "put", "patch", "delete"];
const API_PREFIX = "/api";
/** The reference routes describe the API but are not part of its contract. */
const DOCS_ROUTES = new Set(["GET /api/docs", "GET /api/openapi.json"]);

function createTestApp() {
  return createApp({ db: createStubFirestore(), verifyToken });
}

async function withServer(run) {
  const app = createTestApp();
  const server = app.listen(0);
  await once(server, "listening");
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  try {
    await run({ app, baseUrl });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

// ---------------------------------------------------------------------------
// Route discovery: walks the Express router stack and lists every registered
// route as `METHOD /path` with `{param}` placeholders.
// ---------------------------------------------------------------------------

function joinPaths(prefix, path) {
  const left = prefix.endsWith("/") ? prefix.slice(0, -1) : prefix;
  const right = path.startsWith("/") ? path : `/${path}`;
  return `${left}${right}` || "/";
}

/** Express 5 layers expose their mount path as `rawPath` and routes as `route`. */
function discoverRoutes(app) {
  const routes = new Set();

  const visit = (stack, prefix) => {
    for (const layer of stack) {
      if (layer.route) {
        const fullPath = joinPaths(prefix, layer.route.path);
        for (const method of Object.keys(layer.route.methods)) {
          routes.add(`${method.toUpperCase()} ${fullPath}`);
        }
      } else if (layer.handle && Array.isArray(layer.handle.stack)) {
        visit(layer.handle.stack, joinPaths(prefix, layer.rawPath));
      }
    }
  };
  visit(app.router.stack, "");

  return [...routes]
    .map((entry) => {
      const [method, fullPath] = entry.split(" ");
      const trimmed =
        fullPath.length > 1 && fullPath.endsWith("/") ? fullPath.slice(0, -1) : fullPath;
      return `${method} ${trimmed.replace(/:([A-Za-z0-9_]+)/g, "{$1}")}`;
    })
    .sort();
}

/** Every documented operation, with its path relative to the `/api` server URL. */
function documentedOperations(document) {
  const operations = [];
  for (const [path, item] of Object.entries(document.paths)) {
    for (const [method, operation] of Object.entries(item)) {
      if (!HTTP_METHODS.includes(method)) continue;
      operations.push({ method: method.toUpperCase(), path, operation });
    }
  }
  return operations;
}

/** Resolves a local JSON pointer (`#/components/schemas/Foo`) inside the document. */
function resolvePointer(document, pointer) {
  return pointer
    .slice(2)
    .split("/")
    .map((segment) => segment.replace(/~1/g, "/").replace(/~0/g, "~"))
    .reduce(
      (node, segment) => (node !== null && typeof node === "object" ? node[segment] : undefined),
      document,
    );
}

/** Collects every `$ref` string used anywhere in the document. */
function collectRefs(node, refs = []) {
  if (Array.isArray(node)) {
    for (const item of node) collectRefs(item, refs);
  } else if (node !== null && typeof node === "object") {
    for (const [key, value] of Object.entries(node)) {
      if (key === "$ref" && typeof value === "string") refs.push(value);
      else collectRefs(value, refs);
    }
  }
  return refs;
}

async function fetchOpenApi(baseUrl) {
  const response = await fetch(`${baseUrl}/api/openapi.json`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^application\/json/);
  return response.json();
}

// ---------------------------------------------------------------------------
// The document
// ---------------------------------------------------------------------------

test("GET /api/openapi.json serves the OpenAPI 3.0.3 document", async () => {
  await withServer(async ({ baseUrl }) => {
    const document = await fetchOpenApi(baseUrl);

    assert.equal(document.openapi, "3.0.3");
    assert.equal(document.info.title, "Dream Planet API");
    assert.equal(document.info.version, "1.0.0");
    assert.ok(document.info.description.length > 100, "the info description explains the envelopes");
    assert.deepEqual(
      document.servers.map((server) => server.url),
      ["/api"],
    );
    assert.equal(document.components.securitySchemes.bearerAuth.type, "http");
    assert.equal(document.components.securitySchemes.bearerAuth.scheme, "bearer");

    assert.ok(document.tags.length > 0, "tags are declared");
    for (const tag of document.tags) {
      assert.equal(typeof tag.name, "string");
      assert.ok(tag.description.length > 0, `tag ${tag.name} has a description`);
    }
    assert.ok(Object.keys(document.components.schemas).length > 20);
    assert.ok(Object.keys(document.components.responses).length > 0);

    const operations = documentedOperations(document);
    assert.ok(operations.length > 0, "the document lists operations");
  });
});

test("every documented operation is well formed", async () => {
  await withServer(async ({ baseUrl }) => {
    const document = await fetchOpenApi(baseUrl);
    const operations = documentedOperations(document);
    const declaredTags = new Set(document.tags.map((tag) => tag.name));
    const seenIds = new Map();

    for (const { method, path, operation } of operations) {
      const label = `${method} ${path}`;

      assert.equal(typeof operation.operationId, "string", `${label} has an operationId`);
      assert.ok(operation.operationId.length > 0, `${label} operationId is not empty`);
      assert.ok(!seenIds.has(operation.operationId), `${label} reuses ${operation.operationId}`);
      seenIds.set(operation.operationId, label);

      assert.ok(operation.summary.length > 0, `${label} has a summary`);
      assert.ok(operation.description.length > 0, `${label} has a description`);

      assert.equal(operation.tags.length, 1, `${label} carries exactly one tag`);
      assert.ok(declaredTags.has(operation.tags[0]), `${label} uses a declared tag`);

      const statuses = Object.keys(operation.responses);
      assert.ok(
        statuses.some((status) => status.startsWith("2")),
        `${label} documents a success status`,
      );

      // Every `{name}` placeholder is declared as a path parameter.
      const placeholders = [...path.matchAll(/\{([^}]+)\}/g)].map((match) => match[1]).sort();
      const declaredPathParams = (operation.parameters ?? [])
        .filter((parameter) => parameter.in === "path")
        .map((parameter) => parameter.name)
        .sort();
      assert.deepEqual(declaredPathParams, placeholders, `${label} declares its path parameters`);
      for (const parameter of operation.parameters ?? []) {
        if (parameter.in === "path") {
          assert.equal(parameter.required, true, `${label} path parameter ${parameter.name}`);
        }
      }
    }

    // Every `$ref` in the document must point at something that exists.
    const refs = collectRefs(document);
    assert.ok(refs.length > 0, "the document uses component references");
    for (const ref of refs) {
      assert.ok(ref.startsWith("#/"), `${ref} is a local reference`);
      assert.notEqual(resolvePointer(document, ref), undefined, `${ref} resolves`);
    }
  });
});

// ---------------------------------------------------------------------------
// Coverage and authentication
// ---------------------------------------------------------------------------

test("the documented operations cover every registered API route", async () => {
  await withServer(async ({ app, baseUrl }) => {
    const document = await fetchOpenApi(baseUrl);

    // The reference routes themselves are the only ones left undocumented.
    const registered = discoverRoutes(app).filter((route) => !DOCS_ROUTES.has(route));
    const documented = documentedOperations(document)
      .map(({ method, path }) => `${method} ${API_PREFIX}${path}`)
      .sort();

    assert.deepEqual(documented, registered);
  });
});

test("CRM and signed-in Website writes require bearer auth while public reads stay anonymous", async () => {
  await withServer(async ({ baseUrl }) => {
    const document = await fetchOpenApi(baseUrl);
    const operations = documentedOperations(document);
    const crmOperations = operations.filter(({ path }) => path.startsWith("/crm/"));
    const publicOperations = operations.filter(({ path }) => !path.startsWith("/crm/"));
    const protectedVisitorOperations = publicOperations.filter(
      ({ method, path }) =>
        method === "POST" &&
        ["/enquiries", "/reviews", "/reviews/images"].includes(path),
    );
    // The analytics collector is public, but a traveller token identifies the event.
    const optionalVisitorOperations = publicOperations.filter(
      ({ method, path }) => method === "POST" && path === "/analytics/events",
    );
    const anonymousPublicOperations = publicOperations.filter(
      (operation) =>
        !protectedVisitorOperations.includes(operation) &&
        !optionalVisitorOperations.includes(operation),
    );

    assert.ok(crmOperations.length > 0, "the document lists CRM operations");
    assert.ok(publicOperations.length > 0, "the document lists public operations");
    assert.equal(protectedVisitorOperations.length, 3, "all sign-in-gated writes are documented");
    assert.equal(optionalVisitorOperations.length, 1, "the analytics collector is documented");

    for (const { method, path, operation } of crmOperations) {
      assert.deepEqual(
        operation.security,
        [{ bearerAuth: [] }],
        `${method} ${path} should require bearerAuth`,
      );
    }
    for (const { method, path, operation } of protectedVisitorOperations) {
      assert.deepEqual(
        operation.security,
        [{ bearerAuth: [] }],
        `${method} ${path} should require a signed-in Website user`,
      );
    }
    for (const { method, path, operation } of optionalVisitorOperations) {
      assert.deepEqual(
        operation.security,
        [{ bearerAuth: [] }, {}],
        `${method} ${path} should accept an optional bearer token`,
      );
    }
    for (const { method, path, operation } of anonymousPublicOperations) {
      assert.equal(
        operation.security,
        undefined,
        `${method} ${path} should not require authentication`,
      );
    }
  });
});

// ---------------------------------------------------------------------------
// The Swagger UI page
// ---------------------------------------------------------------------------

test("GET /api/docs serves the Swagger UI page and its assets", async () => {
  await withServer(async ({ baseUrl }) => {
    // The page loads relative assets, so the bare path redirects to the slashed form.
    const redirect = await fetch(`${baseUrl}/api/docs`, { redirect: "manual" });
    assert.equal(redirect.status, 302);
    assert.equal(redirect.headers.get("location"), "/api/docs/");

    const page = await fetch(`${baseUrl}/api/docs/`);
    assert.equal(page.status, 200);
    assert.match(page.headers.get("content-type") ?? "", /^text\/html/);
    const html = await page.text();
    assert.match(html, /swagger-ui\.css/);
    assert.match(html, /swagger-ui-bundle\.js/);
    assert.match(html, /swagger-ui-init\.js/);
    assert.match(html, /<title>Dream Planet API Reference<\/title>/);

    // The docs CSP allows the bundle's `Function` calls; the rest of the API
    // keeps helmet's strict default.
    const docsCsp = page.headers.get("content-security-policy") ?? "";
    assert.match(docsCsp, /script-src 'self' 'unsafe-eval'/);
    const health = await fetch(`${baseUrl}/api/health`);
    assert.equal(health.status, 200);
    const healthCsp = health.headers.get("content-security-policy") ?? "";
    assert.ok(!healthCsp.includes("unsafe-eval"), "API routes keep the strict CSP");
    assert.match(healthCsp, /script-src 'self'/);

    const stylesheet = await fetch(`${baseUrl}/api/docs/swagger-ui.css`);
    assert.equal(stylesheet.status, 200);
    assert.match(stylesheet.headers.get("content-type") ?? "", /^text\/css/);

    const initializer = await fetch(`${baseUrl}/api/docs/swagger-ui-init.js`);
    assert.equal(initializer.status, 200);
    assert.match(initializer.headers.get("content-type") ?? "", /^(text|application)\/javascript/);
    const script = await initializer.text();
    assert.match(script, /Dream Planet API/, "the initializer embeds the generated document");

    // Unknown asset names fall through to the API's JSON 404 handler.
    const missing = await fetch(`${baseUrl}/api/docs/missing.css`);
    assert.equal(missing.status, 404);
    const body = await missing.json();
    assert.equal(body.error.code, "NOT_FOUND");
  });
});
