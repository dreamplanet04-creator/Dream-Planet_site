// Local-only data layer (Phase 1). Swap these functions for API/Firestore calls later.
import { MAX_REVIEW_PHOTOS, type NewReview, type Review } from "./reviews";

export type { NewReview, Review };

export type Enquiry = {
  id: string;
  kind: "package" | "contact" | "callback" | "custom";
  createdAt: string;
  [k: string]: string;
};

const REVIEWS_KEY = "dp_reviews";
const ENQUIRIES_KEY = "dp_enquiries";

function read<T>(key: string): T[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(key) ?? "[]") as T[];
  } catch {
    return [];
  }
}
function write<T>(key: string, v: T[]) {
  localStorage.setItem(key, JSON.stringify(v));
}
const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export function saveEnquiry(kind: Enquiry["kind"], data: Record<string, string>): Enquiry {
  const e: Enquiry = { ...data, id: id(), kind, createdAt: new Date().toISOString() };
  write(ENQUIRIES_KEY, [...read<Enquiry>(ENQUIRIES_KEY), e]);
  return e;
}

/**
 * Reviews submitted from this device. Records are normalised on the way out so reviews
 * saved by an older version of the form (free-text destination, no photos) still render.
 */
export function listReviews(): Review[] {
  return read<Partial<Review>>(REVIEWS_KEY)
    .filter(
      (r): r is Partial<Review> & { id: string; text: string } =>
        typeof r?.id === "string" && typeof r.text === "string",
    )
    .map((r) => ({
      id: r.id,
      name: r.name ?? "Traveller",
      rating: Math.min(5, Math.max(1, Math.round(Number(r.rating) || 5))),
      title: r.title ?? "",
      text: r.text,
      destination: r.destination ?? "",
      images: Array.isArray(r.images)
        ? r.images.filter((i): i is string => typeof i === "string")
        : [],
      createdAt: r.createdAt ?? new Date().toISOString(),
      status: "pending" as const,
    }));
}

/**
 * Saves a review on this device and returns it. Throws if the browser's storage is full,
 * so the form can ask for fewer photos instead of losing the submission silently.
 */
export function saveReview(r: NewReview): Review {
  const rev: Review = {
    ...r,
    id: id(),
    images: r.images.slice(0, MAX_REVIEW_PHOTOS),
    status: "pending",
    createdAt: new Date().toISOString(),
  };
  write(REVIEWS_KEY, [...listReviews(), rev]);
  return rev;
}

/** Removes one locally saved review — the visitor's own copy, not an approved story. */
export function deleteReview(reviewId: string): Review[] {
  const rest = listReviews().filter((r) => r.id !== reviewId);
  write(REVIEWS_KEY, rest);
  return rest;
}
