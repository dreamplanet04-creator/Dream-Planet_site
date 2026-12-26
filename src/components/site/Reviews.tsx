import { useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, ChevronLeft, ChevronRight } from "lucide-react";
import { usePublishedReviews } from "@/lib/api/queries";
import { ReviewQueryNotice } from "@/components/site/ReviewQueryNotice";
import { filterReviews, ratingSummary, reviewCategories } from "@/lib/reviews";
import { Eyebrow } from "./Reveal";
import { ReviewCard } from "./ReviewCard";
import { ReviewTabs } from "./ReviewTabs";

/**
 * "Traveller stories" — the home-page carousel. Filter pills above, snapping card row
 * below, and a See all button that hands over to the full /testimonials page.
 */
export function Reviews() {
  const reviewsQuery = usePublishedReviews();
  const [cat, setCat] = useState("all");
  const rail = useRef<HTMLDivElement>(null);

  const all = useMemo(() => reviewsQuery.data ?? [], [reviewsQuery.data]);
  const categories = useMemo(() => reviewCategories(all), [all]);
  const list = useMemo(() => filterReviews(all, cat), [all, cat]);
  const summary = useMemo(() => ratingSummary(all), [all]);

  const go = (dir: number) => {
    const el = rail.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.min(el.clientWidth * 0.85, 640), behavior: "smooth" });
  };

  const pick = (slug: string) => {
    setCat(slug);
    rail.current?.scrollTo({ left: 0, behavior: "smooth" });
  };

  return (
    <section className="relative overflow-hidden bg-ink py-24 text-ink-foreground md:py-28">
      <div
        aria-hidden
        className="pointer-events-none absolute -left-32 top-0 h-80 w-80 rounded-full bg-primary/15 blur-3xl"
      />
      <div className="relative mx-auto max-w-7xl px-5 lg:px-8">
        <div className="text-center">
          <Eyebrow className="justify-center text-gold">Traveller stories</Eyebrow>
          <h2 className="mt-4 text-4xl font-light leading-tight md:text-5xl">
            Dream Planet <em className="text-gold">stories</em>
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-ink-foreground/70">
            {reviewsQuery.isSuccess && summary.count > 0
              ? `${summary.count} published traveller ${
                  summary.count === 1 ? "story is" : "stories are"
                } shared here.`
              : "Published traveller stories from our customers."}
          </p>
        </div>

        <div className="mt-9">
          {reviewsQuery.isSuccess && (
            <ReviewTabs categories={categories} active={cat} onChange={pick} />
          )}
        </div>

        <div className="relative mt-8">
          {list.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => go(-1)}
                aria-label="Previous stories"
                className="absolute -left-2 top-1/2 z-10 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-background text-foreground shadow-lg transition-colors hover:bg-primary hover:text-primary-foreground md:grid"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => go(1)}
                aria-label="More stories"
                className="absolute -right-2 top-1/2 z-10 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-background text-foreground shadow-lg transition-colors hover:bg-primary hover:text-primary-foreground md:grid"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </>
          )}
          <div
            ref={rail}
            className="no-scrollbar flex snap-x snap-mandatory gap-5 overflow-x-auto pb-1"
          >
            {list.map((r) => (
              <div
                key={r.id}
                className="w-[82%] shrink-0 snap-start sm:w-[46%] lg:w-[calc(25%-0.9375rem)]"
              >
                <ReviewCard review={r} />
              </div>
            ))}
          </div>
          {reviewsQuery.isSuccess && all.length > 0 && list.length === 0 && (
            <p className="py-16 text-center text-ink-foreground/70">
              No published stories for this destination yet.
            </p>
          )}
        </div>
        <ReviewQueryNotice query={reviewsQuery} className="mt-6" />

        <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link
            to="/testimonials"
            className="inline-flex items-center gap-2 rounded-full bg-primary px-8 py-3.5 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/30 transition-transform hover:-translate-y-0.5"
          >
            {reviewsQuery.isSuccess ? `See all ${summary.count} stories` : "See all stories"}{" "}
            <ArrowUpRight className="h-4 w-4" />
          </Link>
          <Link
            to="/testimonials"
            hash="write"
            className="rounded-full border border-ink-foreground/25 px-6 py-3.5 text-sm font-semibold text-ink-foreground transition-colors hover:border-gold hover:text-gold"
          >
            Share your story
          </Link>
        </div>
      </div>
    </section>
  );
}
