import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, useLocation } from "@tanstack/react-router";
import { zodValidator, fallback } from "@tanstack/zod-adapter";
import { z } from "zod";
import { PenLine } from "lucide-react";
import { toast } from "sonner";
import { img } from "@/lib/images";
import {
  destinationLabel,
  filterReviews,
  mergeReviews,
  ratingSummary,
  reviewCategories,
  sortReviews,
  type ReviewSort,
} from "@/lib/reviews";
import { deleteReview, listReviews, type Review } from "@/lib/store";
import { PageHero } from "@/components/site/PageHero";
import { Reveal } from "@/components/site/Reveal";
import { ReviewCard, Stars } from "@/components/site/ReviewCard";
import { ReviewForm } from "@/components/site/ReviewForm";
import { ReviewTabs } from "@/components/site/ReviewTabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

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
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  // The home page links here as /testimonials#write to open the form straight away.
  const hash = useLocation({ select: (l) => l.hash });
  const wantsWrite = hash.replace(/^#/, "") === "write";
  const [mine, setMine] = useState<Review[]>([]);
  const [sort, setSort] = useState<ReviewSort>("newest");
  const [open, setOpen] = useState(wantsWrite);

  // Reviews live in localStorage, so they are read after mount rather than during SSR.
  useEffect(() => setMine(listReviews()), []);
  useEffect(() => {
    if (wantsWrite) setOpen(true);
  }, [wantsWrite]);

  const all = useMemo(() => mergeReviews(mine), [mine]);
  const categories = useMemo(() => reviewCategories(all), [all]);
  const list = useMemo(
    () => sortReviews(filterReviews(all, search.destination), sort),
    [all, search.destination, sort],
  );
  const summary = useMemo(() => ratingSummary(all), [all]);
  const mineIds = useMemo(() => new Set(mine.map((r) => r.id)), [mine]);
  const listTop = useRef<HTMLParagraphElement>(null);

  const setDestination = (destination: string) =>
    navigate({
      to: ".",
      search: (p) => ({ ...p, destination }) as z.infer<typeof schema>,
      replace: true,
    });

  const onOpenChange = (next: boolean) => setOpen(next);

  const refresh = () => {
    setMine(listReviews());
    setOpen(false);
    // Bring the newly saved story into view instead of leaving the reader at the top.
    requestAnimationFrame(() =>
      listTop.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
    );
  };

  const remove = (reviewId: string) => {
    setMine(deleteReview(reviewId));
    toast.success("Removed from this device.");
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
        <Reveal>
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
        </Reveal>

        <div className="mt-10 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 flex-1">
            <ReviewTabs
              tone="light"
              categories={categories}
              active={search.destination}
              onChange={setDestination}
            />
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
              <DialogTrigger asChild>
                <button className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/30 transition-transform hover:-translate-y-0.5">
                  <PenLine className="h-4 w-4" /> Write a review
                </button>
              </DialogTrigger>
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
          {list.length} {list.length === 1 ? "story" : "stories"}
          {search.destination !== "all" ? ` from ${destinationLabel(search.destination)}` : ""}
        </p>

        {list.length === 0 ? (
          <div className="py-20 text-center">
            <p className="font-display text-4xl font-light">No stories here yet.</p>
            <p className="mt-3 text-muted-foreground">
              Travelled with us? Yours could be the first one on this page.
            </p>
            <button
              onClick={() => setOpen(true)}
              className="mt-6 inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground"
            >
              <PenLine className="h-4 w-4" /> Write the first review
            </button>
          </div>
        ) : (
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((r, i) => (
              <Reveal key={r.id} delay={Math.min(i, 5) * 0.05} className="h-full">
                <ReviewCard
                  review={r}
                  {...(mineIds.has(r.id) ? { onDelete: () => remove(r.id) } : {})}
                />
              </Reveal>
            ))}
          </div>
        )}

        <p className="mt-12 rounded-2xl bg-secondary px-5 py-4 text-xs leading-relaxed text-muted-foreground">
          The stories above ship with the site as samples. Anything you submit is stored on this
          device only — nothing is sent to our team yet, so your review appears marked “awaiting
          approval”. Photos are resized in your browser before saving, and reviews move to a server
          once the review backend is connected.
        </p>
      </section>

      <button
        onClick={() => setOpen(true)}
        aria-label="Write a review"
        className="fixed bottom-5 left-5 z-40 grid h-14 w-14 place-items-center rounded-full bg-primary text-primary-foreground shadow-(--shadow-float) transition-transform hover:scale-105"
      >
        <PenLine className="h-5 w-5" />
      </button>
    </>
  );
}
