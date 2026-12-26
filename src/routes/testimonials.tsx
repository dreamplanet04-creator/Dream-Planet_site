import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, useLocation } from "@tanstack/react-router";
import { zodValidator, fallback } from "@tanstack/zod-adapter";
import { z } from "zod";
import { PenLine } from "lucide-react";
import { img } from "@/lib/images";
import {
  destinationLabel,
  filterReviews,
  ratingSummary,
  reviewCategories,
  sortReviews,
  type ReviewSort,
} from "@/lib/reviews";
import { usePublishedReviews } from "@/lib/api/queries";
import { AUTH_REQUIRED_MESSAGE } from "@/lib/auth";
import { useAuth } from "@/hooks/use-auth";
import { useAuthGate } from "@/hooks/use-auth-gate";
import { PageHero } from "@/components/site/PageHero";
import { Reveal } from "@/components/site/Reveal";
import { ReviewCard, Stars } from "@/components/site/ReviewCard";
import { ReviewForm } from "@/components/site/ReviewForm";
import { ReviewTabs } from "@/components/site/ReviewTabs";
import { ReviewQueryNotice } from "@/components/site/ReviewQueryNotice";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const schema = z.object({
  destination: fallback(z.string(), "all").default("all"),
});

export const Route = createFileRoute("/testimonials")({
  validateSearch: zodValidator(schema),
  head: () => ({
    meta: [
      { title: "Traveller Stories & Reviews — Dream Planet" },
      {
        name: "description",
        content:
          "Reviews and photos from Dream Planet travellers — Rajasthan, Kerala, Kashmir, Dubai, Bali, Maldives and more. Share your own journey.",
      },
      { property: "og:title", content: "Traveller Stories — Dream Planet" },
      { property: "og:description", content: "Real journeys, told by the people who took them." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Testimonials,
});

function Testimonials() {
  const reviewsQuery = usePublishedReviews();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { isSignedIn, ready } = useAuth();
  const { requireAuth } = useAuthGate();
  // The home page links here as /testimonials#write to open the form straight away.
  const hash = useLocation({ select: (l) => l.hash });
  const wantsWrite = hash.replace(/^#/, "") === "write";
  const [sort, setSort] = useState<ReviewSort>("newest");
  const [open, setOpen] = useState(false);
  const writeHandled = useRef(false);

  const openReviewForm = () => {
    if (isSignedIn) {
      setOpen(true);
      return;
    }
    requireAuth({ message: AUTH_REQUIRED_MESSAGE, onAuthenticated: () => setOpen(true) });
  };

  useEffect(() => {
    if (!wantsWrite) {
      writeHandled.current = false;
      return;
    }
    if (writeHandled.current || !ready) return;
    writeHandled.current = true;
    if (isSignedIn) setOpen(true);
    else requireAuth({ message: AUTH_REQUIRED_MESSAGE, onAuthenticated: () => setOpen(true) });
  }, [isSignedIn, ready, requireAuth, wantsWrite]);

  const all = useMemo(() => reviewsQuery.data ?? [], [reviewsQuery.data]);
  const categories = useMemo(() => reviewCategories(all), [all]);
  const list = useMemo(
    () => sortReviews(filterReviews(all, search.destination), sort),
    [all, search.destination, sort],
  );
  const summary = useMemo(() => ratingSummary(all), [all]);
  const listTop = useRef<HTMLParagraphElement>(null);

  const setDestination = (destination: string) =>
    navigate({
      to: ".",
      search: (p) => ({ ...p, destination }) as z.infer<typeof schema>,
      replace: true,
    });

  const onOpenChange = (next: boolean) => setOpen(next);

  const refresh = () => {
    setOpen(false);
    requestAnimationFrame(() =>
      listTop.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
    );
  };

  return (
    <>
      <PageHero
        eyebrow="Traveller stories"
        title="Real journeys, told by the people who took them."
        text="Photos, ratings and honest words from travellers who let us plan their holidays — filter by the destination you have in mind."
        image={img.group}
      />

      <section className="mx-auto max-w-7xl px-5 py-16 lg:px-8">
        <ReviewQueryNotice query={reviewsQuery} className="mb-6" showEmpty={false} />
        <Reveal>
          {reviewsQuery.isSuccess && summary.count > 0 && (
            <div className="grid gap-8 rounded-3xl border border-border bg-card p-6 shadow-(--shadow-float) sm:p-8 lg:grid-cols-[minmax(0,auto)_minmax(0,1fr)] lg:items-center lg:gap-14">
              <div className="text-center lg:text-left">
                <p className="font-display text-6xl leading-none">{summary.average.toFixed(1)}</p>
                <Stars
                  value={summary.average}
                  size={18}
                  className="mt-3 justify-center lg:justify-start"
                />
                <p className="mt-2 text-sm text-muted-foreground">
                  {summary.count} traveller {summary.count === 1 ? "story" : "stories"}
                </p>
              </div>
              <div className="space-y-1.5">
                {summary.distribution.map((d) => (
                  <div key={d.stars} className="flex items-center gap-3 text-sm">
                    <span className="w-14 shrink-0 text-muted-foreground">{d.stars} star</span>
                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-secondary">
                      <span
                        className="block h-full rounded-full bg-gold"
                        style={{ width: `${d.share}%` }}
                      />
                    </span>
                    <span className="w-8 shrink-0 text-right text-xs text-muted-foreground">
                      {d.count}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Reveal>

        <div className="mt-10 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 flex-1">
            {reviewsQuery.isSuccess && (
              <ReviewTabs
                tone="light"
                categories={categories}
                active={search.destination}
                onChange={setDestination}
              />
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Sort reviews"
              value={sort}
              onChange={(e) => setSort(e.target.value as ReviewSort)}
              className="rounded-full border border-input bg-card px-4 py-2.5 text-sm"
            >
              <option value="newest">Newest first</option>
              <option value="highest">Highest rated</option>
              <option value="lowest">Lowest rated</option>
            </select>
            <Dialog open={open} onOpenChange={onOpenChange}>
              <button
                type="button"
                onClick={openReviewForm}
                className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/30 transition-transform hover:-translate-y-0.5"
              >
                <PenLine className="h-4 w-4" /> Write a review
              </button>
              <DialogContent className="max-h-[90vh] overflow-y-auto bg-background sm:max-w-lg">
                <DialogHeader>
                  <DialogTitle className="font-display text-3xl font-light">
                    Share your journey
                  </DialogTitle>
                </DialogHeader>
                <ReviewForm defaultDestination={search.destination} onSaved={refresh} />
              </DialogContent>
            </Dialog>
          </div>
        </div>

        <p ref={listTop} className="mt-8 scroll-mt-28 text-sm text-muted-foreground">
          {reviewsQuery.isSuccess
            ? `${list.length} ${list.length === 1 ? "story" : "stories"}${
                search.destination !== "all"
                  ? ` from ${
                      categories.find((category) => category.slug === search.destination)?.label ??
                      destinationLabel(search.destination)
                    }`
                  : ""
              }`
            : ""}
        </p>

        {reviewsQuery.isSuccess && list.length === 0 ? (
          <div className="py-20 text-center">
            <p className="font-display text-4xl font-light">No stories here yet.</p>
            <p className="mt-3 text-muted-foreground">
              Published customer stories will appear here when available. Share your own journey —
              every review is checked by our team before it is published.
            </p>
            <button
              onClick={openReviewForm}
              className="mt-6 inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground"
            >
              <PenLine className="h-4 w-4" /> Write a review
            </button>
          </div>
        ) : reviewsQuery.isSuccess ? (
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((r, i) => (
              <Reveal key={r.id} delay={Math.min(i, 5) * 0.05} className="h-full">
                <ReviewCard review={r} />
              </Reveal>
            ))}
          </div>
        ) : null}

        <p className="mt-12 rounded-2xl bg-secondary px-5 py-4 text-xs leading-relaxed text-muted-foreground">
          Published stories are loaded from approved reviews. New reviews are sent to our team and
          appear on the website once a moderator publishes them.
        </p>
      </section>

      <button
        onClick={openReviewForm}
        aria-label="Write a review"
        className="fixed bottom-5 left-5 z-40 grid h-14 w-14 place-items-center rounded-full bg-primary text-primary-foreground shadow-(--shadow-float) transition-transform hover:scale-105"
      >
        <PenLine className="h-5 w-5" />
      </button>
    </>
  );
}
