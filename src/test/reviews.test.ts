import { beforeEach, describe, expect, it } from "vitest";
import { destinations } from "@/lib/data";
import { ApiError } from "@/lib/api/client";
import {
  MAX_REVIEW_PHOTOS,
  dataUrlToBlob,
  destinationLabel,
  filterReviews,
  formatReviewDate,
  mapPublishedReview,
  mergeReviews,
  ratingSummary,
  reviewCategories,
  reviewDestinationKey,
  reviewDestinationLabel,
  reviewErrorMessage,
  reviewPhotoFilename,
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

  it("maps backend review fields and resolves only available media keys", () => {
    const mapped = mapPublishedReview(
      {
        id: "rev-live",
        name: "Riya Shah",
        rating: 4,
        title: "A thoughtful trip",
        text: "The itinerary was well planned and every transfer was easy.",
        destinationId: "kerala",
        images: ["reviews/kerala.jpg", "reviews/missing.jpg"],
        status: "published",
        featured: false,
        createdAt: "2026-12-01T10:00:00.000Z",
      },
      {
        "reviews/kerala.jpg": {
          key: "reviews/kerala.jpg",
          objectKey: "reviews/kerala.jpg",
          url: "https://cdn.example/reviews/kerala.jpg",
          resolvedUrl: "https://cdn.example/reviews/kerala.jpg",
        },
      },
    );

    expect(mapped).toMatchObject({
      id: "rev-live",
      name: "Riya Shah",
      rating: 4,
      title: "A thoughtful trip",
      text: "The itinerary was well planned and every transfer was easy.",
      destination: "kerala",
      images: ["https://cdn.example/reviews/kerala.jpg"],
      createdAt: "2026-12-01T10:00:00.000Z",
      status: "published",
    });
  });

  it("names a destination slug and falls back for unknown or empty ones", () => {
    expect(destinationLabel("kerala")).toBe("Kerala");
    expect(destinationLabel("goa")).toBe("goa");
    expect(destinationLabel("")).toBe("India & abroad");
  });

  it("maps a custom destination and gives it its own filter pill", () => {
    const custom = mapPublishedReview({
      id: "rev-custom",
      name: "Riya Shah",
      rating: 5,
      title: "Japan at our own pace",
      text: "A long enough story about our custom trip to Japan with the family.",
      destinationId: "",
      customDestination: "Japan",
      images: [],
      status: "published",
      featured: false,
      createdAt: "2026-12-02T10:00:00.000Z",
    });

    expect(custom.destination).toBe("");
    expect(custom.customDestination).toBe("Japan");
    expect(reviewDestinationLabel(custom)).toBe("Japan");
    expect(reviewDestinationKey(custom)).toBe("custom:japan");
    expect(reviewCategories([custom])).toContainEqual({
      slug: "custom:japan",
      label: "Japan",
      count: 1,
    });
    expect(filterReviews([custom], "custom:japan")).toEqual([custom]);
    expect(destinationLabel("custom:japan")).toBe("Japan");
  });

  it("groups custom destinations case-insensitively alongside listed ones", () => {
    const reviews = [
      { ...seedReviews[0]!, id: "a", customDestination: "  New Zealand " },
      { ...seedReviews[0]!, id: "b", customDestination: "new zealand" },
      { ...seedReviews[1]!, id: "c" },
    ];

    const customPill = reviewCategories(reviews).find(
      (category) => category.slug === "custom:new zealand",
    );
    expect(customPill).toMatchObject({ label: "New Zealand", count: 2 });
    expect(filterReviews(reviews, "custom:new zealand")).toHaveLength(2);
    expect(filterReviews(reviews, seedReviews[1]!.destination).map((r) => r.id)).toEqual(["c"]);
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

describe("review photo uploads and error wording", () => {
  function readBytes(blob: Blob): Promise<number[]> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve([...new Uint8Array(reader.result as ArrayBuffer)]);
      reader.onerror = () => reject(new Error("Could not read the blob."));
      reader.readAsArrayBuffer(blob);
    });
  }

  it("turns a compressed data URL back into uploadable bytes", async () => {
    const blob = dataUrlToBlob("data:image/jpeg;base64,AQID");
    expect(blob.type).toBe("image/jpeg");
    expect(blob.size).toBe(3);
    expect(await readBytes(blob)).toEqual([1, 2, 3]);
  });

  it("names an uploaded photo after its own content type", () => {
    expect(reviewPhotoFilename(new Blob(["x"], { type: "image/jpeg" }), 0)).toBe(
      "review-photo-1.jpg",
    );
    expect(reviewPhotoFilename(new Blob(["x"], { type: "image/png" }), 1)).toBe(
      "review-photo-2.png",
    );
    expect(reviewPhotoFilename(new Blob(["x"], { type: "image/webp" }), 2)).toBe(
      "review-photo-3.webp",
    );
  });

  it("explains validation, rate limit, network and server failures", () => {
    expect(
      reviewErrorMessage(
        new ApiError("Body validation failed.", 400, "VALIDATION_ERROR", [
          { path: "text", message: "Review text must be 4000 characters or fewer." },
        ]),
      ),
    ).toBe("Review text must be 4000 characters or fewer.");
    expect(
      reviewErrorMessage(new ApiError("Too many", 429, "RATE_LIMITED", { retryAfterSeconds: 300 })),
    ).toBe("You've already sent us several reviews. Please try again in about 5 minute(s).");
    expect(reviewErrorMessage(new ApiError("offline", 0, "NETWORK_ERROR"))).toMatch(
      /We couldn't reach our server/,
    );
    expect(reviewErrorMessage(new ApiError("boom", 500, "INTERNAL_ERROR"))).toMatch(
      /Our review service is briefly unavailable/,
    );
    expect(reviewErrorMessage(new Error("something odd"))).toBe(
      "We couldn't send your review. Please try again in a moment.",
    );
    expect(reviewErrorMessage(new ApiError("Expired", 401, "UNAUTHENTICATED"))).toBe(
      "Please sign in to continue.",
    );
  });
});
