import { describe, expect, it, vi } from "vitest";
import { apiUrl } from "@/lib/api";
import {
  createVisitorAnalytics,
  VISITOR_ID_KEY,
  visitorAnalytics,
  type AnalyticsFetch,
  type ResolvedIdentity,
  type VisitorAnalyticsDeps,
} from "@/lib/analytics";

const EVENTS_URL = apiUrl("/analytics/events");

// Mirrors the collector's strict schema: any other key would be rejected with a 400.
const ALLOWED_BODY_KEYS = [
  "eventType",
  "visitorId",
  "path",
  "destinationSlug",
  "packageSlug",
  "user",
];
const VISITOR_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{7,79}$/;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

type SentBody = {
  eventType?: string;
  visitorId?: string;
  path?: string;
  destinationSlug?: string;
  packageSlug?: string;
  user?: { id?: string; name?: string; email?: string };
};

type SentHeaders = { "Content-Type"?: string; Authorization?: string };

type SentEvent = {
  url: string;
  init: RequestInit;
  body: SentBody;
  headers: SentHeaders;
};

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key: string): string | null => data.get(key) ?? null,
    setItem: (key: string, value: string): void => {
      data.set(key, value);
    },
    read: (key: string): string | null => data.get(key) ?? null,
  };
}

const SIGNED_IN: ResolvedIdentity = {
  token: "firebase-id-token",
  user: { id: "firebase-uid-1", name: "Asha Menon", email: "asha@example.com" },
};

/** Builds a tracker whose transport, clock, path and identity are all under test control. */
function createHarness(overrides: Partial<VisitorAnalyticsDeps> = {}) {
  const sent: SentEvent[] = [];
  const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
    sent.push({
      url,
      init,
      body: JSON.parse(String(init.body)) as SentBody,
      headers: (init.headers ?? {}) as SentHeaders,
    });
    return { ok: true };
  });
  let clock = 1_000;
  const storage = memoryStorage();
  const tracker = createVisitorAnalytics({
    fetch: fetchMock as unknown as AnalyticsFetch,
    storage,
    now: () => clock,
    currentPath: () => "/",
    resolveIdentity: async () => null,
    ...overrides,
  });
  return {
    tracker,
    storage,
    sent,
    fetchMock,
    advance: (ms: number) => {
      clock += ms;
    },
  };
}

describe("website visitor analytics tracker", () => {
  it("mints one schema-valid anonymous visitor id and reuses it from localStorage", () => {
    const storage = memoryStorage();
    const first = createVisitorAnalytics({ fetch: null, storage });
    const id = first.visitorId();

    expect(id).toMatch(VISITOR_ID_PATTERN);
    expect(storage.read(VISITOR_ID_KEY)).toBe(id);
    expect(first.visitorId()).toBe(id);

    // A later visit reads the stored id instead of counting a new visitor.
    const second = createVisitorAnalytics({ fetch: null, storage });
    expect(second.visitorId()).toBe(id);
  });

  it("replaces a stored visitor id the collector would reject", () => {
    const storage = memoryStorage({ [VISITOR_ID_KEY]: "no spaces allowed" });
    const tracker = createVisitorAnalytics({ fetch: null, storage });

    const id = tracker.visitorId();
    expect(id).toMatch(VISITOR_ID_PATTERN);
    expect(id).not.toBe("no spaces allowed");
    expect(storage.read(VISITOR_ID_KEY)).toBe(id);
  });

  it("posts a page view as an anonymous visitor with no credentials", async () => {
    const { tracker, sent } = createHarness();

    await tracker.trackPageView("/packages");

    expect(sent).toHaveLength(1);
    const [event] = sent;
    expect(event?.url).toBe(EVENTS_URL);
    expect(event?.init.method).toBe("POST");
    expect(event?.init.keepalive).toBe(true);
    expect(event?.headers["Content-Type"]).toBe("application/json");
    expect(event?.headers.Authorization).toBeUndefined();
    expect(event?.body).toEqual({
      eventType: "page_view",
      visitorId: tracker.visitorId(),
      path: "/packages",
    });
    expect(Object.keys(event?.body ?? {}).every((key) => ALLOWED_BODY_KEYS.includes(key))).toBe(
      true,
    );
  });

  it("sends only a path the collector accepts", async () => {
    const { tracker, sent } = createHarness();

    await tracker.trackPageView("/destinations?focus=kerala#top");
    await tracker.trackPageView("about");
    await tracker.trackPageView(`/packages/${"a".repeat(300)}`);
    // Nothing usable: no query-only path, no protocol-relative URL, nothing sent.
    await tracker.trackPageView("?q=1");
    await tracker.trackPageView("//evil.example/landing");
    await tracker.trackPageView("");

    expect(sent.map((event) => event.body.path)).toEqual([
      "/destinations",
      "/about",
      `/packages/${"a".repeat(190)}`,
    ]);
    for (const event of sent) {
      const path = String(event.body.path);
      expect(path.startsWith("/")).toBe(true);
      expect(path.startsWith("//")).toBe(false);
      expect(path.length).toBeLessThanOrEqual(200);
      expect(path).not.toMatch(/\s/);
    }
  });

  it("identifies a signed-in visitor with the bearer token and profile block", async () => {
    const { tracker, sent } = createHarness({ resolveIdentity: async () => SIGNED_IN });

    await tracker.trackPageView("/testimonials");

    const [event] = sent;
    expect(event?.headers.Authorization).toBe("Bearer firebase-id-token");
    expect(event?.body).toEqual({
      eventType: "page_view",
      visitorId: tracker.visitorId(),
      path: "/testimonials",
      user: { id: "firebase-uid-1", name: "Asha Menon", email: "asha@example.com" },
    });
  });

  it("drops profile fields the collector would reject without losing the event", async () => {
    const { tracker, sent } = createHarness({
      resolveIdentity: async () => ({
        token: "firebase-id-token",
        user: { id: "firebase-uid-1", name: "A".repeat(200), email: "not-an-email" },
      }),
    });

    await tracker.trackPageView("/");

    const [event] = sent;
    expect(event?.body.user).toEqual({ id: "firebase-uid-1", name: "A".repeat(120) });
    expect(event?.headers.Authorization).toBe("Bearer firebase-id-token");
    expect(tracker.visitorId()).toMatch(VISITOR_ID_PATTERN);
  });

  it("sends no user block when the account id cannot be accepted", async () => {
    const { tracker, sent } = createHarness({
      resolveIdentity: async () => ({
        token: "firebase-id-token",
        user: { id: "has spaces!", name: "Asha" },
      }),
    });

    await tracker.trackPageView("/");

    const [event] = sent;
    expect(event?.body).toEqual({
      eventType: "page_view",
      visitorId: tracker.visitorId(),
      path: "/",
    });
    expect(event?.headers.Authorization).toBe("Bearer firebase-id-token");
  });

  it("drops an event repeated inside the dedupe window, then sends it again", async () => {
    const { tracker, sent, advance } = createHarness();

    // React Strict Mode runs mount effects twice: that must stay one page view.
    await tracker.trackPageView("/about");
    await tracker.trackPageView("/about");
    expect(sent).toHaveLength(1);

    advance(2_000);
    await tracker.trackPageView("/about");
    expect(sent).toHaveLength(2);

    // A different page is never treated as a repeat.
    await tracker.trackPageView("/contact");
    expect(sent).toHaveLength(3);
  });

  it("counts a sign-in only for a visitor with a verifiable token and profile", async () => {
    const anonymous = createHarness();
    await anonymous.tracker.trackSignIn();
    expect(anonymous.sent).toHaveLength(0);

    // A token without a profile cannot satisfy the collector's sign-in schema.
    const tokenOnly = createHarness({
      resolveIdentity: async () => ({ token: "firebase-id-token", user: null }),
    });
    await tokenOnly.tracker.trackSignIn();
    expect(tokenOnly.sent).toHaveLength(0);

    const signedIn = createHarness({ resolveIdentity: async () => SIGNED_IN });
    await signedIn.tracker.trackSignIn();
    expect(signedIn.sent.map((event) => event.body)).toEqual([
      {
        eventType: "sign_in",
        visitorId: signedIn.tracker.visitorId(),
        path: "/",
        user: { id: "firebase-uid-1", name: "Asha Menon", email: "asha@example.com" },
      },
    ]);
    expect(signedIn.sent[0]?.headers.Authorization).toBe("Bearer firebase-id-token");
  });

  it("counts a sign-out with the token read before the session was cleared", async () => {
    const resolveIdentity = vi.fn(async () => null);
    const { tracker, sent } = createHarness({ resolveIdentity });

    // No token (local-only session, or nobody signed in): nothing is sent.
    await tracker.trackSignOut(Promise.resolve(null));
    expect(sent).toHaveLength(0);

    await tracker.trackSignOut(Promise.resolve("firebase-id-token"));

    const [event] = sent;
    expect(event?.body).toEqual({
      eventType: "sign_out",
      visitorId: tracker.visitorId(),
      path: "/",
    });
    expect(event?.headers.Authorization).toBe("Bearer firebase-id-token");
    expect(resolveIdentity).not.toHaveBeenCalled();
  });

  it("reports package and destination views with their slugs", async () => {
    const { tracker, sent } = createHarness();

    await tracker.trackPackageView("kerala-backwaters", "/packages/kerala-backwaters");
    await tracker.trackDestinationView("Andaman-Islands", "/destinations");
    // A slug the collector would reject is not counted as a view at all.
    await tracker.trackDestinationView("has spaces!", "/destinations");
    await tracker.trackPackageView("", "/packages");

    expect(sent).toHaveLength(2);
    expect(sent.map((event) => event.body)).toEqual([
      {
        eventType: "package_viewed",
        visitorId: tracker.visitorId(),
        path: "/packages/kerala-backwaters",
        packageSlug: "kerala-backwaters",
      },
      {
        eventType: "destination_viewed",
        visitorId: tracker.visitorId(),
        path: "/destinations",
        destinationSlug: "andaman-islands",
      },
    ]);
    expect(SLUG_PATTERN.test(String(sent[1]?.body.destinationSlug))).toBe(true);
  });

  it("uses the visitor's current page for enquiry and review events", async () => {
    const enquiry = createHarness({ currentPath: () => "/contact" });
    await enquiry.tracker.trackEnquirySubmitted();
    expect(enquiry.sent[0]?.body).toEqual({
      eventType: "enquiry_submitted",
      visitorId: enquiry.tracker.visitorId(),
      path: "/contact",
    });

    const review = createHarness({ currentPath: () => "/testimonials" });
    await review.tracker.trackReviewSubmitted();
    expect(review.sent[0]?.body).toEqual({
      eventType: "review_submitted",
      visitorId: review.tracker.visitorId(),
      path: "/testimonials",
    });
  });

  it("never throws when the collector or the identity provider fails", async () => {
    const offline = createHarness({
      fetch: (async () => {
        throw new Error("collector offline");
      }) as unknown as AnalyticsFetch,
    });
    await expect(offline.tracker.trackPageView("/")).resolves.toBeUndefined();

    const failingIdentity = createHarness({
      resolveIdentity: async () => {
        throw new Error("auth unavailable");
      },
    });
    // The page view is still counted, anonymously.
    await failingIdentity.tracker.trackPageView("/");
    expect(failingIdentity.sent[0]?.body.eventType).toBe("page_view");
    expect(failingIdentity.sent[0]?.headers.Authorization).toBeUndefined();
  });

  it("keeps tracking when browser storage is blocked", async () => {
    const blocked = {
      getItem: () => {
        throw new Error("storage blocked");
      },
      setItem: () => {
        throw new Error("storage blocked");
      },
    };
    const { tracker, sent } = createHarness({ storage: blocked });

    const id = tracker.visitorId();
    await tracker.trackPageView("/");
    await tracker.trackPageView("/about");

    expect(id).toMatch(VISITOR_ID_PATTERN);
    expect(sent.map((event) => event.body.visitorId)).toEqual([id, id]);
  });

  it("keeps the shared singleton quiet while tests run", async () => {
    const fetchMock = vi.fn(async () => ({ ok: true }));
    vi.stubGlobal("fetch", fetchMock);
    try {
      expect(import.meta.env.MODE).toBe("test");
      await visitorAnalytics.trackPageView("/");
      await visitorAnalytics.trackPackageView("kerala-backwaters");
      await visitorAnalytics.trackReviewSubmitted();
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
