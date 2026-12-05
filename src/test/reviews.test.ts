import { beforeEach, describe, expect, it } from "vitest";
import { destinations } from "@/lib/data";
import {
  MAX_REVIEW_PHOTOS,
  destinationLabel,
  filterReviews,
  formatReviewDate,
  mergeReviews,
  ratingSummary,
  reviewCategories,
  seedReviews,
  sortReviews,
} from "@/lib/reviews";
import { deleteReview, listReviews, saveReview } from "@/lib/store";

describe("review helpers", () => {
  it("filters by destination and treats all as no filter", () => {
    expect(filterReviews(seedReviews, "all")).toHaveLength(seedReviews.length);
    const rajasthan = filterReviews(seedReviews, "rajasthan");
    expect(rajasthan.length).toBeGreaterThan(0);
    expect(rajasthan.every((r) => r.destination === "rajasthan")).toBe(true);
  });

  it("builds one pill per reviewed destination, All first, and each pill leads somewhere", () => {
    const cats = reviewCategories(seedReviews);
    expect(cats[0]).toMatchObject({ slug: "all", label: "All", count: seedReviews.length });
    const slugs = cats.slice(1).map((c) => c.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(slugs.every((s) => seedReviews.some((r) => r.destination === s))).toBe(true);
    cats
      .slice(1)
      .forEach((c) =>
        expect(filterReviews(seedReviews, c.slug), `${c.label} is empty`).toHaveLength(c.count),
      );
  });

  it("keeps a pill for a destination saved as free text by an older form", () => {
    const legacy = [{ ...seedReviews[0]!, id: "legacy", destination: "Goa" }];
    expect(reviewCategories(legacy).map((c) => c.slug)).toContain("Goa");
  });

  it("averages ratings and sums the distribution", () => {
    const s = ratingSummary(seedReviews);
    expect(s.count).toBe(seedReviews.length);
    expect(s.average).toBeCloseTo(
      seedReviews.reduce((a, r) => a + r.rating, 0) / seedReviews.length,
      1,
    );
    expect(s.distribution.reduce((a, d) => a + d.count, 0)).toBe(s.count);
    expect(s.distribution.map((d) => d.stars)).toEqual([5, 4, 3, 2, 1]);
  });

  it("sorts newest, highest and lowest", () => {
    const dates = sortReviews(seedReviews, "newest").map((r) => Date.parse(r.createdAt));
    expect(dates).toEqual([...dates].sort((a, b) => b - a));
    const high = sortReviews(seedReviews, "highest").map((r) => r.rating);
    expect(high).toEqual([...high].sort((a, b) => b - a));
    const low = sortReviews(seedReviews, "lowest").map((r) => r.rating);
    expect(low).toEqual([...low].sort((a, b) => a - b));
  });

  it("formats a review date the way the cards show it", () => {
    expect(formatReviewDate("2026-11-15T09:20:00.000Z")).toBe("15 Nov 2026");
    expect(formatReviewDate("not a date")).toBe("");
  });

  it("names a destination slug and falls back for unknown or empty ones", () => {
    expect(destinationLabel("kerala")).toBe("Kerala");
    expect(destinationLabel("goa")).toBe("goa");
    expect(destinationLabel("")).toBe("India & abroad");
  });
});

describe("sample stories", () => {
  it("uses destination slugs the filter pills understand", () => {
    seedReviews.forEach((r) => {
      expect(
        destinations.some((d) => d.slug === r.destination),
        `${r.name} → ${r.destination}`,
      ).toBe(true);
    });
  });

  it("gives every card a usable rating, name, headline and story", () => {
    seedReviews.forEach((r) => {
      expect(r.rating).toBeGreaterThanOrEqual(1);
      expect(r.rating).toBeLessThanOrEqual(5);
      expect(r.name.trim().length).toBeGreaterThan(0);
      expect(r.title.trim().length).toBeGreaterThan(0);
      expect(r.text.length).toBeGreaterThan(40);
    });
  });

  it("ships photos that resolve to bundled assets, never more than the limit", () => {
    seedReviews.forEach((r) => {
      expect(r.images.length, `${r.name} has no photo`).toBeGreaterThan(0);
      expect(r.images.length).toBeLessThanOrEqual(MAX_REVIEW_PHOTOS);
      r.images.forEach((src) => expect(src).toMatch(/\.(jpe?g|png|webp)(\?|$)/));
    });
  });

  it("keeps ids unique", () => {
    expect(new Set(seedReviews.map((r) => r.id)).size).toBe(seedReviews.length);
  });
});

describe("reviews saved on this device", () => {
  beforeEach(() => localStorage.clear());

  const draft = {
    name: "Asha Mhatre",
    rating: 4,
    title: "Calm and green",
    text: "Kerala was calm and green, and the houseboat night was the best part.",
    destination: "kerala",
    images: ["data:image/jpeg;base64,AAA"],
  };

  it("stores a submission as pending, with its photos", () => {
    const saved = saveReview(draft);
    expect(saved.status).toBe("pending");
    const stored = listReviews();
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      name: "Asha Mhatre",
      rating: 4,
      destination: "kerala",
      status: "pending",
    });
    expect(stored[0]!.images).toHaveLength(1);
    expect(Number.isNaN(Date.parse(stored[0]!.createdAt))).toBe(false);
  });

  it("caps photos at the limit and removes a review on request", () => {
    const saved = saveReview({ ...draft, images: ["a", "b", "c", "d", "e"] });
    expect(saved.images).toHaveLength(MAX_REVIEW_PHOTOS);
    expect(deleteReview(saved.id)).toHaveLength(0);
    expect(listReviews()).toHaveLength(0);
  });

  it("mixes saved reviews into the sample stories, newest first", () => {
    const saved = saveReview(draft);
    const merged = mergeReviews(listReviews());
    expect(merged).toHaveLength(seedReviews.length + 1);
    expect(merged.some((r) => r.id === saved.id)).toBe(true);
    const dates = merged.map((r) => Date.parse(r.createdAt));
    expect(dates).toEqual([...dates].sort((a, b) => b - a));
  });

  it("ignores a storage entry that has no story text", () => {
    localStorage.setItem(
      "dp_reviews",
      JSON.stringify([{ id: "broken" }, { id: "ok", text: "A real story.", rating: 9 }]),
    );
    const stored = listReviews();
    expect(stored).toHaveLength(1);
    expect(stored[0]!.rating).toBe(5);
    expect(stored[0]!.images).toEqual([]);
  });
});
