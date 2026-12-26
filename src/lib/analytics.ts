// Website visitor analytics.
//
// Reports website traffic and key actions to the backend's public collector
// (`POST /api/analytics/events`), which is what the CRM "Website Visitors" page reads.
// Tracking is deliberately fire-and-forget: nothing here may delay a render or a
// navigation, and a failure is never shown to the visitor.
//
// Identity rules mirror the collector's:
// - The visitor id is a stable anonymous id kept in `localStorage`.
// - A visitor is only identified when a Firebase ID token can be minted. The token
//   travels as `Authorization: Bearer …` and the backend derives the account from it;
//   the `user` block in the body only supplies profile details.
// - Email/password accounts stored in this browser (Firebase off) have no token, so
//   their events are recorded anonymously.
//
// Unit tests build a tracker with `createVisitorAnalytics({ fetch: … })`; the shared
// `visitorAnalytics` singleton never sends anything while tests run.

import { apiUrl } from "@/lib/api";

/** Events the Website reports. Account events need a signed-in visitor. */
export type VisitorEventType =
  | "page_view"
  | "package_viewed"
  | "destination_viewed"
  | "sign_in"
  | "sign_out"
  | "enquiry_submitted"
  | "review_submitted";

/** Signed-in traveller details sent with an event. */
export type VisitorIdentity = { id: string; name?: string | undefined; email?: string | undefined };

/** Verified identity of the signed-in visitor, or null when nobody is signed in. */
export type ResolvedIdentity = { token: string; user: VisitorIdentity | null };

/** Minimal transport surface: one JSON POST, the response is ignored. */
export type AnalyticsFetch = (url: string, init: RequestInit) => Promise<unknown>;

/** Minimal storage surface used to remember the anonymous visitor id. */
export type VisitorStorage = Pick<Storage, "getItem" | "setItem">;

export type VisitorAnalyticsDeps = {
  /** Transport for events; omit for `fetch` (never used while tests run), `null` disables. */
  fetch?: AnalyticsFetch | null | undefined;
  storage?: VisitorStorage | null | undefined;
  now?: (() => number) | undefined;
  /** Pathname used when a call does not pass one. */
  currentPath?: (() => string) | undefined;
  resolveIdentity?: (() => Promise<ResolvedIdentity | null>) | undefined;
};

export type VisitorAnalytics = {
  /** Stable anonymous visitor id for this browser. */
  visitorId: () => string;
  trackPageView: (path?: string) => Promise<void>;
  trackPackageView: (slug: string, path?: string) => Promise<void>;
  trackDestinationView: (slug: string, path?: string) => Promise<void>;
  /** One sign-in per signed-in session; needs a valid token, so anonymous calls send nothing. */
  trackSignIn: () => Promise<void>;
  /**
   * Sign-out reported while the token is still valid. `signOut()` in `@/lib/auth`
   * reads the token before clearing the session and passes it here.
   */
  trackSignOut: (token?: Promise<string | null>) => Promise<void>;
  trackEnquirySubmitted: () => Promise<void>;
  trackReviewSubmitted: () => Promise<void>;
};

/** localStorage key holding the anonymous visitor id. */
export const VISITOR_ID_KEY = "dp_visitor_id";

// Limits copied from the collector's schema so a malformed value is never sent.
const VISITOR_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{7,79}$/;
const USER_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_PATH_LENGTH = 200;
const MAX_SLUG_LENGTH = 120;
const MAX_NAME_LENGTH = 120;
const MAX_EMAIL_LENGTH = 254;

/**
 * Events repeated for the same target inside this window are dropped: React Strict
 * Mode re-runs mount effects, while one navigation must stay one event.
 */
const DEDUPE_WINDOW_MS = 1500;
const MAX_TRACKED_TARGETS = 200;

/** Events the collector refuses without a verified ID token. */
const ACCOUNT_EVENTS: ReadonlySet<VisitorEventType> = new Set(["sign_in", "sign_out"]);
/** Account events whose body must also carry the `user` profile block. */
const PROFILE_EVENTS: ReadonlySet<VisitorEventType> = new Set(["sign_in"]);

type VisitorUserPayload = { id: string; name?: string; email?: string };

type EventDraft = {
  eventType: VisitorEventType;
  path?: string | undefined;
  destinationSlug?: string | undefined;
  packageSlug?: string | undefined;
  /** Token read before the session was cleared (sign-out only). */
  token?: Promise<string | null> | undefined;
};

function randomHex(bytes: Uint8Array): string {
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** `v_` plus 32 random hex characters: 34 characters, inside the collector's limits. */
function newVisitorId(): string {
  return `v_${randomHex(new Uint8Array(16))}`;
}

/** Reads the stored visitor id, minting and storing one on the first visit. */
function readVisitorId(storage: VisitorStorage | null): string {
  try {
    const stored = storage?.getItem(VISITOR_ID_KEY) ?? null;
    if (stored && VISITOR_ID_PATTERN.test(stored)) return stored;
  } catch {
    // Storage can be blocked (private mode); fall through and mint an id for this page.
  }
  const created = newVisitorId();
  try {
    storage?.setItem(VISITOR_ID_KEY, created);
  } catch {
    // Keep the in-memory id; the next visit simply mints another one.
  }
  return created;
}

/**
 * Trims a path to what the collector accepts: site-relative, no query string or hash,
 * no whitespace and at most 200 characters. Returns "" when nothing usable is left.
 */
function normalisePath(raw: string): string {
  const withoutQuery = raw.trim().split(/[?#]/, 1)[0] ?? "";
  if (!withoutQuery) return "";
  const rooted = withoutQuery.startsWith("/") ? withoutQuery : `/${withoutQuery}`;
  const cleaned = rooted.replace(/\s+/g, "%20").slice(0, MAX_PATH_LENGTH);
  return cleaned.startsWith("//") ? "" : cleaned;
}

/** Keeps a slug the collector accepts; anything else is dropped instead of failing the event. */
function normaliseSlug(value: string): string {
  const slug = value.trim().toLowerCase();
  return slug.length > 0 && slug.length <= MAX_SLUG_LENGTH && SLUG_PATTERN.test(slug) ? slug : "";
}

/** Body `user` block, or null when the id could not be accepted by the collector. */
function toUserPayload(identity: VisitorIdentity | null): VisitorUserPayload | null {
  if (!identity) return null;
  const id = identity.id.trim();
  if (!USER_ID_PATTERN.test(id)) return null;
  const user: VisitorUserPayload = { id };
  const name = (identity.name ?? "").trim().slice(0, MAX_NAME_LENGTH);
  if (name) user.name = name;
  const email = (identity.email ?? "").trim();
  if (email.length > 0 && email.length <= MAX_EMAIL_LENGTH && EMAIL_PATTERN.test(email)) {
    user.email = email;
  }
  return user;
}

/** `fetch` for real browsers; the shared singleton never touches the network while tests run. */
function defaultFetch(): AnalyticsFetch | null {
  if (import.meta.env.MODE === "test") return null;
  if (typeof fetch !== "function") return null;
  return (url, init) => fetch(url, init);
}

function defaultStorage(): VisitorStorage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

function defaultCurrentPath(): string {
  return typeof window === "undefined" ? "/" : window.location.pathname;
}

/**
 * Mints a Firebase ID token for the signed-in visitor. `@/lib/auth` is imported
 * lazily so that module can report sign-outs through this one without a static
 * import cycle.
 */
async function defaultResolveIdentity(): Promise<ResolvedIdentity | null> {
  const { getSession, requestIdToken } = await import("@/lib/auth");
  const token = await requestIdToken(false);
  if (!token) return null;
  const user = getSession()?.user ?? null;
  return { token, user: user ? { id: user.id, name: user.name, email: user.email } : null };
}

/**
 * Creates a visitor tracker. Every dependency is injectable so tests can drive it
 * with a fake transport, clock, storage and identity.
 */
export function createVisitorAnalytics(deps: VisitorAnalyticsDeps = {}): VisitorAnalytics {
  const send = deps.fetch === undefined ? defaultFetch() : deps.fetch;
  const storage = deps.storage === undefined ? defaultStorage() : deps.storage;
  const now = deps.now ?? (() => Date.now());
  const currentPath = deps.currentPath ?? defaultCurrentPath;
  const resolveIdentity = deps.resolveIdentity ?? defaultResolveIdentity;

  let cachedVisitorId: string | null = null;
  const lastSentAt = new Map<string, number>();

  function visitorId(): string {
    cachedVisitorId ??= readVisitorId(storage);
    return cachedVisitorId;
  }

  /** True the first time a target is seen inside the dedupe window. */
  function shouldSend(target: string): boolean {
    const at = now();
    const previous = lastSentAt.get(target);
    if (previous !== undefined && at - previous < DEDUPE_WINDOW_MS) return false;
    if (lastSentAt.size >= MAX_TRACKED_TARGETS) lastSentAt.clear();
    lastSentAt.set(target, at);
    return true;
  }

  async function track(draft: EventDraft): Promise<void> {
    if (!send) return;
    try {
      const path = normalisePath(draft.path ?? currentPath());
      if (!path) return;

      const destinationSlug = normaliseSlug(draft.destinationSlug ?? "");
      const packageSlug = normaliseSlug(draft.packageSlug ?? "");

      let token: string | null = null;
      let user: VisitorUserPayload | null = null;
      try {
        if (draft.token) {
          token = await draft.token;
        } else {
          const identity = await resolveIdentity();
          if (identity?.token) {
            token = identity.token;
            user = toUserPayload(identity.user);
          }
        }
      } catch {
        // An auth failure must not stop a page view from being counted.
      }

      // The collector refuses account events from anonymous callers: do not even call it.
      if (ACCOUNT_EVENTS.has(draft.eventType) && !token) return;
      // Sign-in events must carry the profile block the collector validates.
      if (PROFILE_EVENTS.has(draft.eventType) && !user) return;
      // Only events that are really sent take up the dedupe slot.
      const target = `${draft.eventType}|${path}|${destinationSlug}|${packageSlug}`;
      if (!shouldSend(target)) return;

      const body = {
        eventType: draft.eventType,
        visitorId: visitorId(),
        path,
        ...(destinationSlug ? { destinationSlug } : {}),
        ...(packageSlug ? { packageSlug } : {}),
        ...(token && user ? { user } : {}),
      };

      await send(apiUrl("/analytics/events"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(body),
        // Let the request finish even if the visitor navigates away straight after.
        keepalive: true,
      });
    } catch {
      // Analytics is best-effort: a failure never reaches the visitor.
    }
  }

  return {
    visitorId,
    trackPageView: (path) => track({ eventType: "page_view", path }),
    trackPackageView: (slug, path) => {
      const packageSlug = normaliseSlug(slug);
      // Without a slug the collector accepts there is no package to count.
      return packageSlug
        ? track({ eventType: "package_viewed", path, packageSlug })
        : Promise.resolve();
    },
    trackDestinationView: (slug, path) => {
      const destinationSlug = normaliseSlug(slug);
      return destinationSlug
        ? track({ eventType: "destination_viewed", path, destinationSlug })
        : Promise.resolve();
    },
    trackSignIn: () => track({ eventType: "sign_in" }),
    trackSignOut: (token) => track({ eventType: "sign_out", token }),
    trackEnquirySubmitted: () => track({ eventType: "enquiry_submitted" }),
    trackReviewSubmitted: () => track({ eventType: "review_submitted" }),
  };
}

/** The tracker the Website uses everywhere. */
export const visitorAnalytics = createVisitorAnalytics();

export const trackPageView = (path?: string): Promise<void> => visitorAnalytics.trackPageView(path);
export const trackPackageView = (slug: string, path?: string): Promise<void> =>
  visitorAnalytics.trackPackageView(slug, path);
export const trackDestinationView = (slug: string, path?: string): Promise<void> =>
  visitorAnalytics.trackDestinationView(slug, path);
export const trackSignIn = (): Promise<void> => visitorAnalytics.trackSignIn();
export const trackSignOut = (token?: Promise<string | null>): Promise<void> =>
  visitorAnalytics.trackSignOut(token);
export const trackEnquirySubmitted = (): Promise<void> => visitorAnalytics.trackEnquirySubmitted();
export const trackReviewSubmitted = (): Promise<void> => visitorAnalytics.trackReviewSubmitted();
