/** Review display types, API mapping, and pure helpers for published-review views. */
import { destinations, getDest } from "./data";
import { img } from "./images";
import { ApiError } from "./api/client";
import { AUTH_REQUIRED_MESSAGE } from "./auth";
import type { ApiReview, MediaMap } from "./api/content";
import { resolveMediaSource } from "./api/media-resolver";

export type ReviewStatus = "published" | "pending";

export type Review = {
  id: string;
  name: string;
  /** 1–5 whole stars. */
  rating: number;
  title: string;
  text: string;
  /** Destination slug — powers the filter pills and card label. */
  destination: string;
  /** Trip destination typed in by the traveller when it wasn't a listed destination. */
  customDestination?: string;
  /** Resolved published-media URLs or data URLs from local-only drafts. */
  images: string[];
  /** ISO timestamp. */
  createdAt: string;
  /** API reviews are published; locally saved drafts remain pending. */
  status: ReviewStatus;
};

/** What a submission form produces — the store fills in `id`, `createdAt` and `status`. */
export type NewReview = Omit<Review, "id" | "createdAt" | "status">;

export function mapPublishedReview(review: ApiReview, media?: MediaMap): Review {
  return {
    id: review.id,
    name: review.name,
    rating: review.rating,
    title: review.title,
    text: review.text,
    destination: review.destinationId,
    customDestination: review.customDestination ?? "",
    images: review.images.flatMap((key) => {
      const source = resolveMediaSource(key, media);
      return source && source !== key ? [source] : [];
    }),
    createdAt: review.createdAt,
    status: "published",
  };
}

/** Local-only review drafts are capped before being saved in browser storage. */
export const MAX_REVIEW_PHOTOS = 3;

/**
 * Legacy review fixtures retained for helper tests and compatibility only.
 * Public Website review sections use the published Reviews API.
 */
export const seedReviews: Review[] = [
  {
    id: "seed-rajasthan-poduval",
    name: "Mohan Poduval",
    rating: 5,
    title: "Excellent hotels, delicious food",
    text: "We were on the Rajasthan tour from 15 November, started from Ahmedabad. The hotels were clean and comfortable, the food was home-style and plentiful, and the coach was always on time. Deepak bhai handled every small request patiently — my wife's knee made climbing the forts slow, and nobody rushed us once.",
    destination: "rajasthan",
    images: [img.group, img.rajasthan],
    createdAt: "2026-11-15T09:20:00.000Z",
    status: "published",
  },
  {
    id: "seed-bali-kulkarni",
    name: "Anil Kulkarni",
    rating: 5,
    title: "Bali, better than the photos",
    text: "The tour experience was very good and we (my wife and myself) enjoyed a lot. The guide kept the pace easy, the Nusa Penida day was beautifully organised and every transfer was waiting for us before we reached the lobby.",
    destination: "bali",
    images: [img.bali],
    createdAt: "2026-11-22T06:05:00.000Z",
    status: "published",
  },
  {
    id: "seed-dubai-khirsagar",
    name: "Prashant Khirsagar",
    rating: 5,
    title: "Good hotels and food, good vehicles",
    text: "Good hotels and food - good vehicles and skilled drivers. Both the tour leaders were helpful through the trip and the desert safari was the highlight for our children. Burj Khalifa tickets were arranged for the slot we wanted.",
    destination: "dubai",
    images: [img.dubai, img.hero],
    createdAt: "2026-11-16T14:40:00.000Z",
    status: "published",
  },
  {
    id: "seed-kerala-kulkarni",
    name: "Dattatray Kulkarni",
    rating: 5,
    title: "Ten days, planned to the minute",
    text: "Enjoy 10 days tour. Deepak and Omkar tried their level best to get tickets for our train at short notice, and the houseboat night on the backwaters was the best part of the whole holiday. Munnar in the rain was unforgettable.",
    destination: "kerala",
    images: [img.kerala, img.honeymoon],
    createdAt: "2026-11-18T11:10:00.000Z",
    status: "published",
  },
  {
    id: "seed-maldives-sawant",
    name: "Meera Sawant",
    rating: 5,
    title: "Our honeymoon, handled beautifully",
    text: "From the seaplane transfer to the villa upgrade, every detail was checked twice. We only had to decide what to eat. The team even called on the second day to make sure the room was right.",
    destination: "maldives",
    images: [img.maldives],
    createdAt: "2026-10-08T07:30:00.000Z",
    status: "published",
  },
  {
    id: "seed-kashmir-sheikh",
    name: "Zoya & Imran Sheikh",
    rating: 4,
    title: "Kashmir felt safe and personal",
    text: "The houseboat on Dal Lake was lovely and the shikara ride at sunset was worth waking up early for. Gulmarg gondola queues were long in the afternoon, so ask for the first slot — otherwise a genuinely well-planned trip.",
    destination: "kashmir",
    images: [img.kashmir],
    createdAt: "2026-09-27T16:00:00.000Z",
    status: "published",
  },
  {
    id: "seed-andaman-desai",
    name: "Rohan Desai",
    rating: 5,
    title: "Andaman with three generations",
    text: "Travelling with my parents and our six-year-old, we needed a slow itinerary and that is exactly what we got. Havelock was calm, the snorkelling guides were careful with the kids, and the private ferry timings never clashed.",
    destination: "andaman",
    images: [img.andaman],
    createdAt: "2026-11-02T05:45:00.000Z",
    status: "published",
  },
  {
    id: "seed-switzerland-nair",
    name: "Sunita Nair",
    rating: 5,
    title: "Every train connection made",
    text: "Six trains, two cable cars and not one missed connection. The Swiss Travel Pass was explained to us before we left India, and the Jungfrau day was planned for the clearest forecast of our week.",
    destination: "switzerland",
    images: [img.switzerland],
    createdAt: "2026-08-19T12:15:00.000Z",
    status: "published",
  },
  {
    id: "seed-thailand-rane",
    name: "Aditya Rane",
    rating: 4,
    title: "Island hopping, zero stress",
    text: "Phi Phi and Krabi were gorgeous and the longtail boats were booked in advance. The Phuket hotel was a five-minute walk from the beach. Only wish we had one more night in Krabi instead of Bangkok.",
    destination: "thailand",
    images: [img.thailand],
    createdAt: "2026-10-30T08:25:00.000Z",
    status: "published",
  },
  {
    id: "seed-rajasthan-bhosale",
    name: "Kavita Bhosale",
    rating: 5,
    title: "The darshan trip we needed",
    text: "Jaipur with Khatu Shyam Ji was planned around the temple timings, not the other way around. We reached before the morning rush, had a peaceful darshan and were back in Jaipur by evening. The car was spotless.",
    destination: "rajasthan",
    images: [img.rajasthan, img.group],
    createdAt: "2026-11-08T10:00:00.000Z",
    status: "published",
  },
];

/** Destination filter pill. `all` is always first. */
export type ReviewCategory = { slug: string; label: string; count: number };

const CUSTOM_DESTINATION_KEY_PREFIX = "custom:";

/**
 * Filter key for the trip a review is about: the listed destination slug, or
 * `custom:<lowercased text>` when the traveller typed a destination manually.
 */
export function reviewDestinationKey(
  review: Pick<Review, "destination" | "customDestination">,
): string {
  const custom = (review.customDestination ?? "").trim().replace(/\s+/g, " ");
  if (custom) return `${CUSTOM_DESTINATION_KEY_PREFIX}${custom.toLowerCase()}`;
  return review.destination;
}

/** Display name for the trip a review is about (custom text or listed destination name). */
export function reviewDestinationLabel(
  review: Pick<Review, "destination" | "customDestination">,
): string {
  const custom = (review.customDestination ?? "").trim();
  if (custom) return custom;
  return destinationLabel(review.destination);
}

/** Pills derived from the reviews in hand, so a pill never leads to an empty list. */
export function reviewCategories(reviews: Review[]): ReviewCategory[] {
  const counts = new Map<string, { count: number; label: string; listed: boolean }>();
  reviews.forEach((r) => {
    const key = reviewDestinationKey(r);
    const existing = counts.get(key);
    if (existing) {
      existing.count += 1;
      return;
    }
    const custom = (r.customDestination ?? "").trim();
    counts.set(key, {
      count: 1,
      label: custom || destinationLabel(r.destination),
      listed: !custom && destinations.some((d) => d.slug === r.destination),
    });
  });
  const known = destinations
    .filter((d) => counts.has(d.slug))
    .map((d) => ({ slug: d.slug, label: d.name, count: counts.get(d.slug)!.count }));
  // Custom destinations and free-text destinations from older forms still get a
  // pill instead of disappearing from the filters.
  const other = [...counts.entries()]
    .filter(([slug, info]) => !(info.listed && destinations.some((d) => d.slug === slug)))
    .map(([slug, info]) => ({ slug, label: info.label, count: info.count }));
  return [{ slug: "all", label: "All", count: reviews.length }, ...known, ...other];
}

/** Display name for a destination slug (or custom pill key); falls back to the raw value. */
export function destinationLabel(slug: string): string {
  if (!slug) return "India & abroad";
  if (slug.startsWith(CUSTOM_DESTINATION_KEY_PREFIX)) {
    const text = slug.slice(CUSTOM_DESTINATION_KEY_PREFIX.length).trim();
    if (!text) return "India & abroad";
    return text.charAt(0).toUpperCase() + text.slice(1);
  }
  return (
    getDest(slug)?.name ??
    destinations.find((d) => d.name.toLowerCase() === slug.toLowerCase())?.name ??
    slug
  );
}

/** `all` (or an empty value) returns everything; custom trips are matched by their key. */
export function filterReviews(reviews: Review[], destination: string): Review[] {
  if (!destination || destination === "all") return reviews;
  return reviews.filter((r) => reviewDestinationKey(r) === destination);
}

export type ReviewSort = "newest" | "highest" | "lowest";

export function sortReviews(reviews: Review[], sort: ReviewSort): Review[] {
  const byDate = (a: Review, b: Review) => Date.parse(b.createdAt) - Date.parse(a.createdAt);
  const copy = [...reviews];
  if (sort === "highest") return copy.sort((a, b) => b.rating - a.rating || byDate(a, b));
  if (sort === "lowest") return copy.sort((a, b) => a.rating - b.rating || byDate(a, b));
  return copy.sort(byDate);
}

export type RatingSummary = {
  count: number;
  /** One decimal place, 0 when there are no reviews. */
  average: number;
  /** 5 stars down to 1 star. */
  distribution: { stars: number; count: number; share: number }[];
};

export function ratingSummary(reviews: Review[]): RatingSummary {
  const count = reviews.length;
  const total = reviews.reduce((sum, r) => sum + r.rating, 0);
  const average = count ? Math.round((total / count) * 10) / 10 : 0;
  const distribution = [5, 4, 3, 2, 1].map((stars) => {
    const hits = reviews.filter((r) => Math.round(r.rating) === stars).length;
    return { stars, count: hits, share: count ? Math.round((hits / count) * 100) : 0 };
  });
  return { count, average, distribution };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "15 Nov 2026". Built by hand so it renders identically on the server and in tests. */
export function formatReviewDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

/** Legacy helper retained for tests and compatibility; do not use for live review sections. */
export function mergeReviews(mine: Review[]): Review[] {
  return sortReviews([...mine, ...seedReviews], "newest");
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read that photo."));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Could not open that photo."));
    el.src = src;
  });
}

/**
 * Shrinks an uploaded photo before it is stored, so a whole review still fits in
 * localStorage (about 5 MB per browser). Falls back to the untouched data URL wherever
 * canvas is unavailable, and never throws for a photo the browser can read.
 */
export async function compressReviewPhoto(
  file: File,
  maxEdge = 1000,
  quality = 0.72,
): Promise<string> {
  const raw = await readAsDataUrl(file);
  if (typeof document === "undefined") return raw;
  try {
    const el = await loadImage(raw);
    const scale = Math.min(1, maxEdge / Math.max(el.width, el.height));
    const width = Math.round(el.width * scale);
    const height = Math.round(el.height * scale);
    if (!width || !height) return raw;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return raw;
    // JPEG has no alpha channel — paint white first so transparent PNGs don't turn black.
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(el, 0, 0, width, height);
    const compressed = canvas.toDataURL("image/jpeg", quality);
    return compressed.length < raw.length ? compressed : raw;
  } catch {
    return raw;
  }
}

/**
 * Turns a `data:` URL produced by `compressReviewPhoto` back into the bytes that are
 * uploaded to Cloudflare R2. Review photos are never stored as base64 in Firestore.
 */
export function dataUrlToBlob(dataUrl: string): Blob {
  const comma = dataUrl.indexOf(",");
  const header = comma >= 0 ? dataUrl.slice(0, comma) : "";
  const body = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
  const contentType = /^data:([^;,]+)/.exec(header)?.[1] ?? "image/jpeg";
  if (!/;base64/i.test(header)) {
    return new Blob([decodeURIComponent(body)], { type: contentType });
  }
  const binary = atob(body);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return new Blob([bytes], { type: contentType });
}

const REVIEW_PHOTO_EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/**
 * File name sent with an uploaded review photo. The service validates the extension
 * against the content type, so both are taken from the photo itself.
 */
export function reviewPhotoFilename(photo: Blob, index: number): string {
  const extension = REVIEW_PHOTO_EXTENSIONS[photo.type] ?? "jpg";
  return `review-photo-${index + 1}.${extension}`;
}

function validationMessages(details: unknown): string[] {
  if (!Array.isArray(details)) return [];
  const messages: string[] = [];
  for (const issue of details) {
    if (!issue || typeof issue !== "object") continue;
    const message = (issue as { message?: unknown }).message;
    if (typeof message === "string" && message.trim() && !messages.includes(message)) {
      messages.push(message.trim());
    }
  }
  return messages;
}

/** Visitor-facing wording for a failed review submission. */
export function reviewErrorMessage(error: unknown): string {
  const generic = "We couldn't send your review. Please try again in a moment.";
  if (!(error instanceof ApiError)) return generic;
  if (error.status === 401 || error.code === "UNAUTHENTICATED") {
    return AUTH_REQUIRED_MESSAGE;
  }
  if (error.code === "RATE_LIMITED" || error.status === 429) {
    const details = error.details as { retryAfterSeconds?: unknown } | undefined;
    const seconds = typeof details?.retryAfterSeconds === "number" ? details.retryAfterSeconds : 0;
    const wait =
      seconds > 0 ? `in about ${Math.max(1, Math.ceil(seconds / 60))} minute(s)` : "later";
    return `You've already sent us several reviews. Please try again ${wait}.`;
  }
  if (error.status === 0 || error.code === "NETWORK_ERROR") {
    return "We couldn't reach our server. Check your connection and try again — your review is still here.";
  }
  if (error.code === "VALIDATION_ERROR" || error.status === 400) {
    const messages = validationMessages(error.details);
    return messages.length > 0 ? messages.join(" ") : error.message || generic;
  }
  if (error.status >= 500) {
    return "Our review service is briefly unavailable. Please try again in a few minutes.";
  }
  return error.message || generic;
}
