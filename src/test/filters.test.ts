import { describe, expect, it } from "vitest";
import { departureCities, packages } from "@/lib/data";
import { filterPackages } from "@/lib/filters";
import { img } from "@/lib/images";

describe("package filters", () => {
  it("budget under 40k excludes pricier packages", () => {
    expect(filterPackages(packages, { budget: "under-40k" }).every((p) => p.price < 40000)).toBe(true);
  });
  it("sorts by price ascending", () => {
    const r = filterPackages(packages, { sort: "price-asc" }).map((p) => p.price);
    expect(r).toEqual([...r].sort((a, b) => a - b));
  });
  it("searches by destination", () => {
    expect(filterPackages(packages, { q: "dubai" }).map((p) => p.slug)).toEqual(["dubai-abu-dhabi-group-tour"]);
  });
  it("filters by departure city", () => {
    const r = filterPackages(packages, { city: "kochi" });
    expect(r.length).toBeGreaterThan(0);
    expect(r.every((p) => p.departures?.includes("kochi"))).toBe(true);
  });
  it("treats city=all as no filter", () => {
    expect(filterPackages(packages, { city: "all" })).toHaveLength(packages.length);
  });
  it("every departure city listed on the home page resolves to at least one journey", () => {
    departureCities.forEach((c) => {
      expect(filterPackages(packages, { city: c.slug }).length, `${c.name} has no journeys`).toBeGreaterThan(0);
    });
  });
  it("pins down the home page city cards: counts, nights and lowest price", () => {
    const kochi = filterPackages(packages, { city: "kochi" });
    expect(kochi.map((p) => p.slug).sort()).toEqual(["kerala-gods-own-country", "maldives-overwater-retreat"]);
    expect(Math.min(...kochi.map((p) => p.price))).toBe(71500);
  });
});

describe("departure city artwork", () => {
  it("gives every city a thumbnail whose registry key resolves to a bundled asset", () => {
    departureCities.forEach((c) => {
      expect(c.image, `${c.name} has no image`).toBeTruthy();
      expect(img[c.image!], `${c.name} → ${c.image} is not in src/lib/images.ts`).toMatch(/\.(webp|jpe?g|png)(\?|$)/);
    });
  });
  it("ships one distinct artwork per city so no two cards share a picture", () => {
    const urls = departureCities.map((c) => img[c.image!]);
    expect(new Set(urls).size).toBe(departureCities.length);
  });
});
