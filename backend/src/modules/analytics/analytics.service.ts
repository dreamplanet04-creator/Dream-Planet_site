import { randomUUID } from "node:crypto";
import type { Firestore } from "firebase-admin/firestore";
import { ApiError } from "../../http/api-error.js";
import type { AuthContext } from "../../middleware/authenticate.js";
import { COLLECTIONS } from "../../services/collections.js";
import { createCollectionStore } from "../../services/firestore.service.js";
import {
  isAccountEventType,
  isContentViewEventType,
  MAX_ANALYTICS_RANGE_DAYS,
  visitorEventDocumentSchema,
  visitorUserDocumentSchema,
  type AnalyticsRange,
  type AnalyticsSummary,
  type DailyActivity,
  type DailyActivityPoint,
  type LoggedInUser,
  type LoggedInUsersReport,
  type PopularContent,
  type PopularDestination,
  type PopularPackage,
  type SubmitVisitorEventInput,
  type VisitorEventReceipt,
  type VisitorUserDocument,
} from "./analytics.schemas.js";

const DAY_MS = 86_400_000;

/** UTC calendar day of a stored ISO timestamp (`YYYY-MM-DD`). */
function dayOf(timestamp: string): string {
  return timestamp.slice(0, 10);
}

function isInRange(timestamp: string, range: AnalyticsRange): boolean {
  const day = dayOf(timestamp);
  return day >= range.from && day <= range.to;
}

/** Every UTC day in an inclusive range, oldest first. */
function enumerateDays(range: AnalyticsRange): string[] {
  const days: string[] = [];
  const end = Date.parse(`${range.to}T00:00:00.000Z`);
  let cursor = Date.parse(`${range.from}T00:00:00.000Z`);

  while (cursor <= end && days.length < MAX_ANALYTICS_RANGE_DAYS) {
    days.push(new Date(cursor).toISOString().slice(0, 10));
    cursor += DAY_MS;
  }
  return days;
}

/** Increments a counter map entry by one. */
function bump(map: Map<string, number>, key: string): void {
  map.set(key, (map.get(key) ?? 0) + 1);
}

/** Ranks a counter map by views (descending) then key (ascending). */
function rank(map: Map<string, number>): Array<[string, number]> {
  return [...map.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

export function createAnalyticsService(db: Firestore) {
  const events = createCollectionStore({
    db,
    collectionName: COLLECTIONS.visitorEvents,
    schema: visitorEventDocumentSchema,
  });
  const users = createCollectionStore({
    db,
    collectionName: COLLECTIONS.visitorUsers,
    schema: visitorUserDocumentSchema,
  });

  /** Reads `id -> label` from a catalog collection for display names. */
  async function catalogLabels(collectionName: string, field: string): Promise<Map<string, string>> {
    const snapshot = await db.collection(collectionName).get();
    const labels = new Map<string, string>();
    for (const doc of snapshot.docs) {
      const raw = doc.data()?.[field];
      if (typeof raw === "string" && raw.trim().length > 0) {
        labels.set(doc.id, raw.trim());
      }
    }
    return labels;
  }

  /**
   * Creates or refreshes the signed-in user's profile. Missing or blank profile
   * fields keep the values already stored so a later event never erases them.
   */
  async function upsertUser(
    user: NonNullable<SubmitVisitorEventInput["user"]>,
    seenAt: string,
  ): Promise<void> {
    const existing: VisitorUserDocument | null = await users.get(user.id);
    if (existing) {
      await users.replace(user.id, {
        id: existing.id,
        name: user.name || existing.name,
        email: user.email || existing.email,
        firstSeenAt: existing.firstSeenAt,
        lastSeenAt: seenAt,
      });
      return;
    }
    await users.create(user.id, {
      id: user.id,
      name: user.name ?? "",
      email: user.email ?? "",
      firstSeenAt: seenAt,
      lastSeenAt: seenAt,
    });
  }

  /**
   * Resolves the traveller behind an event. Only a verified Firebase ID token
   * identifies a visitor: the uid always comes from the token, so a body can
   * never claim someone else's account. Anonymous events carry no profile.
   */
  function resolveVisitor(
    input: SubmitVisitorEventInput,
    identity: AuthContext | null,
  ): NonNullable<SubmitVisitorEventInput["user"]> | null {
    if (!identity) return null;
    return {
      id: identity.uid,
      name: input.user?.name ?? "",
      // The token's email is authoritative; the body only fills in a missing one.
      email: identity.email || input.user?.email || "",
    };
  }

  /**
   * Stores a public website event. Server time is authoritative; no IP or token
   * is stored. Account events (sign-in, sign-out) are refused for anonymous
   * callers, and every other event is stored anonymously when no token is sent.
   */
  async function recordEvent(
    input: SubmitVisitorEventInput,
    identity: AuthContext | null = null,
  ): Promise<VisitorEventReceipt> {
    if (isAccountEventType(input.eventType) && !identity) {
      throw ApiError.unauthenticated("Sign-in events require a valid authentication token.");
    }

    const occurredAt = new Date().toISOString();
    const id = `evt-${randomUUID()}`;
    const visitor = resolveVisitor(input, identity);

    await events.create(id, {
      id,
      eventType: input.eventType,
      visitorId: input.visitorId,
      path: input.path,
      destinationSlug: input.destinationSlug ?? "",
      packageSlug: input.packageSlug ?? "",
      userId: visitor?.id ?? "",
      occurredAt,
    });
    if (visitor) await upsertUser(visitor, occurredAt);

    return { id, occurredAt };
  }

  async function getSummary(range: AnalyticsRange): Promise<AnalyticsSummary> {
    const allEvents = await events.list();
    const visitorIds = new Set<string>();
    const visitKeys = new Set<string>();
    const userIds = new Set<string>();
    let pageViews = 0;

    for (const event of allEvents) {
      if (!isInRange(event.occurredAt, range)) continue;
      visitorIds.add(event.visitorId);
      // One "visit" per visitor per UTC day mirrors classic analytics sessions-by-day.
      visitKeys.add(`${event.visitorId}|${dayOf(event.occurredAt)}`);
      if (event.userId) userIds.add(event.userId);
      if (event.eventType === "page_view") pageViews += 1;
    }

    // First-seen is computed across all stored events so "new" means first seen in the range.
    const firstSeen = new Map<string, string>();
    for (const event of allEvents) {
      const seen = firstSeen.get(event.visitorId);
      if (!seen || event.occurredAt < seen) firstSeen.set(event.visitorId, event.occurredAt);
    }
    let newVisitors = 0;
    for (const visitorId of visitorIds) {
      const first = firstSeen.get(visitorId);
      if (first && dayOf(first) >= range.from) newVisitors += 1;
    }

    return {
      range,
      trackingStarted: allEvents.length > 0,
      totals: {
        visits: visitKeys.size,
        uniqueVisitors: visitorIds.size,
        pageViews,
        loggedInUsers: userIds.size,
        newVisitors,
        returningVisitors: visitorIds.size - newVisitors,
      },
    };
  }

  async function getDailyActivity(range: AnalyticsRange): Promise<DailyActivity> {
    const allEvents = await events.list();
    const visitorsByDay = new Map<string, Set<string>>();
    const pageViewsByDay = new Map<string, number>();

    for (const event of allEvents) {
      if (!isInRange(event.occurredAt, range)) continue;
      const day = dayOf(event.occurredAt);
      const bucket = visitorsByDay.get(day) ?? new Set<string>();
      bucket.add(event.visitorId);
      visitorsByDay.set(day, bucket);
      if (event.eventType === "page_view") bump(pageViewsByDay, day);
    }

    const days: DailyActivityPoint[] = enumerateDays(range).map((date) => ({
      date,
      visitors: visitorsByDay.get(date)?.size ?? 0,
      pageViews: pageViewsByDay.get(date) ?? 0,
    }));

    return { range, days };
  }

  async function getLoggedInUsers(
    range: AnalyticsRange,
    limit: number,
  ): Promise<LoggedInUsersReport> {
    const [allEvents, profiles] = await Promise.all([events.list(), users.list()]);
    const profileById = new Map(profiles.map((profile) => [profile.id, profile]));

    // A user is "New" when their very first signed-in event happened inside the range.
    const firstSeenByUser = new Map<string, string>();
    for (const event of allEvents) {
      if (!event.userId) continue;
      const seen = firstSeenByUser.get(event.userId);
      if (!seen || event.occurredAt < seen) firstSeenByUser.set(event.userId, event.occurredAt);
    }

    const active = new Map<string, { pageViews: number; lastSeenAt: string }>();
    for (const event of allEvents) {
      if (!event.userId || !isInRange(event.occurredAt, range)) continue;
      const entry = active.get(event.userId) ?? { pageViews: 0, lastSeenAt: "" };
      if (event.eventType === "page_view") entry.pageViews += 1;
      if (!entry.lastSeenAt || event.occurredAt > entry.lastSeenAt) {
        entry.lastSeenAt = event.occurredAt;
      }
      active.set(event.userId, entry);
    }

    const rows: LoggedInUser[] = [...active.entries()].map(([id, activity]) => {
      const profile = profileById.get(id);
      const firstSeenAt = firstSeenByUser.get(id) ?? activity.lastSeenAt;
      return {
        id,
        name: profile?.name || id,
        email: profile?.email ?? "",
        status: dayOf(firstSeenAt) >= range.from ? "New" : "Returning",
        pageViews: activity.pageViews,
        firstSeenAt,
        lastSeenAt: activity.lastSeenAt,
      };
    });
    rows.sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt) || a.id.localeCompare(b.id));

    return { range, total: rows.length, users: rows.slice(0, limit) };
  }

  async function getPopularContent(range: AnalyticsRange, limit: number): Promise<PopularContent> {
    const allEvents = await events.list();
    const destinationViews = new Map<string, number>();
    const packageViews = new Map<string, number>();

    for (const event of allEvents) {
      // Page views and the dedicated package/destination view events all count as views.
      if (!isContentViewEventType(event.eventType)) continue;
      if (!isInRange(event.occurredAt, range)) continue;
      if (event.destinationSlug) bump(destinationViews, event.destinationSlug);
      if (event.packageSlug) bump(packageViews, event.packageSlug);
    }

    const [destinationNames, packageTitles] = await Promise.all([
      catalogLabels(COLLECTIONS.destinations, "name"),
      catalogLabels(COLLECTIONS.packages, "title"),
    ]);

    const destinations: PopularDestination[] = rank(destinationViews)
      .slice(0, limit)
      .map(([slug, views]) => ({ slug, name: destinationNames.get(slug) ?? slug, views }));
    const packages: PopularPackage[] = rank(packageViews)
      .slice(0, limit)
      .map(([slug, views]) => ({ slug, title: packageTitles.get(slug) ?? slug, views }));

    return { range, destinations, packages };
  }

  return {
    recordEvent,
    getSummary,
    getDailyActivity,
    getLoggedInUsers,
    getPopularContent,
  };
}

export type AnalyticsService = ReturnType<typeof createAnalyticsService>;
