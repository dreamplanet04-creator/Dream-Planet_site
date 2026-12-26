import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Compass,
  MapPinned,
  Mountain,
  Waves,
  Wind,
} from "lucide-react";
import { AdventureEnquiryForm } from "@/components/site/AdventureEnquiryForm";
import { EnquiryDialog } from "@/components/site/EnquiryDialog";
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
    question: "Which activities are currently shown in Dream Planet adventure packages?",
    answer:
      "Published adventure packages show their activities in each package’s highlights and itinerary. Check the package details and exclusions before making plans.",
  },
  {
    question: "Are activities or difficulty levels guaranteed?",
    answer:
      "No. Activity availability and requirements depend on the specific itinerary and conditions. Formal difficulty ratings are not currently recorded in the package data, so ask for details before deciding.",
  },
  {
    question: "Can I share my experience level or interests?",
    answer:
      "Yes. Use the form to share your activity interests and preferred level of challenge. These are preferences for discussion, not confirmed activities.",
  },
  {
    question: "Does this form book a trip or send my details?",
    answer:
      "It sends your details to our planning team so they can follow up. No booking is made and no payment is taken through the form.",
  },
];

export const Route = createFileRoute("/experiences/adventure")({
  head: () => ({
    meta: [
      { title: "Adventure Trips — Dream Planet" },
      {
        name: "description",
        content:
          "Explore outdoor destinations and the existing adventure itinerary from Dream Planet.",
      },
      { property: "og:title", content: "Adventure Trips — Dream Planet" },
      {
        property: "og:description",
        content:
          "Find a fresh perspective in the places and experiences already in the collection.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AdventureExperience,
});

const POPUP_TITLE = "Plan an adventure trip";
const POPUP_DESCRIPTION =
  "Share your interests and preferred level of activity and a planner will get back to you.";

function AdventureExperience() {
  const destinationsQuery = useDestinations();
  const packagesQuery = usePackages({ category: "Adventure" });
  const reviewsQuery = usePublishedReviews();
  const adventureStories = (reviewsQuery.data ?? []).filter((review) =>
    ["thailand", "andaman", "kashmir"].includes(review.destination),
  );
  const adventurePackages = packagesQuery.data ?? [];
  const destinations = destinationsQuery.data ?? [];
  const adventureDestinations = destinations.filter(({ slug }) =>
    ["thailand", "andaman", "kashmir"].includes(slug),
  );
  const itineraryHighlights = adventurePackages.flatMap((travelPackage) =>
    travelPackage.highlights.map((highlight) => ({
      title: highlight,
      packageTitle: travelPackage.title,
      destination: destinations.find(
        (destination) => destination.slug === travelPackage.destination,
      )?.name,
    })),
  );
  const enquiryForm = useEnquiryFormSetting("Adventure");
  const {
    open: enquiryOpen,
    openManually,
    onOpenChange,
  } = useSessionEnquiryDialog("dp:experience:adventure:enquiry-opened", {
    enabled: enquiryForm.data?.popupEnabled ?? true,
  });

  return (
    <>
      <section className="relative min-h-[min(780px,92svh)] overflow-hidden bg-ink text-ink-foreground">
        <R2Image
          src={img.adventure}
          alt="A dramatic outdoor landscape from Dream Planet’s adventure collection"
          fetchPriority="high"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-linear-to-r from-ink/90 via-ink/55 to-ink/15" />
        <div className="absolute inset-0 bg-linear-to-t from-ink/40 via-transparent to-transparent" />
        <div className="relative mx-auto flex min-h-[min(780px,92svh)] max-w-7xl items-end px-5 pb-20 pt-36 lg:px-8 lg:pb-28">
          <div className="max-w-3xl">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.32em] text-gold">
              <Mountain className="h-4 w-4" /> Dream Planet · Adventure trips
            </p>
            <h1 className="mt-6 font-display text-[clamp(3.5rem,9vw,7.6rem)] font-semibold leading-[0.86] tracking-tight">
              Find your <span className="text-primary">wild</span> side.
            </h1>
            <p className="mt-7 max-w-xl text-base leading-relaxed text-ink-foreground/85 sm:text-lg">
              Trade the familiar for a new view. Start with the landscapes and experiences already
              in Dream Planet’s itineraries, then choose a pace that feels right for you.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={openManually}
                className="inline-flex items-center gap-2 rounded-full bg-primary px-7 py-4 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition-transform hover:-translate-y-0.5"
              >
                Find your next trail <ArrowRight className="h-4 w-4" />
              </button>
              <a
                href="#adventure-itinerary"
                className="inline-flex items-center gap-2 px-4 py-3 text-sm font-semibold hover:text-gold"
              >
                See the itinerary <ArrowDown className="h-4 w-4" />
              </a>
            </div>
            <div className="mt-10 flex flex-wrap gap-2 text-[10px] font-semibold uppercase tracking-[0.2em]">
              <span className="rounded-full border border-white/30 px-3 py-2">Go curious</span>
              <span className="rounded-full border border-white/30 px-3 py-2">Go at your pace</span>
              <span className="rounded-full border border-white/30 px-3 py-2">Go prepared</span>
            </div>
          </div>
        </div>
        <div className="absolute right-8 top-1/2 hidden -translate-y-1/2 flex-col items-center gap-3 text-[10px] uppercase tracking-[0.35em] text-ink-foreground/70 xl:flex">
          <span className="h-14 w-px bg-gold/70" />
          OUT THERE
          <span className="h-14 w-px bg-gold/70" />
        </div>
      </section>

      <section className="bg-ink py-20 text-ink-foreground md:py-28">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 md:grid-cols-[0.7fr_1.3fr] md:items-start lg:px-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-gold">
              A different point of view
            </p>
            <h2 className="mt-4 font-display text-4xl font-light leading-tight sm:text-5xl">
              Let the landscape set the rhythm.
            </h2>
          </div>
          <div className="grid gap-6 sm:grid-cols-[1fr_auto] sm:items-end">
            <p className="text-lg leading-relaxed text-ink-foreground/75">
              Adventure can mean island-hopping by boat, following a scenic route or simply getting
              outside your usual routine. Browse the actual itinerary highlights, and ask about
              activity requirements before you choose.
            </p>
            <span className="grid h-16 w-16 place-items-center rounded-full border border-gold/50 text-gold">
              <Wind className="h-6 w-6" />
            </span>
          </div>
        </div>
      </section>

      <section className="relative overflow-hidden py-20 md:py-28">
        <div className="pointer-events-none absolute -right-24 top-0 h-96 w-96 rounded-full border border-primary/15" />
        <div className="relative mx-auto max-w-7xl px-5 lg:px-8">
          <div className="mb-10 flex flex-wrap items-end justify-between gap-5">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">
                The map is only the beginning
              </p>
              <h2 className="mt-4 font-display text-4xl font-light leading-tight sm:text-5xl">
                Landscapes that call you outside.
              </h2>
            </div>
            <Link
              to="/destinations"
              className="inline-flex items-center gap-2 text-sm font-semibold hover:text-primary"
            >
              Browse every destination <ArrowUpRight className="h-4 w-4" />
            </Link>
          </div>
          <DestinationQueryNotice query={destinationsQuery} className="mb-5" />
          <div className="grid gap-4 md:grid-cols-3">
            {adventureDestinations.map((destination, index) => (
              <Link
                key={destination.slug}
                to="/destinations"
                search={{ region: "all", q: "", focus: destination.slug }}
                className={`group relative min-h-[360px] overflow-hidden rounded-[1.75rem] bg-ink text-ink-foreground ${index === 1 ? "md:mt-12" : ""}`}
              >
                <R2Image
                  src={destination.image}
                  alt={destination.name}
                  loading="lazy"
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-linear-to-t from-ink/85 via-ink/10 to-transparent" />
                <div className="absolute inset-x-5 bottom-5 flex items-end justify-between gap-3">
                  <div>
                    <p className="text-xs uppercase tracking-[0.2em] text-gold">
                      {destination.mood}
                    </p>
                    <h3 className="mt-1 font-display text-3xl">{destination.name}</h3>
                  </div>
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-background/15 transition-colors group-hover:bg-primary">
                    <ArrowUpRight className="h-4 w-4" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section id="adventure-itinerary" className="bg-secondary/55 py-20 md:py-28">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 lg:grid-cols-[0.8fr_1.2fr] lg:items-center lg:px-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">
              One existing adventure itinerary
            </p>
            <h2 className="mt-4 font-display text-4xl font-light leading-tight sm:text-5xl">
              Thailand, with island time built in.
            </h2>
            <p className="mt-5 leading-relaxed text-muted-foreground">
              The current Adventure category includes one package. Explore its listed route,
              highlights and inclusions before making plans.
            </p>
            <div className="mt-7 flex items-center gap-3 rounded-2xl border border-border bg-background/75 p-4">
              <MapPinned className="h-5 w-5 shrink-0 text-primary" />
              <p className="text-sm leading-relaxed text-muted-foreground">
                There are no formal difficulty grades in the package data. Ask about activity
                requirements and conditions before deciding if a route suits you.
              </p>
            </div>
          </div>
          <div className="grid gap-8 md:grid-cols-[0.85fr_1.15fr] md:items-center">
            {adventurePackages.map((travelPackage) => (
              <PackageCard key={travelPackage.slug} p={travelPackage} tall />
            ))}
            <PackageQueryNotice query={packagesQuery} />
            {packagesQuery.isSuccess && adventurePackages.length === 0 && (
              <p className="text-sm text-muted-foreground" role="status">
                No published adventure packages are available right now.
              </p>
            )}
            <div className="border-y border-border py-5">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
                Itinerary highlights
              </p>
              <ul className="mt-3 divide-y divide-border">
                {itineraryHighlights.map((item, index) => (
                  <li
                    key={item.title}
                    className="flex items-start gap-3 py-3 text-sm leading-relaxed"
                  >
                    <span className="mt-0.5 text-xs font-semibold text-primary">0{index + 1}</span>
                    <span>
                      {item.title}
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        {item.packageTitle}
                        {item.destination ? ` · ${item.destination}` : ""}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl gap-12 px-5 py-20 md:grid-cols-[0.8fr_1.2fr] md:py-28 lg:px-8">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">
            Why plan with Dream Planet
          </p>
          <h2 className="mt-4 max-w-lg font-display text-4xl font-light leading-tight sm:text-5xl">
            Big energy, grounded in the details.
          </h2>
          <p className="mt-5 max-w-lg leading-relaxed text-muted-foreground">
            Tell us what interests you and how active you would like the trip to feel. The enquiry
            form records preferences only; it does not confirm activities or a booking.
          </p>
        </div>
        <div className="grid gap-0 border-t border-border sm:grid-cols-2">
          {[
            {
              icon: Compass,
              title: "Choose your kind of outside",
              text: "Start with a destination and the experiences you are curious about.",
            },
            {
              icon: Waves,
              title: "Understand the activity",
              text: "Check what is included, what is optional and any conditions before you decide.",
            },
            {
              icon: Mountain,
              title: "Talk through your comfort level",
              text: "Share your preference; formal difficulty grades are not currently listed.",
            },
            {
              icon: MapPinned,
              title: "Know the route",
              text: "Review trip length, transfers and itinerary details with the package information.",
            },
          ].map(({ icon: Icon, title, text }, index) => (
            <article
              key={title}
              className="border-b border-border py-5 sm:pr-6 [&:nth-child(odd)]:sm:border-r [&:nth-child(even)]:sm:pl-6"
            >
              <div className="flex items-center justify-between">
                <Icon className="h-5 w-5 text-primary" />
                <span className="text-xs tracking-widest text-muted-foreground">0{index + 1}</span>
              </div>
              <h3 className="mt-4 font-display text-xl">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="relative overflow-hidden bg-ink py-20 text-ink-foreground md:py-28">
        <R2Image
          src={img.thailand}
          alt=""
          aria-hidden
          loading="lazy"
          className="absolute inset-0 h-full w-full object-cover opacity-20"
        />
        <div className="absolute inset-0 bg-linear-to-r from-ink via-ink/90 to-ink/55" />
        <div className="relative mx-auto grid max-w-7xl gap-10 px-5 lg:grid-cols-[0.7fr_1.3fr] lg:px-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-gold">
              Plan your next step
            </p>
            <h2 className="mt-4 font-display text-4xl font-light leading-tight sm:text-5xl">
              Curious is a good place to start.
            </h2>
          </div>
          <ol className="grid gap-6 border-t border-white/20 pt-6 sm:grid-cols-2">
            {[
              [
                "01",
                "Share your interests",
                "Tell us what kind of landscape or activity draws you.",
              ],
              ["02", "Compare the route", "Review the itinerary and its listed inclusions."],
              [
                "03",
                "Ask about requirements",
                "Clarify activity conditions and your comfort level.",
              ],
              ["04", "Confirm the details", "Decide only after the plan and terms are clear."],
            ].map(([number, title, text]) => (
              <li key={number} className="border-l border-primary pl-4">
                <span className="text-xs font-semibold tracking-widest text-gold">{number}</span>
                <h3 className="mt-2 font-display text-xl">{title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-ink-foreground/70">{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-20 md:py-28 lg:px-8">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-5">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">
              Traveller field notes
            </p>
            <h2 className="mt-4 font-display text-4xl font-light leading-tight sm:text-5xl">
              A few stories from the road.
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
        {reviewsQuery.isSuccess &&
          reviewsQuery.data.length > 0 &&
          adventureStories.length === 0 && (
            <p className="mb-7 text-sm text-muted-foreground" role="status">
              No published adventure traveller stories are available right now.
            </p>
          )}
        <div className="grid gap-6 md:grid-cols-3">
          {adventureStories.map((review) => (
            <ReviewCard key={review.id} review={review} />
          ))}
        </div>
      </section>

      <section className="bg-secondary/55 py-20 md:py-28">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 lg:grid-cols-[0.7fr_1.3fr] lg:px-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">
              Before you set out
            </p>
            <h2 className="mt-4 font-display text-4xl font-light leading-tight sm:text-5xl">
              Adventure trip FAQs.
            </h2>
          </div>
          <Accordion type="single" collapsible className="border-t border-border">
            {faqs.map((faq, index) => (
              <AccordionItem key={faq.question} value={`adventure-faq-${index}`}>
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

      <section className="relative overflow-hidden bg-primary px-5 py-20 text-primary-foreground md:py-28">
        <div className="absolute -left-20 -top-28 h-80 w-80 rounded-full border border-white/20" />
        <div className="absolute -left-5 -top-14 h-52 w-52 rounded-full border border-white/20" />
        <div className="relative mx-auto flex max-w-7xl flex-col items-start justify-between gap-8 md:flex-row md:items-end">
          <div className="max-w-3xl">
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary-foreground/75">
              Start with a question
            </p>
            <h2 className="mt-4 font-display text-4xl font-semibold leading-tight sm:text-6xl">
              Where will curiosity take you?
            </h2>
            <p className="mt-5 max-w-2xl text-primary-foreground/80">
              Share your interests and preferred level of activity; a planner will follow up with
              next steps.
            </p>
          </div>
          <button
            type="button"
            onClick={openManually}
            className="inline-flex shrink-0 items-center gap-2 rounded-full bg-background px-7 py-4 text-sm font-semibold text-foreground transition-transform hover:-translate-y-0.5"
          >
            Explore an adventure <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </section>

      <EnquiryDialog
        open={enquiryOpen}
        onOpenChange={onOpenChange}
        title={configuredCopy(enquiryForm.data?.popupHeading, POPUP_TITLE)}
        description={configuredCopy(enquiryForm.data?.popupDescription, POPUP_DESCRIPTION)}
      >
        <AdventureEnquiryForm />
      </EnquiryDialog>
    </>
  );
}
