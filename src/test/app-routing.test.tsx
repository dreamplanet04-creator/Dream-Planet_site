import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { routeTree } from "@/routeTree.gen";

// Match routes without running loaders or rendering: loaders may need a server or
// network the test run lacks, and jsdom never loads the stylesheets React waits on.
describe("App routing", () => {
  it("matches a page for / instead of falling back to not found", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

    const matches = router.matchRoutes("/");

    expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
  });

  it("matches the dedicated corporate experience route", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

    const matches = router.matchRoutes("/experiences/corporate");

    expect(matches.at(-1)?.routeId).toBe("/experiences/corporate");
  });

  it("matches the dedicated honeymoon experience route", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

    const matches = router.matchRoutes("/experiences/honeymoon");

    expect(matches.at(-1)?.routeId).toBe("/experiences/honeymoon");
  });

  it.each([
    ["/experiences/family", "/experiences/family"],
    ["/experiences/adventure", "/experiences/adventure"],
    ["/experiences/group", "/experiences/group"],
    ["/experiences/luxury", "/experiences/luxury"],
  ])("matches the dedicated experience route %s", (path, routeId) => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

    const matches = router.matchRoutes(path);

    expect(matches.at(-1)?.routeId).toBe(routeId);
  });

  it.each([
    ["/packages", "/packages/"],
    ["/packages/dubai-abu-dhabi-group-tour", "/packages/$slug"],
    ["/destinations", "/destinations"],
  ])("preserves the existing %s route", (path, routeId) => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

    const matches = router.matchRoutes(path);

    expect(matches.at(-1)?.routeId).toBe(routeId);
  });
});
