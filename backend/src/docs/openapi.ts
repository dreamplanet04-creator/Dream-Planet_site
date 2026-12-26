import { analyticsQuerySchema } from "../modules/analytics/analytics.schemas.js";
import { confirmedClientParamsSchema } from "../modules/confirmed-clients/confirmed-clients.schemas.js";
import { destinationListQuerySchema } from "../modules/destinations/destinations.schemas.js";
import { enquiryParamsSchema } from "../modules/enquiries/enquiries.schemas.js";
import { formIdParamsSchema } from "../modules/form-settings/form-settings.schemas.js";
import { uploadMediaQuerySchema } from "../modules/media/media.schemas.js";
import { packageListQuerySchema } from "../modules/packages/packages.schemas.js";
import { paymentParamsSchema } from "../modules/payments/payments.schemas.js";
import { reportQuerySchema } from "../modules/reports/reports.schemas.js";
import {
  reviewImageUploadQuerySchema,
  reviewParamsSchema,
} from "../modules/reviews/reviews.schemas.js";
import { saleParamsSchema } from "../modules/sales/sales.schemas.js";
import { mediaKeyParamsSchema, slugParamsSchema } from "../modules/shared.schemas.js";
import { componentResponses, componentSchemas } from "./openapi-components.js";
import {
  expandParameters,
  itemResponse,
  jsonBody,
  listResponse,
  responseRef,
  schemaResponse,
} from "./openapi-kit.js";
import type {
  JsonSchema,
  OpenApiDocument,
  OperationObject,
  PathsObject,
  RefObject,
  RequestBodyObject,
  ResponseObject,
  SecurityRequirement,
  TagObject,
  ZodSchema,
} from "./openapi-kit.js";

/** Every CRM operation requires the Firebase ID token of an administrator. */
const BEARER_AUTH: SecurityRequirement[] = [{ bearerAuth: [] }];

/**
 * Every failure an operation can return: the HTTP status it uses and the shared
 * `components.responses` entry that describes its `ErrorResponse` body.
 */
const ERRORS = {
  validation: { status: "400", name: "BadRequest" },
  unauthenticated: { status: "401", name: "Unauthenticated" },
  forbidden: { status: "403", name: "Forbidden" },
  notFound: { status: "404", name: "NotFound" },
  conflict: { status: "409", name: "Conflict" },
  payloadTooLarge: { status: "413", name: "PayloadTooLarge" },
  rateLimited: { status: "429", name: "RateLimited" },
  internal: { status: "500", name: "InternalError" },
  unavailable: { status: "503", name: "ServiceUnavailable" },
} as const;

type ErrorKind = keyof typeof ERRORS;

/** Every CRM operation: bad input, missing/invalid token, non-admin caller, unexpected failure. */
const CRM_ERRORS = ["validation", "unauthenticated", "forbidden", "internal"] as const;

/** Public writes add a body size cap and the per-IP rate limit. */
const PUBLIC_WRITE_ERRORS = ["validation", "payloadTooLarge", "rateLimited", "internal"] as const;

/** Signed-in Website form writes also require a valid Firebase ID token. */
const VISITOR_WRITE_ERRORS = [
  "validation",
  "unauthenticated",
  "payloadTooLarge",
  "rateLimited",
  "internal",
] as const;

/**
 * Visitor analytics collection: anonymous page and content views are welcome,
 * while account events (sign-in/sign-out) additionally need a valid ID token.
 */
const VISITOR_EVENT_ERRORS = [
  "validation",
  "unauthenticated",
  "payloadTooLarge",
  "rateLimited",
  "internal",
] as const;

/** Public reads only validate their input. */
const PUBLIC_READ_ERRORS = ["validation", "internal"] as const;

/**
 * Builds an operation's response map: the success response(s) first, then one
 * `$ref` per listed failure, keyed and sorted by status code, so each operation
 * documents only the failures its handler can actually produce.
 */
function responses(
  success: Record<string, ResponseObject>,
  ...errors: readonly ErrorKind[]
): Record<string, ResponseObject | RefObject> {
  const entries = new Map<string, ResponseObject | RefObject>(Object.entries(success));
  for (const kind of errors) {
    const { status, name } = ERRORS[kind];
    entries.set(status, responseRef(name));
  }
  return Object.fromEntries([...entries].sort(([a], [b]) => Number(a) - Number(b)));
}

type OperationInput = Omit<OperationObject, "tags" | "security"> & { tag: string };

/** Public operation: tagged, no security requirement. */
function open({ tag, ...rest }: OperationInput): OperationObject {
  return { ...rest, tags: [tag] };
}

/** CRM operation: tagged and protected by the bearer token. */
function crm({ tag, ...rest }: OperationInput): OperationObject {
  return { ...rest, tags: [tag], security: BEARER_AUTH };
}

/**
 * Website form operation: a non-CRM route that still requires a signed-in
 * Firebase user (any traveller, not an administrator).
 */
function visitor({ tag, ...rest }: OperationInput): OperationObject {
  return { ...rest, tags: [tag], security: BEARER_AUTH };
}

/** Optional authentication: the empty requirement documents that no token is required. */
const OPTIONAL_BEARER_AUTH: SecurityRequirement[] = [{ bearerAuth: [] }, {}];

/**
 * Public operation that also accepts a signed-in Website traveller's token:
 * anonymous calls succeed, and a valid bearer token unlocks the traveller-only
 * events and attributes the event to that account.
 */
function openWithOptionalVisitorToken({ tag, ...rest }: OperationInput): OperationObject {
  return { ...rest, tags: [tag], security: OPTIONAL_BEARER_AUTH };
}

/** Describes the five CRUD endpoints shared by the CRM collections. */
type CrmCrudConfig = {
  /** Operation ids, one per endpoint. */
  operations: { list: string; create: string; get: string; update: string; delete: string };
  /** Singular noun used in summaries and descriptions, e.g. "destination". */
  singular: string;
  /** Plural noun used in the list summary, e.g. "destinations". */
  plural: string;
  /** Collection path relative to the server URL, e.g. `/crm/destinations`. */
  path: string;
  /** Item path relative to the server URL, e.g. `/crm/destinations/{slug}`. */
  itemPath: string;
  /** Path parameter name and the schema its value is validated with. */
  param: string;
  paramSchema: ZodSchema;
  paramDescription: string;
  /** Tag shared by the five operations. */
  tag: string;
  /** Component names for the response payload and the two request bodies. */
  item: string;
  input: string;
  update: string;
  /** Extra failures `POST /` can return (a duplicate slug, key or id). */
  createErrors?: readonly ErrorKind[];
  /** Extra failures `DELETE /{param}` can return (records still referencing it). */
  deleteErrors?: readonly ErrorKind[];
  /** Resource-specific wording for the list, create, read and delete operations. */
  notes?: { list?: string; create?: string; get?: string; delete?: string };
};

/**
 * Builds the five CRUD operations of a CRM collection: list, create, read,
 * partial update and delete. Only the failure kinds a resource can actually
 * return are attached, so reference conflicts (409) appear where they exist.
 */
function crmCrudPaths(config: CrmCrudConfig): PathsObject {
  const itemParameters = expandParameters(config.paramSchema, "path", {
    [config.param]: config.paramDescription,
  });
  const createErrors = config.createErrors ?? [];
  const deleteErrors = config.deleteErrors ?? [];

  return {
    [config.path]: {
      get: crm({
        operationId: config.operations.list,
        tag: config.tag,
        summary: `List every ${config.plural}`,
        description:
          config.notes?.list ?? `Returns every stored ${config.singular}, including drafts.`,
        responses: responses(
          { "200": listResponse(`Every stored ${config.singular}.`, config.item) },
          ...CRM_ERRORS,
        ),
      }),
      post: crm({
        operationId: config.operations.create,
        tag: config.tag,
        summary: `Create a ${config.singular}`,
        description:
          config.notes?.create ??
          `Stores a new ${config.singular} and returns the record as stored.`,
        requestBody: jsonBody(config.input),
        responses: responses(
          { "201": itemResponse(`The stored ${config.singular}.`, config.item) },
          ...CRM_ERRORS,
          ...createErrors,
        ),
      }),
    },
    [config.itemPath]: {
      get: crm({
        operationId: config.operations.get,
        tag: config.tag,
        summary: `Get one ${config.singular}`,
        description:
          config.notes?.get ??
          `Returns the stored ${config.singular} identified by \`${config.param}\`.`,
        parameters: itemParameters,
        responses: responses(
          { "200": itemResponse(`The stored ${config.singular}.`, config.item) },
          ...CRM_ERRORS,
          "notFound",
        ),
      }),
      patch: crm({
        operationId: config.operations.update,
        tag: config.tag,
        summary: `Update a ${config.singular}`,
        description:
          "Partial update: only the fields present in the body are changed. The path parameter identifies the record and cannot be edited.",
        parameters: itemParameters,
        requestBody: jsonBody(config.update),
        responses: responses(
          { "200": itemResponse(`The stored ${config.singular} after the update.`, config.item) },
          ...CRM_ERRORS,
          "notFound",
        ),
      }),
      delete: crm({
        operationId: config.operations.delete,
        tag: config.tag,
        summary: `Delete a ${config.singular}`,
        description:
          config.notes?.delete ??
          `Removes the ${config.singular} and returns the record that was deleted.`,
        parameters: itemParameters,
        responses: responses(
          { "200": itemResponse(`The ${config.singular} that was removed.`, config.item) },
          ...CRM_ERRORS,
          "notFound",
          ...deleteErrors,
        ),
      }),
    },
  };
}

/** Describes the two read-only public endpoints of a published collection. */
type PublicReadConfig = {
  /** Operation ids for the list and the item endpoint. */
  operations: { list: string; get: string };
  /** Collection path relative to the server URL, e.g. `/destinations`. */
  path: string;
  /** Item path relative to the server URL, e.g. `/destinations/{slug}`. */
  itemPath: string;
  param: string;
  paramSchema: ZodSchema;
  paramDescription: string;
  tag: string;
  singular: string;
  plural: string;
  /** Component name of the public payload. */
  component: string;
  /** Optional filter schema of the list endpoint. */
  listQuery?: ZodSchema;
  listQueryDescriptions?: Record<string, string>;
  /** Resource-specific wording for the list and item descriptions. */
  notes?: { list?: string; get?: string };
};

/**
 * Builds the public list/item pair of a published collection. Unpublished
 * records are invisible here; they are only reachable through the CRM routes.
 */
function publicReadPaths(config: PublicReadConfig): PathsObject {
  const list: OperationObject = open({
    operationId: config.operations.list,
    tag: config.tag,
    summary: `List published ${config.plural}`,
    description: config.notes?.list ?? `Returns every published ${config.singular}.`,
    responses: responses(
      { "200": listResponse(`Every published ${config.singular}.`, config.component) },
      ...PUBLIC_READ_ERRORS,
    ),
  });
  if (config.listQuery) {
    list.parameters = expandParameters(
      config.listQuery,
      "query",
      config.listQueryDescriptions ?? {},
    );
  }

  return {
    [config.path]: { get: list },
    [config.itemPath]: {
      get: open({
        operationId: config.operations.get,
        tag: config.tag,
        summary: `Get a published ${config.singular}`,
        description:
          config.notes?.get ??
          `Returns the published ${config.singular} identified by \`${config.param}\`.`,
        parameters: expandParameters(config.paramSchema, "path", {
          [config.param]: config.paramDescription,
        }),
        responses: responses(
          { "200": itemResponse(`The published ${config.singular}.`, config.component) },
          ...PUBLIC_READ_ERRORS,
          "notFound",
        ),
      }),
    },
  };
}

const TAGS: TagObject[] = [
  {
    name: "Health",
    description:
      "Liveness and Firestore connectivity checks. The only anonymous endpoints without the `data` envelope.",
  },
  {
    name: "Auth",
    description: "Identity of the administrator behind the current bearer token.",
  },
  {
    name: "Destinations",
    description:
      "Travel destinations: public reads for the website and CRM management of the full catalogue.",
  },
  {
    name: "Packages",
    description:
      "Tour packages: public reads for the website and CRM management of the full catalogue.",
  },
  {
    name: "Departure Cities",
    description: "Departure cities offered as package origins: public reads and CRM management.",
  },
  {
    name: "Media",
    description:
      "Media library metadata for images and PDFs: public reads, CRM CRUD and raw binary uploads to Cloudflare R2.",
  },
  {
    name: "Form Settings",
    description:
      "Dynamic enquiry form definitions: public reads of published forms and CRM management.",
  },
  {
    name: "Enquiries",
    description: "Website enquiry ingestion and the CRM records behind it.",
  },
  {
    name: "Analytics",
    description:
      "First-party visitor analytics: public event collection and CRM reporting queries.",
  },
  {
    name: "Reviews",
    description:
      "Customer reviews: public reads of published reviews, visitor submissions and review photo uploads, plus CRM management and moderation.",
  },
  {
    name: "Sales",
    description: "Internal sales records. CRM only.",
  },
  {
    name: "Payments",
    description: "Internal payment records linked to sales and enquiries. CRM only.",
  },
  {
    name: "Confirmed Clients",
    description: "Internal confirmed-client records. CRM only.",
  },
  {
    name: "Settings",
    description: "Singleton site settings: business, social, SEO and website groups.",
  },
  {
    name: "Reports",
    description:
      "Read-only business report derived from sales, payments, confirmed clients and enquiries.",
  },
];

const DESCRIPTION = [
  "REST API for the Dream Planet Travel website and CRM. Every route is relative to the server URL and answers JSON.",
  "",
  "**Envelopes.** Successful responses wrap their payload as `{ \"success\": true, \"data\": ... }`. The two health checks are the only exceptions and return their own flat objects. Errors always use `{ \"success\": false, \"error\": { \"code\", \"message\", \"details\"? } }`.",
  "",
  "**Authentication.** Public routes (`/api/health`, the published catalogue reads, `POST /api/analytics/events`, `POST /api/enquiries`, `POST /api/reviews` and `POST /api/reviews/images`) are anonymous. `POST /api/analytics/events` also accepts an optional traveller token: a valid token attributes the event to that account, while an anonymous request (or one carrying a token that no longer verifies) is still recorded. Every `/api/crm/*` route requires a Firebase ID token belonging to an administrator, sent as `Authorization: Bearer <token>`; `POST /api/enquiries`, `POST /api/reviews` and `POST /api/reviews/images` require the token of any signed-in traveller. Missing, expired or invalid tokens return 401 `UNAUTHENTICATED`; a valid token without the admin claim returns 403 `FORBIDDEN`.",
  "",
  "**Validation.** Path parameters, query strings and JSON bodies are validated with Zod. Failures return 400 `VALIDATION_ERROR` with `details` listing `{ path, message }` issues. Malformed JSON returns 400 `BAD_REQUEST`; bodies above a route limit return 413 `BAD_REQUEST`.",
  "",
  "**Rate limits.** The public write routes are limited per client IP and answer 429 `RATE_LIMITED` with a `Retry-After` header when the window is exhausted.",
  "",
  "**Moderation.** Visitor reviews are stored as `pending` and are only returned by the public reads once an administrator publishes them from the CRM.",
].join("\n");

/** Shared wording for the `{slug}` path parameter of the slug-keyed collections. */
const SLUG_DESCRIPTION = "Document id, which is also the URL slug.";
/** Shared wording for the `{key}` path parameter of the media collection. */
const MEDIA_KEY_DESCRIPTION = "Media key, e.g. `gallery-villa-1a2b3c4d`.";

const destinationPublicPaths = publicReadPaths({
  operations: { list: "listPublicDestinations", get: "getPublicDestination" },
  path: "/destinations",
  itemPath: "/destinations/{slug}",
  param: "slug",
  paramSchema: slugParamsSchema,
  paramDescription: SLUG_DESCRIPTION,
  tag: "Destinations",
  singular: "destination",
  plural: "destinations",
  component: "Destination",
  listQuery: destinationListQuerySchema,
  listQueryDescriptions: {
    region: "Restrict the list to one region (`domestic` or `international`).",
  },
  notes: {
    list: "Returns every published destination. Drafts stay hidden until they are published from the CRM.",
    get: "Returns the published destination with this slug. Drafts answer 404.",
  },
});

const packagePublicPaths = publicReadPaths({
  operations: { list: "listPublicPackages", get: "getPublicPackage" },
  path: "/packages",
  itemPath: "/packages/{slug}",
  param: "slug",
  paramSchema: slugParamsSchema,
  paramDescription: SLUG_DESCRIPTION,
  tag: "Packages",
  singular: "package",
  plural: "packages",
  component: "Package",
  listQuery: packageListQuerySchema,
  listQueryDescriptions: {
    destination: "Restrict the list to packages that visit this destination slug.",
    category: "Restrict the list to packages in this category.",
  },
  notes: {
    list: "Returns every published package. Drafts stay hidden until they are published from the CRM.",
    get: "Returns the published package with this slug. Drafts answer 404.",
  },
});

const departureCityPublicPaths = publicReadPaths({
  operations: { list: "listPublicDepartureCities", get: "getPublicDepartureCity" },
  path: "/departure-cities",
  itemPath: "/departure-cities/{slug}",
  param: "slug",
  paramSchema: slugParamsSchema,
  paramDescription: SLUG_DESCRIPTION,
  tag: "Departure Cities",
  singular: "departure city",
  plural: "departure cities",
  component: "DepartureCity",
  notes: {
    list: "Returns every published departure city.",
    get: "Returns the published departure city with this slug. Drafts answer 404.",
  },
});

const mediaPublicPaths = publicReadPaths({
  operations: { list: "listPublicMedia", get: "getPublicMedia" },
  path: "/media",
  itemPath: "/media/{key}",
  param: "key",
  paramSchema: mediaKeyParamsSchema,
  paramDescription: MEDIA_KEY_DESCRIPTION,
  tag: "Media",
  singular: "media record",
  plural: "media records",
  component: "Media",
  notes: {
    list: "Returns every published media record with its resolved public URL.",
    get: "Returns one published media record. Unpublished records answer 404.",
  },
});

const formSettingPublicPaths = publicReadPaths({
  operations: { list: "listPublicFormSettings", get: "getPublicFormSetting" },
  path: "/form-settings",
  itemPath: "/form-settings/{id}",
  param: "id",
  paramSchema: formIdParamsSchema,
  paramDescription: "Identifier of the form definition (its `id` field, e.g. `general`).",
  tag: "Form Settings",
  singular: "form definition",
  plural: "form definitions",
  component: "PublicFormSetting",
  notes: {
    list: "Returns every published enquiry form definition the website can render.",
    get: "Returns one published form definition. Unpublished forms answer 404.",
  },
});

const reviewReadPaths = publicReadPaths({
  operations: { list: "listPublicReviews", get: "getPublicReview" },
  path: "/reviews",
  itemPath: "/reviews/{id}",
  param: "id",
  paramSchema: reviewParamsSchema,
  paramDescription: "Review id (`rev-…`).",
  tag: "Reviews",
  singular: "review",
  plural: "reviews",
  component: "PublicReview",
  notes: {
    list: "Returns every published review in its public shape.",
    get: "Returns one published review. Unpublished reviews answer 404.",
  },
});

/** Raw binary body of the upload routes: the file bytes are the whole request body. */
const BINARY_SCHEMA: JsonSchema = { type: "string", format: "binary" };

/** Raw binary body of the public review photo upload: images only. */
const REVIEW_IMAGE_BODY: RequestBodyObject = {
  description:
    "The photo bytes. `Content-Type` must be one of the listed types and must match the extension in `filename`. The route buffers at most 8 MB.",
  required: true,
  content: {
    "image/jpeg": { schema: BINARY_SCHEMA },
    "image/png": { schema: BINARY_SCHEMA },
    "image/webp": { schema: BINARY_SCHEMA },
  },
};

/**
 * Public reviews: the published reads plus the two visitor write routes. Visitor
 * submissions are never published directly - they are stored as pending and show
 * up on the Website only after the CRM approves them.
 */
const reviewPublicPaths: PathsObject = {
  ...reviewReadPaths,
  "/reviews": {
    ...reviewReadPaths["/reviews"],
    post: visitor({
      operationId: "submitReview",
      tag: "Reviews",
      summary: "Submit a traveller review",
      description:
        "Accepts one review from the public website form. Requires the Firebase ID token of the signed-in Website traveller; the visitor's uid and email are derived from the verified token and stored as `submittedByUid` / `submittedByEmail` (never from the body). The JSON body is capped at 16 KB and requests are rate limited per client IP. Moderation fields are never accepted: the review is stored with status `pending` and `featured: false`, and only a receipt is returned. The referenced destination must exist and every `images` key must be a review photo uploaded through `POST /reviews/images`.",
      requestBody: jsonBody("ReviewSubmission"),
      responses: responses(
        { "201": itemResponse("The review was stored for moderation.", "ReviewReceipt") },
        ...VISITOR_WRITE_ERRORS,
      ),
    }),
  },
  "/reviews/images": {
    post: visitor({
      operationId: "uploadReviewImage",
      tag: "Reviews",
      summary: "Upload a photo for a review",
      description:
        "Sends one review photo as the raw request body, not as multipart form data; only the original file name travels as a query parameter. Requires the Firebase ID token of the signed-in Website traveller. The bytes are checked against the declared content type and the 8 MB image limit before they are written to Cloudflare R2 in the `reviews` folder, and the media record is created only after the write succeeds. Requests are rate limited per client IP. Fails with 503 when R2 storage is not configured.",
      parameters: expandParameters(reviewImageUploadQuerySchema, "query", {
        filename:
          "Original file name including its extension. The extension must match the content type.",
      }),
      requestBody: REVIEW_IMAGE_BODY,
      responses: responses(
        {
          "201": itemResponse(
            "The stored review photo, ready to be referenced by `images`.",
            "ReviewImageReceipt",
          ),
        },
        ...VISITOR_WRITE_ERRORS,
        "unavailable",
      ),
    }),
  },
};

const settingsPublicPaths: PathsObject = {
  "/settings": {
    get: open({
      operationId: "getPublicSettings",
      tag: "Settings",
      summary: "Get the public site settings",
      description:
        "Returns the public subset of the site settings (business, social, SEO and website groups). Built-in defaults are returned when nothing has been saved yet.",
      responses: responses(
        { "200": itemResponse("The public site settings.", "PublicSettings") },
        ...PUBLIC_READ_ERRORS,
      ),
    }),
  },
};

const healthPaths: PathsObject = {
  "/health": {
    get: open({
      operationId: "getHealth",
      tag: "Health",
      summary: "Check that the API is up",
      description:
        "Liveness probe. Answers as soon as the process is serving requests, without touching Firestore. Unlike every other success response, the body is not wrapped in a `data` envelope.",
      responses: responses({
        "200": schemaResponse("The API process is running.", "HealthResponse"),
      }),
    }),
  },
  "/health/firebase": {
    get: open({
      operationId: "getFirebaseHealth",
      tag: "Health",
      summary: "Check the Firestore connection",
      description:
        "Reads a sentinel document to confirm Firestore is reachable. A failed read is reported as a 500 error response.",
      responses: responses(
        {
          "200": schemaResponse(
            "Firestore answered the sentinel read.",
            "FirebaseHealthResponse",
          ),
        },
        "internal",
      ),
    }),
  },
};

const publicWritePaths: PathsObject = {
  "/enquiries": {
    post: visitor({
      operationId: "submitEnquiry",
      tag: "Enquiries",
      summary: "Submit a website enquiry",
      description:
        "Accepts one enquiry from the public website forms. Requires the Firebase ID token of the signed-in Website traveller; the visitor's uid and email are derived from the verified token and stored as `submittedByUid` / `submittedByEmail` (never from the body). The JSON body is capped at 32 KB and requests are rate limited per client IP. The submission is checked against the stored form definition and its references, then stored with status `New` and a server-generated `enq-…` id.",
      requestBody: jsonBody("EnquirySubmission"),
      responses: responses(
        { "201": itemResponse("The enquiry was stored.", "EnquiryReceipt") },
        ...VISITOR_WRITE_ERRORS,
      ),
    }),
  },
  "/analytics/events": {
    post: openWithOptionalVisitorToken({
      operationId: "recordVisitorEvent",
      tag: "Analytics",
      summary: "Record a visitor analytics event",
      description:
        "Collects a single first-party event from the website: `page_view` on every route change, `package_viewed` and `destination_viewed` for catalogue views, `sign_in` / `sign_out` for Firebase account changes, and `enquiry_submitted` / `review_submitted` when a traveller sends a form (`login` and `signup` are the older names for the same account events and remain accepted). The `visitorId` is a random id the browser keeps in localStorage, so anonymous visits are tracked without cookies. Authentication is optional: without a token the event is stored anonymously, and with `Authorization: Bearer <Firebase ID token>` the traveller's uid and email are taken from the verified token — the body's `user.id` is ignored, and `user.name` / `user.email` only fill in the profile (`sign_in`, `sign_out`, `login` and `signup` are rejected with 401 without a valid token, and `login`, `signup` and `sign_in` must carry `user`). The JSON body is capped at 8 KB and requests are rate limited per client IP. The event is stored with a server-side timestamp and a generated `evt-…` id.",
      requestBody: jsonBody("VisitorEventSubmission"),
      responses: responses(
        { "201": itemResponse("The event was recorded.", "VisitorEventReceipt") },
        ...VISITOR_EVENT_ERRORS,
      ),
    }),
  },
};

const crmAuthPaths: PathsObject = {
  "/crm/me": {
    get: crm({
      operationId: "getCurrentAdmin",
      tag: "Auth",
      summary: "Get the signed-in administrator",
      description:
        "Echoes the identity carried by the bearer token. Useful for confirming that a token is valid and carries the admin claim.",
      responses: responses(
        { "200": itemResponse("The authenticated administrator.", "AuthContext") },
        "unauthenticated",
        "forbidden",
        "internal",
      ),
    }),
  },
};

const destinationCrmPaths = crmCrudPaths({
  operations: {
    list: "listDestinations",
    create: "createDestination",
    get: "getDestination",
    update: "updateDestination",
    delete: "deleteDestination",
  },
  singular: "destination",
  plural: "destinations",
  path: "/crm/destinations",
  itemPath: "/crm/destinations/{slug}",
  param: "slug",
  paramSchema: slugParamsSchema,
  paramDescription: SLUG_DESCRIPTION,
  tag: "Destinations",
  item: "Destination",
  input: "DestinationInput",
  update: "DestinationUpdate",
  createErrors: ["conflict"],
  deleteErrors: ["conflict"],
  notes: {
    list: "Returns every destination, including unpublished drafts.",
    create:
      "Stores a destination under the `slug` from the body. Cover image and itinerary PDF references are checked first.",
    get: "Returns the destination with this slug, including unpublished drafts.",
    delete:
      "Removes the destination and returns the deleted record. Fails with 409 while any package or review still references the slug.",
  },
});

const packageCrmPaths = crmCrudPaths({
  operations: {
    list: "listPackages",
    create: "createPackage",
    get: "getPackage",
    update: "updatePackage",
    delete: "deletePackage",
  },
  singular: "package",
  plural: "packages",
  path: "/crm/packages",
  itemPath: "/crm/packages/{slug}",
  param: "slug",
  paramSchema: slugParamsSchema,
  paramDescription: SLUG_DESCRIPTION,
  tag: "Packages",
  item: "Package",
  input: "PackageInput",
  update: "PackageUpdate",
  createErrors: ["conflict"],
  notes: {
    list: "Returns every package, including unpublished drafts.",
    create:
      "Stores a package under the `slug` from the body. Referenced destinations and departure cities must exist and media keys must resolve.",
    get: "Returns the package with this slug, including unpublished drafts.",
  },
});

const departureCityCrmPaths = crmCrudPaths({
  operations: {
    list: "listDepartureCities",
    create: "createDepartureCity",
    get: "getDepartureCity",
    update: "updateDepartureCity",
    delete: "deleteDepartureCity",
  },
  singular: "departure city",
  plural: "departure cities",
  path: "/crm/departure-cities",
  itemPath: "/crm/departure-cities/{slug}",
  param: "slug",
  paramSchema: slugParamsSchema,
  paramDescription: SLUG_DESCRIPTION,
  tag: "Departure Cities",
  item: "DepartureCity",
  input: "DepartureCityInput",
  update: "DepartureCityUpdate",
  createErrors: ["conflict"],
  deleteErrors: ["conflict"],
  notes: {
    list: "Returns every departure city, including unpublished drafts.",
    create:
      "Stores a departure city under the `slug` from the body. The referenced image media key is checked first.",
    get: "Returns the departure city with this slug, including unpublished drafts.",
    delete:
      "Removes the departure city and returns the deleted record. Fails with 409 while any package still uses it as an origin.",
  },
});

const MEDIA_UPLOAD_BODY: RequestBodyObject = {
  description:
    "The file bytes. `Content-Type` must be one of the listed types and must match the `kind` query parameter. The route buffers at most 10 MB.",
  required: true,
  content: {
    "image/jpeg": { schema: BINARY_SCHEMA },
    "image/png": { schema: BINARY_SCHEMA },
    "image/webp": { schema: BINARY_SCHEMA },
    "application/pdf": { schema: BINARY_SCHEMA },
  },
};

const mediaCrmPaths: PathsObject = {
  ...crmCrudPaths({
    operations: {
      list: "listMedia",
      create: "createMedia",
      get: "getMedia",
      update: "updateMedia",
      delete: "deleteMedia",
    },
    singular: "media record",
    plural: "media records",
    path: "/crm/media",
    itemPath: "/crm/media/{key}",
    param: "key",
    paramSchema: mediaKeyParamsSchema,
    paramDescription: MEDIA_KEY_DESCRIPTION,
    tag: "Media",
    item: "Media",
    input: "MediaInput",
    update: "MediaUpdate",
    createErrors: ["conflict"],
    deleteErrors: ["conflict", "unavailable"],
    notes: {
      list: "Returns every media record, published or not, with its resolved public URL.",
      create:
        "Stores a media record under the `key` from the body. Use this to register an object uploaded elsewhere (for example by the migration script); use `POST /crm/media/uploads` to upload file bytes.",
      get: "Returns the media record with this key, published or not, with its resolved public URL.",
      delete:
        "Removes the record, deleting its Cloudflare R2 object first when the record owns one. Fails with 409 while a destination, package, review or setting still references the key, and with 503 when the object must be removed but R2 is not configured.",
    },
  }),
  "/crm/media/uploads": {
    post: crm({
      operationId: "uploadMedia",
      tag: "Media",
      summary: "Upload an image or PDF to the media library",
      description:
        "Sends the file as the raw request body, not as multipart form data; `kind`, `folder`, `filename` and an optional `key` travel as query parameters. The bytes are checked against the declared content type and the kind's size limit (8 MB for images, 10 MB for PDFs) before they are written to Cloudflare R2, and the metadata record is created only after the write succeeds. Fails with 503 when R2 storage is not configured.",
      parameters: expandParameters(uploadMediaQuerySchema, "query", {
        kind: "`image` (JPEG, PNG or WebP) or `pdf`. Selects the allowed content types, folders and size limit.",
        folder:
          "Logical folder inside the library: `destinations`, `packages`, `gallery`, `reviews` or `banners` for images; `itineraries` for PDFs.",
        filename:
          "Original file name including its extension. The extension must match the content type.",
        key: "Optional explicit media key. Generated from the folder and file name when omitted.",
      }),
      requestBody: MEDIA_UPLOAD_BODY,
      responses: responses(
        { "201": itemResponse("The stored media record, published immediately.", "Media") },
        ...CRM_ERRORS,
        "conflict",
        "unavailable",
      ),
    }),
  },
};

const enquiryCrmPaths = crmCrudPaths({
  operations: {
    list: "listEnquiries",
    create: "createEnquiry",
    get: "getEnquiry",
    update: "updateEnquiry",
    delete: "deleteEnquiry",
  },
  singular: "enquiry",
  plural: "enquiries",
  path: "/crm/enquiries",
  itemPath: "/crm/enquiries/{id}",
  param: "id",
  paramSchema: enquiryParamsSchema,
  paramDescription: "Enquiry id (`enq-…`).",
  tag: "Enquiries",
  item: "Enquiry",
  input: "EnquiryInput",
  update: "EnquiryUpdate",
  notes: {
    list: "Returns every stored enquiry, newest first.",
    create:
      "Stores an enquiry under a generated `enq-…` id with an explicit CRM status (defaults to `New`). References are checked; the stored form definition is not applied to CRM-created enquiries.",
    delete: "Removes the enquiry and returns the deleted record.",
  },
});

const reviewCrmPaths = crmCrudPaths({
  operations: {
    list: "listReviews",
    create: "createReview",
    get: "getReview",
    update: "updateReview",
    delete: "deleteReview",
  },
  singular: "review",
  plural: "reviews",
  path: "/crm/reviews",
  itemPath: "/crm/reviews/{id}",
  param: "id",
  paramSchema: reviewParamsSchema,
  paramDescription: "Review id (`rev-…`).",
  tag: "Reviews",
  item: "Review",
  input: "ReviewInput",
  update: "ReviewUpdate",
  notes: {
    list: "Returns every review, published or not, in its full CRM shape.",
    create:
      "Stores a review under a generated `rev-…` id. The referenced destination and every referenced media key are checked first.",
    get: "Returns the review with this id, published or not, in its full CRM shape.",
  },
});

const saleCrmPaths = crmCrudPaths({
  operations: {
    list: "listSales",
    create: "createSale",
    get: "getSale",
    update: "updateSale",
    delete: "deleteSale",
  },
  singular: "sale",
  plural: "sales",
  path: "/crm/sales",
  itemPath: "/crm/sales/{id}",
  param: "id",
  paramSchema: saleParamsSchema,
  paramDescription: "Sale id (`sale-…`).",
  tag: "Sales",
  item: "Sale",
  input: "SaleInput",
  update: "SaleUpdate",
  deleteErrors: ["conflict"],
  notes: {
    list: "Returns every sale, newest first.",
    create:
      "Stores a sale under a generated `sale-…` id. The package reference and the balance between `saleAmount`, `advanceAmount` and any recorded payments are validated first.",
    delete:
      "Removes the sale and returns the deleted record. Fails with 409 while payments are still recorded against it.",
  },
});

const paymentCrmPaths = crmCrudPaths({
  operations: {
    list: "listPayments",
    create: "createPayment",
    get: "getPayment",
    update: "updatePayment",
    delete: "deletePayment",
  },
  singular: "payment",
  plural: "payments",
  path: "/crm/payments",
  itemPath: "/crm/payments/{id}",
  param: "id",
  paramSchema: paymentParamsSchema,
  paramDescription: "Payment id (`payment-…`).",
  tag: "Payments",
  item: "Payment",
  input: "PaymentInput",
  update: "PaymentUpdate",
  notes: {
    list: "Returns every payment, newest first.",
    create:
      "Stores a payment under a generated `payment-…` id. The `saleId` reference and the remaining balance of that sale are validated first.",
  },
});

const confirmedClientCrmPaths = crmCrudPaths({
  operations: {
    list: "listConfirmedClients",
    create: "createConfirmedClient",
    get: "getConfirmedClient",
    update: "updateConfirmedClient",
    delete: "deleteConfirmedClient",
  },
  singular: "confirmed client",
  plural: "confirmed clients",
  path: "/crm/confirmed-clients",
  itemPath: "/crm/confirmed-clients/{id}",
  param: "id",
  paramSchema: confirmedClientParamsSchema,
  paramDescription: "Confirmed client id (`client-…`).",
  tag: "Confirmed Clients",
  item: "ConfirmedClient",
  input: "ConfirmedClientInput",
  update: "ConfirmedClientUpdate",
  notes: {
    list: "Returns every confirmed client, newest first.",
    create:
      "Stores a confirmed client under a generated `client-…` id. The package reference, the travel date range and the balance are validated first.",
  },
});

const formSettingCrmPaths: PathsObject = {
  "/crm/form-settings": {
    get: crm({
      operationId: "listFormSettings",
      tag: "Form Settings",
      summary: "List every form definition",
      description:
        "Returns every stored form definition, published or not. Form definitions can be unpublished or edited but are never deleted.",
      responses: responses(
        { "200": listResponse("Every stored form definition.", "FormSetting") },
        ...CRM_ERRORS,
      ),
    }),
    post: crm({
      operationId: "createFormSetting",
      tag: "Form Settings",
      summary: "Create a form definition",
      description:
        "Stores a form definition under the `id` from the body, which is also the identifier the public form routes use.",
      requestBody: jsonBody("FormSettingInput"),
      responses: responses(
        { "201": itemResponse("The stored form definition.", "FormSetting") },
        ...CRM_ERRORS,
        "conflict",
      ),
    }),
  },
  "/crm/form-settings/{id}": {
    get: crm({
      operationId: "getFormSetting",
      tag: "Form Settings",
      summary: "Get one form definition",
      description: "Returns the form definition with this `id`, published or not.",
      parameters: expandParameters(formIdParamsSchema, "path", {
        id: "Identifier of the form definition (its `id` field, e.g. `general`).",
      }),
      responses: responses(
        { "200": itemResponse("The stored form definition.", "FormSetting") },
        ...CRM_ERRORS,
        "notFound",
      ),
    }),
    patch: crm({
      operationId: "updateFormSetting",
      tag: "Form Settings",
      summary: "Update a form definition",
      description:
        "Partial update: only the fields present in the body are changed. The `id` in the path identifies the record and cannot be edited.",
      parameters: expandParameters(formIdParamsSchema, "path", {
        id: "Identifier of the form definition (its `id` field, e.g. `general`).",
      }),
      requestBody: jsonBody("FormSettingUpdate"),
      responses: responses(
        { "200": itemResponse("The stored form definition after the update.", "FormSetting") },
        ...CRM_ERRORS,
        "notFound",
      ),
    }),
  },
};

const settingsCrmPaths: PathsObject = {
  "/crm/settings": {
    get: crm({
      operationId: "getSettings",
      tag: "Settings",
      summary: "Get the full site settings",
      description:
        "Returns the whole settings document: business details, social links, SEO and website content.",
      responses: responses(
        { "200": itemResponse("The stored site settings.", "Settings") },
        ...CRM_ERRORS,
      ),
    }),
    patch: crm({
      operationId: "updateSettings",
      tag: "Settings",
      summary: "Update the site settings",
      description:
        "Merges the supplied fields into the stored document group by group: any field left out keeps its stored value. `seo.image` must be an existing media key. The first save creates the document.",
      requestBody: jsonBody("SettingsUpdate"),
      responses: responses(
        { "200": itemResponse("The settings document after the merge.", "Settings") },
        ...CRM_ERRORS,
        "conflict",
      ),
    }),
  },
  "/crm/settings/restore-defaults": {
    post: crm({
      operationId: "restoreDefaultSettings",
      tag: "Settings",
      summary: "Restore the default site settings",
      description: "Replaces the stored settings document with the built-in starting values.",
      responses: responses(
        { "200": itemResponse("The restored settings document.", "Settings") },
        ...CRM_ERRORS,
        "conflict",
      ),
    }),
  },
};

const ANALYTICS_QUERY_DESCRIPTIONS: Record<string, string> = {
  from: "First UTC day of the range, `YYYY-MM-DD`. Must be sent together with `to`; omit both to report on the last seven UTC days.",
  to: "Last UTC day of the range, `YYYY-MM-DD`, on or after `from`. The range may span at most 366 days.",
  limit:
    "Maximum number of ranked rows to return (1–50). Used by `GET /crm/analytics/users` (default 50) and `GET /crm/analytics/popular` (default 5).",
};

const ANALYTICS_PARAMETERS = expandParameters(
  analyticsQuerySchema,
  "query",
  ANALYTICS_QUERY_DESCRIPTIONS,
);

const analyticsCrmPaths: PathsObject = {
  "/crm/analytics/summary": {
    get: crm({
      operationId: "getAnalyticsSummary",
      tag: "Analytics",
      summary: "Summarise visitor activity",
      description:
        "Headline visitor totals and daily trend for the range, plus the first day tracking started. `limit` is ignored.",
      parameters: ANALYTICS_PARAMETERS,
      responses: responses(
        { "200": itemResponse("The activity summary for the range.", "AnalyticsSummary") },
        ...CRM_ERRORS,
      ),
    }),
  },
  "/crm/analytics/daily": {
    get: crm({
      operationId: "getDailyActivity",
      tag: "Analytics",
      summary: "Get the daily visitor activity",
      description:
        "One point per UTC day in the range, oldest first, zero-filled so the timeline always covers the whole window. `limit` is ignored.",
      parameters: ANALYTICS_PARAMETERS,
      responses: responses(
        { "200": itemResponse("The daily activity points for the range.", "DailyActivity") },
        ...CRM_ERRORS,
      ),
    }),
  },
  "/crm/analytics/users": {
    get: crm({
      operationId: "getLoggedInUsers",
      tag: "Analytics",
      summary: "List the signed-in users active in the range",
      description:
        "Users who triggered at least one signed-in event inside the range, marked `New` when their first signed-in event falls in the range and `Returning` otherwise. `total` counts every active user before `limit` is applied.",
      parameters: ANALYTICS_PARAMETERS,
      responses: responses(
        { "200": itemResponse("The signed-in users active in the range.", "LoggedInUsersReport") },
        ...CRM_ERRORS,
      ),
    }),
  },
  "/crm/analytics/popular": {
    get: crm({
      operationId: "getPopularContent",
      tag: "Analytics",
      summary: "Get the most viewed destinations and packages",
      description:
        "Destination and package views inside the range, ranked by view count and cut to `limit`. Page views that reference a slug count, as do the dedicated `destination_viewed` and `package_viewed` events.",
      parameters: ANALYTICS_PARAMETERS,
      responses: responses(
        { "200": itemResponse("The most viewed destinations and packages.", "PopularContent") },
        ...CRM_ERRORS,
      ),
    }),
  },
};

const reportCrmPaths: PathsObject = {
  "/crm/reports": {
    get: crm({
      operationId: "getSalesReport",
      tag: "Reports",
      summary: "Get the business report for a date range",
      description:
        "Summarises sales, received payments, confirmed clients and new enquiries over an inclusive range of UTC days. Ranges up to 31 days are bucketed by day, longer ranges by month, and every bucket of the trend is zero-filled. Records without a usable date are counted separately under `undated`.",
      parameters: expandParameters(reportQuerySchema, "query", {
        from: "First UTC day of the range, `YYYY-MM-DD`.",
        to: "Last UTC day of the range, `YYYY-MM-DD`, on or after `from`. The range may span at most 366 days.",
      }),
      responses: responses(
        { "200": itemResponse("The report for the range.", "SalesReport") },
        ...CRM_ERRORS,
      ),
    }),
  },
};

const PATHS: PathsObject = {
  ...destinationPublicPaths,
  ...packagePublicPaths,
  ...departureCityPublicPaths,
  ...mediaPublicPaths,
  ...formSettingPublicPaths,
  ...reviewPublicPaths,
  ...settingsPublicPaths,
  ...healthPaths,
  ...publicWritePaths,
  ...crmAuthPaths,
  ...destinationCrmPaths,
  ...packageCrmPaths,
  ...departureCityCrmPaths,
  ...mediaCrmPaths,
  ...enquiryCrmPaths,
  ...reviewCrmPaths,
  ...saleCrmPaths,
  ...paymentCrmPaths,
  ...confirmedClientCrmPaths,
  ...formSettingCrmPaths,
  ...settingsCrmPaths,
  ...analyticsCrmPaths,
  ...reportCrmPaths,
};

/** The generated OpenAPI 3.0.3 description of this API, served at `GET /api/openapi.json`. */
export const openapiDocument: OpenApiDocument = {
  openapi: "3.0.3",
  info: {
    title: "Dream Planet API",
    version: "1.0.0",
    description: DESCRIPTION,
  },
  servers: [{ url: "/api", description: "The current deployment, relative to the API host." }],
  tags: TAGS,
  paths: PATHS,
  components: {
    securitySchemes: {
      bearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "Firebase ID token",
        description:
          "Firebase ID token sent as `Authorization: Bearer <token>`. Required by every `/crm` route and by the signed-in Website form writes (`POST /enquiries`, `POST /reviews`, `POST /reviews/images`); accepted optionally by `POST /analytics/events`, where a verified token attributes the event to that traveller.",
      },
    },
    schemas: componentSchemas,
    responses: componentResponses,
  },
};
