import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowDown, ArrowRight, ArrowUpRight, Compass, Gem, Sparkles } from "lucide-react";
import { EnquiryDialog } from "@/components/site/EnquiryDialog";
import { LuxuryEnquiryForm } from "@/components/site/LuxuryEnquiryForm";
import { PackageCard } from "@/components/site/PackageCard";
import { R2Image } from "@/components/site/R2Image";
import { ReviewCard } from "@/components/site/ReviewCard";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { useSessionEnquiryDialog } from "@/hooks/useSessionEnquiryDialog";
import {
  useDestinations,
  useEnquiryFormSetting,
  usePackages,
  usePublishedReviews,
} from "@/lib/api/queries";
import { configuredCopy } from "@/lib/enquiry-forms";
import { DestinationQueryNotice } from "@/components/site/DestinationQueryNotice";
import { PackageQueryNotice } from "@/components/site/PackageQueryNotice";
import { ReviewQueryNotice } from "@/components/site/ReviewQueryNotice";
import { img } from "@/lib/images";

const faqs = [
  {
    question: "Which luxury packages are currently listed?",
    answer:
      "Browse the published luxury packages below and review each package page for its itinerary, listed inclusions and exclusions.",
  },
  {
    question: "Can I request a particular travel style or accommodation?",
    answer:
      "Yes. Share your preferred pace, accommodation style and other priorities in the enquiry form. Preferences are not confirmations of availability or included services.",
  },
  {
    question: "Do the listed prices include every requested upgrade?",
    answer:
      "No. Package prices and notes apply to the existing package details only. Confirm all inclusions, exclusions and any changes before making a booking decision.",
  },
  {
    question: "Does this form make a booking or send my details?",
    answer:
      "It sends your details to our planning team so they can follow up with options. It does not create a reservation.",
  },
];

export const Route = createFileRoute("/experiences/luxury")({
  head: () => ({
    meta: [
      { title: "Luxury Getaways — Dream Planet" },
      {
        name: "description",
        content:
          "Explore Dream Planet's existing premium destination itineraries and luxury getaway packages.",
      },
      { property: "og:title", content: "Luxury Getaways — Dream Planet" },
      {
        property: "og:description",
        content: "Considered journeys, spacious moments and thoughtful travel planning.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: LuxuryExperience,
});

const POPUP_TITLE = "Plan a luxury getaway";
const POPUP_DESCRIPTION =
  "Share your travel preferences and the details that matter most; a planner will get back to you.";

function LuxuryExperience() {
  const destinationsQuery = useDestinations();
  const packagesQuery = usePackages({ category: "Luxury" });
  const reviewsQuery = usePublishedReviews();
  const luxuryStories = (reviewsQuery.data ?? []).filter((review) =>
    ["maldives", "switzerland"].includes(review.destination),
  );
  const luxuryPackages = packagesQuery.data ?? [];
  const luxuryHighlights = luxuryPackages.flatMap((travelPackage) =>
    travelPackage.highlights.map((highlight) => ({
      title: highlight,
      packageTitle: travelPackage.title,
    })),
  );
  const destinations = destinationsQuery.data ?? [];
  const luxuryDestinations = destinations.filter(({ slug }) =>
    ["maldives", "switzerland"].includes(slug),
  );
  const enquiryForm = useEnquiryFormSetting("Luxury");
  const {
    open: enquiryOpen,
    openManually,
    onOpenChange,
  } = useSessionEnquiryDialog("dp:experience:luxury:enquiry-opened", {
    enabled: enquiryForm.data?.popupEnabled ?? true,
  });

  return (
    <>
      <section className="relative min-h-[min(800px,94svh)] overflow-hidden bg-ink text-ink-foreground">
        <R2Image
          src={img.maldives}
          alt="A calm, open horizon over a Maldives lagoon"
          fetchPriority="high"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-linear-to-r from-ink/80 via-ink/35 to-ink/5" />
        <div className="absolute inset-0 bg-linear-to-t from-ink/55 via-transparent to-transparent" />
        <div className="relative mx-auto flex min-h-[min(800px,94svh)] max-w-7xl items-center px-5 pb-16 pt-36 lg:px-8">
          <div className="max-w-3xl">
            <p className="flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.34em] text-gold">
              <Gem className="h-4 w-4" /> Dream Planet · Luxury getaways
            </p>
            <h1 className="mt-7 max-w-3xl font-display text-[clamp(3.4rem,8vw,7.2rem)] font-light leading-[0.92]">
              The art of travelling <em className="text-gold">well.</em>
            </h1>
            <p className="mt-7 max-w-xl text-base leading-relaxed text-ink-foreground/85 sm:text-lg">
              A little more room for the view, the journey and the details you care about. Explore
              existing Dream Planet itineraries and imagine what your own escape could feel like.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={openManually}
                className="inline-flex items-center gap-2 rounded-full bg-primary px-7 py-4 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition-transform hover:-translate-y-0.5"
              >
                Curate your getaway <ArrowRight className="h-4 w-4" />
              </button>
              <a
                href="#luxury-collection"
                className="inline-flex items-center gap-2 px-3 py-3 text-sm font-medium text-ink-foreground/90 hover:text-gold"
              >
                Explore the collection <ArrowDown className="h-4 w-4" />
              </a>
            </div>
          </div>
        </div>
        <div className="absolute bottom-8 right-8 hidden items-center gap-4 text-xs uppercase tracking-[0.28em] text-ink-foreground/70 lg:flex">
          <span className="h-px w-14 bg-gold/70" />
          The luxury collection
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-24 md:py-32 lg:px-8">
        <div className="grid gap-12 md:grid-cols-[1fr_1fr] md:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">
              Space to savour the journey
            </p>
            <h2 className="mt-4 max-w-xl font-display text-4xl font-light leading-tight sm:text-5xl">
              Not more for the sake of more. Just more of what matters.
            </h2>
          </div>
          <div className="md:pl-8">
            <p className="text-lg leading-relaxed text-muted-foreground">
              Luxury can mean a private view, a beautifully paced route or the comfort of knowing
              what is included. Start with the details you value, then explore the destination and
              itinerary that fit.
            </p>
            <p className="mt-5 leading-relaxed text-muted-foreground">
              The packages shown here are existing Dream Planet journeys. Their published
              descriptions and inclusions—not assumptions—are the place to begin.
            </p>
          </div>
        </div>
      </section>

      <section className="bg-secondary/50 py-20 md:py-28">
        <div className="mx-auto max-w-7xl px-5 lg:px-8">
          <div className="mb-10 flex flex-wrap items-end justify-between gap-5">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">
                Two distinct horizons
              </p>
              <h2 className="mt-4 font-display text-4xl font-light leading-tight sm:text-5xl">
                Choose the landscape that stays with you.
              </h2>
            </div>
            <Link
              to="/destinations"
              className="inline-flex items-center gap-2 text-sm font-semibold hover:text-primary"
            >
              View all destinations <ArrowUpRight className="h-4 w-4" />
            </Link>
          </div>
          <DestinationQueryNotice query={destinationsQuery} className="mb-5" />
          <div className="grid gap-5 md:grid-cols-2">
            {luxuryDestinations.map((destination, index) => (
              <Link
                key={destination.slug}
                to="/destinations"
                search={{ region: "all", q: "", focus: destination.slug }}
                className={`group relative min-h-[390px] overflow-hidden rounded-[2rem] bg-ink text-ink-foreground md:min-h-[520px] ${index === 0 ? "md:mt-12" : ""}`}
              >
                <R2Image
                  src={destination.image}
                  alt={destination.name}
                  loading="lazy"
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-1000 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-linear-to-t from-ink/85 via-ink/5 to-transparent" />
                <div className="absolute inset-x-6 bottom-6 flex items-end justify-between gap-4 sm:inset-x-8 sm:bottom-8">
                  <div>
                    <p className="text-xs uppercase tracking-[0.24em] text-gold">
                      {destination.mood}
                    </p>
                    <h3 className="mt-2 font-display text-4xl font-light sm:text-5xl">
                      {destination.name}
                    </h3>
                  </div>
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-white/45 transition-colors group-hover:border-primary group-hover:bg-primary">
                    <ArrowUpRight className="h-4 w-4" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section id="luxury-collection" className="mx-auto max-w-7xl px-5 py-24 md:py-32 lg:px-8">
        <div className="grid gap-8 md:grid-cols-[0.85fr_1.15fr] md:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">
              Carefully considered routes
            </p>
            <h2 className="mt-4 max-w-lg font-display text-4xl font-light leading-tight sm:text-5xl">
              Published luxury journeys.
            </h2>
          </div>
          <p className="max-w-2xl leading-relaxed text-muted-foreground md:justify-self-end">
            Explore published luxury packages. Check their itinerary, inclusions, exclusions and
            price notes to understand exactly what each one describes.
          </p>
        </div>
        <div className="mt-12 grid gap-8 md:grid-cols-2">
          {luxuryPackages.map((travelPackage) => (
            <PackageCard key={travelPackage.slug} p={travelPackage} />
          ))}
          <PackageQueryNotice query={packagesQuery} />
          {packagesQuery.isSuccess && luxuryPackages.length === 0 && (
            <p className="text-sm text-muted-foreground" role="status">
              No published luxury packages are available right now.
            </p>
          )}
        </div>
      </section>

      <section className="bg-ink py-20 text-ink-foreground md:py-28">
        <div className="mx-auto grid max-w-7xl gap-12 px-5 lg:grid-cols-[0.7fr_1.3fr] lg:px-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-gold">
              Comfort is in the details
            </p>
            <h2 className="mt-4 max-w-lg font-display text-4xl font-light leading-tight sm:text-5xl">
              Look closely at what each journey includes.
            </h2>
            <p className="mt-5 max-w-md text-ink-foreground/70">
              These highlights come from the existing package data. They are not promises of extra
              services or upgrades beyond each package’s stated details.
            </p>
          </div>
          <ul className="divide-y divide-ink-foreground/20 border-y border-ink-foreground/20">
            {luxuryHighlights.map((highlight, index) => (
              <li
                key={`${highlight.packageTitle}-${highlight.title}`}
                className="grid gap-2 py-5 sm:grid-cols-[3rem_1fr_auto] sm:items-center"
              >
                <span className="text-xs tracking-widest text-gold">0{index + 1}</span>
                <div>
                  <h3 className="font-display text-xl">{highlight.title}</h3>
                  <p className="mt-1 text-xs text-ink-foreground/60">{highlight.packageTitle}</p>
                </div>
                <Sparkles className="hidden h-4 w-4 text-gold/70 sm:block" />
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="relative overflow-hidden py-24 md:py-32">
        <div className="pointer-events-none absolute -left-20 top-0 h-96 w-96 rounded-full border border-primary/10" />
        <div className="relative mx-auto grid max-w-7xl gap-10 px-5 lg:grid-cols-[0.8fr_1.2fr] lg:px-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">
              A personal way to plan
            </p>
            <h2 className="mt-4 max-w-lg font-display text-4xl font-light leading-tight sm:text-5xl">
              Begin with your version of extraordinary.
            </h2>
            <p className="mt-5 max-w-lg leading-relaxed text-muted-foreground">
              Share what you value most. A clear brief makes it easier to discuss destinations,
              travel style and the practical details that shape a getaway.
            </p>
          </div>
          <div className="grid gap-0 border-t border-border sm:grid-cols-2">
            {[
              ["01", "Your pace", "Unhurried days, a scenic route or a balance of both."],
              ["02", "Your place", "An island lagoon, an alpine view or somewhere else in mind."],
              [
                "03",
                "Your comfort",
                "Share preferences for accommodation and how you like to travel.",
              ],
              [
                "04",
                "Your details",
                "Compare the stated budget, inclusions and exclusions before confirming.",
              ],
            ].map(([number, title, text]) => (
              <article
                key={number}
                className="border-b border-border py-5 sm:pr-6 [&:nth-child(even)]:sm:pl-6 [&:nth-child(even)]:sm:pr-0"
              >
                <span className="text-xs font-semibold tracking-widest text-primary">{number}</span>
                <h3 className="mt-3 font-display text-2xl">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-secondary/50 py-20 md:py-28">
        <div className="mx-auto grid max-w-7xl gap-12 px-5 lg:grid-cols-[0.75fr_1.25fr] lg:px-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">
              The Dream Planet approach
            </p>
            <h2 className="mt-4 max-w-lg font-display text-4xl font-light leading-tight sm:text-5xl">
              Considered from the first conversation.
            </h2>
          </div>
          <div className="grid gap-6 sm:grid-cols-3">
            {[
              {
                title: "Listen first",
                text: "Start with your priorities, travel window and budget.",
              },
              {
                title: "Compare clearly",
                text: "Review available package details and the alternatives you want to discuss.",
              },
              {
                title: "Confirm the specifics",
                text: "Understand inclusions, exclusions and arrangements before deciding.",
              },
            ].map((item, index) => (
              <article key={item.title} className="border-t border-primary/50 pt-5">
                <span className="text-xs tracking-widest text-primary">0{index + 1}</span>
                <h3 className="mt-4 font-display text-2xl">{item.title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{item.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-24 md:py-32 lg:px-8">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-5">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">
              From the traveller stories
            </p>
            <h2 className="mt-4 font-display text-4xl font-light leading-tight sm:text-5xl">
              Journeys with a view to remember.
            </h2>
          </div>
          <Link
            to="/testimonials"
            className="inline-flex items-center gap-2 text-sm font-semibold hover:text-primary"
          >
            Read all traveller stories <ArrowUpRight className="h-4 w-4" />
          </Link>
        </div>
        <ReviewQueryNotice query={reviewsQuery} className="mb-7" />
        {reviewsQuery.isSuccess && reviewsQuery.data.length > 0 && luxuryStories.length === 0 && (
          <p className="mb-7 text-sm text-muted-foreground" role="status">
            No published luxury traveller stories are available right now.
          </p>
        )}
        <div className="grid gap-6 md:grid-cols-2">
          {luxuryStories.map((review) => (
            <ReviewCard key={review.id} review={review} />
          ))}
        </div>
      </section>

      <section className="bg-accent/25 py-20 md:py-28">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 lg:grid-cols-[0.7fr_1.3fr] lg:px-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">
              Before you choose
            </p>
            <h2 className="mt-4 font-display text-4xl font-light leading-tight sm:text-5xl">
              Luxury getaway FAQs.
            </h2>
          </div>
          <Accordion type="single" collapsible className="border-t border-border">
            {faqs.map((faq, index) => (
              <AccordionItem key={faq.question} value={`luxury-faq-${index}`}>
                <AccordionTrigger className="py-5 text-left font-display text-xl hover:no-underline sm:text-2xl">
                  {faq.question}
                </AccordionTrigger>
                <AccordionContent className="max-w-2xl pb-5 text-sm leading-relaxed text-muted-foreground">
                  {faq.answer}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </section>

      <section className="relative overflow-hidden bg-ink px-5 py-24 text-ink-foreground md:py-32">
        <R2Image
          src={img.switzerland}
          alt=""
          aria-hidden
          loading="lazy"
          className="absolute inset-0 h-full w-full object-cover opacity-20"
        />
        <div className="absolute inset-0 bg-linear-to-r from-ink/95 via-ink/85 to-ink/50" />
        <div className="relative mx-auto flex max-w-7xl flex-col items-start justify-between gap-8 md:flex-row md:items-end">
          <div className="max-w-3xl">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.25em] text-gold">
              <Gem className="h-4 w-4" /> The journey, considered
            </p>
            <h2 className="mt-4 font-display text-4xl font-light leading-tight sm:text-6xl">
              Tell us what a getaway means to you.
            </h2>
            <p className="mt-5 max-w-2xl text-ink-foreground/70">
              Share your travel style and preferences; a planner will follow up with options.
            </p>
          </div>
          <button
            type="button"
            onClick={openManually}
            className="inline-flex shrink-0 items-center gap-2 rounded-full border border-gold/70 px-7 py-4 text-sm font-semibold text-ink-foreground transition-colors hover:bg-primary hover:text-primary-foreground"
          >
            Shape your getaway <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </section>

      <EnquiryDialog
        open={enquiryOpen}
        onOpenChange={onOpenChange}
        title={configuredCopy(enquiryForm.data?.popupHeading, POPUP_TITLE)}
        description={configuredCopy(enquiryForm.data?.popupDescription, POPUP_DESCRIPTION)}
      >
        <LuxuryEnquiryForm />
      </EnquiryDialog>
    </>
  );
}
