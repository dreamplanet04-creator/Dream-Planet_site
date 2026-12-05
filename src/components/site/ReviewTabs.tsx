import type { ReviewCategory } from "@/lib/reviews";

/**
 * Horizontal pill filter, as in the reference design: the active pill is filled with the
 * brand red, the rest stay light. Scrolls sideways on small screens.
 */
export function ReviewTabs({
  categories,
  active,
  onChange,
  tone = "dark",
  label = "Filter stories by destination",
}: {
  categories: ReviewCategory[];
  active: string;
  onChange: (slug: string) => void;
  /** "dark" sits on the ink section, "light" sits on the page background. */
  tone?: "dark" | "light";
  label?: string;
}) {
  const idle =
    tone === "dark"
      ? "bg-background/95 text-foreground hover:bg-background"
      : "bg-secondary text-secondary-foreground hover:bg-accent";

  return (
    <div
      className="no-scrollbar flex snap-x gap-2 overflow-x-auto py-1"
      role="group"
      aria-label={label}
    >
      {categories.map((c) => (
        <button
          key={c.slug}
          type="button"
          aria-pressed={active === c.slug}
          onClick={() => onChange(c.slug)}
          className={`shrink-0 snap-start rounded-full px-4 py-2 text-sm transition-colors ${
            active === c.slug
              ? "bg-primary font-semibold text-primary-foreground shadow-lg shadow-primary/25"
              : idle
          }`}
        >
          {c.label}
        </button>
      ))}
    </div>
  );
}
