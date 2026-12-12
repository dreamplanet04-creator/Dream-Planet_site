import { useState } from "react";
import { Quote, Star, Trash2 } from "lucide-react";
import { destinationLabel, formatReviewDate, type Review } from "@/lib/reviews";
import { R2Image } from "@/components/site/R2Image";

/** Five stars, filled to the nearest whole rating. */
export function Stars({
  value,
  size = 14,
  className = "",
}: {
  value: number;
  size?: number;
  className?: string;
}) {
  const filled = Math.max(0, Math.min(5, Math.round(value)));
  return (
    <span
      className={`inline-flex items-center gap-0.5 ${className}`}
      role="img"
      aria-label={`${value} out of 5 stars`}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          aria-hidden
          style={{ width: size, height: size }}
          className={n <= filled ? "fill-gold text-gold" : "fill-transparent text-border"}
        />
      ))}
    </span>
  );
}

/**
 * One traveller story. Used by the home-page carousel and the /testimonials grid, so it
 * stays self-contained: photo (plus a thumbnail strip when a review has several), rating,
 * a clamped quote that can be expanded, the traveller's name and the date.
 */
export function ReviewCard({
  review,
  onDelete,
  className = "",
}: {
  review: Review;
  onDelete?: () => void;
  className?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const [active, setActive] = useState(0);
  const photos = review.images.filter(Boolean);
  const image = photos[Math.min(active, photos.length - 1)];
  const long = review.text.length > 150;
  const initials =
    review.name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0] ?? "")
      .join("")
      .toUpperCase() || "DP";
  const place = destinationLabel(review.destination);

  return (
    <article
      className={`group flex h-full flex-col overflow-hidden rounded-2xl bg-card text-foreground shadow-(--shadow-float) transition-transform duration-500 hover:-translate-y-1 ${className}`}
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-secondary">
        {image ? (
          <R2Image
            src={image}
            alt={`${review.name} on the ${place} trip`}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
          />
        ) : (
          <div
            aria-hidden
            className="grid h-full w-full place-items-center bg-ink font-display text-4xl text-gold"
          >
            {initials}
          </div>
        )}
        {photos.length > 1 && (
          <span className="absolute right-3 top-3 rounded-full bg-ink/75 px-2.5 py-1 text-[11px] font-semibold text-ink-foreground backdrop-blur">
            {photos.length} photos
          </span>
        )}
        {review.status === "pending" && (
          <span className="absolute left-3 top-3 rounded-full bg-background/95 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-primary">
            Awaiting approval
          </span>
        )}
      </div>

      {photos.length > 1 && (
        <div className="flex gap-1.5 px-5 pt-3">
          {photos.map((p, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setActive(i)}
              aria-label={`Show photo ${i + 1}`}
              aria-pressed={i === active}
              className={`h-11 w-14 overflow-hidden rounded-md ring-2 transition ${i === active ? "ring-primary" : "ring-transparent opacity-70 hover:opacity-100"}`}
            >
              <R2Image
                src={p}
                alt=""
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover"
              />
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-1 flex-col p-5">
        <h3 className="line-clamp-2 font-display text-xl leading-snug">
          {review.title || "A journey to remember"}
        </h3>
        <div className="mt-2 flex items-center gap-2">
          <Stars value={review.rating} />
          <span className="text-sm text-muted-foreground">({review.rating.toFixed(1)})</span>
        </div>
        <p
          className={`mt-2.5 text-sm leading-relaxed text-muted-foreground ${expanded ? "" : "line-clamp-3"}`}
        >
          <Quote aria-hidden className="mr-1 inline h-3.5 w-3.5 -translate-y-0.5 text-primary" />
          {review.text}
        </p>
        {long && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="mt-1 self-start text-xs font-semibold text-primary underline-offset-2 hover:underline"
          >
            {expanded ? "Show less" : "Show more"}
          </button>
        )}

        <div className="mt-auto pt-4">
          <p className="text-sm font-bold uppercase tracking-wide text-primary">{review.name}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {formatReviewDate(review.createdAt)}
            {review.destination ? ` · ${place}` : ""}
          </p>
          {onDelete && (
            <button
              type="button"
              onClick={onDelete}
              className="mt-2 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-destructive"
            >
              <Trash2 className="h-3 w-3" /> Remove from this device
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
