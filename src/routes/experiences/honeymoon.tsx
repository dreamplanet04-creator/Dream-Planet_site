import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Compass,
  Flower2,
  Heart,
  MoonStar,
  Sparkles,
  Waves,
} from "lucide-react";
import { EnquiryDialog } from "@/components/site/EnquiryDialog";
import { HoneymoonEnquiryForm } from "@/components/site/HoneymoonEnquiryForm";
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

const planningSteps = [
  {
    number: "01",
    title: "Tell us what matters",
    text: "Share your travel window, preferred pace, budget and the kind of moments you want to make time for.",
  },
  {
    number: "02",
    title: "Explore the possibilities",
    text: "Compare destinations and existing package ideas with the trip you have in mind.",
  },
  {
    number: "03",
    title: "Shape your journey",
    text: "Discuss the route, stays and experiences that fit your preferences before making decisions.",
  },
  {
    number: "04",
    title: "Confirm the details",
    text: "Review the final arrangements and travel information before setting off together.",
  },
];

const faqs = [
  {
    question: "Can we choose a destination that is not listed here?",
    answer:
      "Yes. Use the enquiry form to tell us where you have in mind, or choose “Open to recommendations” if you are still exploring.",
  },
  {
    question: "Can a honeymoon package be adjusted to suit our plans?",
    answer:
      "The listed packages are starting points. You can describe your preferred dates, pace and interests so the team can discuss possible arrangements.",
  },
  {
    question: "When should we start planning?",
    answer:
      "Planning earlier gives you more time to compare options, especially for peak travel periods. Share your approximate month even if your dates are not final.",
  },
  {
    question: "Does this form book a trip or send my details?",
    answer:
      "It sends your details to our planning team so they can follow up. No booking is made and no payment is taken through the form.",
  },
];

export const Route = createFileRoute("/experiences/honeymoon")({
  head: () => ({
    meta: [
      { title: "Honeymoon Escapes — Dream Planet" },
      {
        name: "description",
        content:
          "Explore romantic destinations and honeymoon packages with Dream Planet Travel Agency.",
      },
      { property: "og:title", content: "Honeymoon Escapes — Dream Planet" },
      {
        property: "og:description",
        content: "A thoughtful start to travelling together, shaped around the two of you.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: HoneymoonExperience,
});

const POPUP_TITLE = "Plan a honeymoon that feels like you";
const POPUP_DESCRIPTION =
  "Share a few preferences to start imagining your trip and a planner will get back to you.";

function HoneymoonExperience() {
  const destinationsQuery = useDestinations();
  const packagesQuery = usePackages({ category: "Honeymoon" });
  const reviewsQuery = usePublishedReviews();
  const honeymoonStories = (reviewsQuery.data ?? []).filter((review) =>
    ["maldives", "kashmir"].includes(review.destination),
  );
  const honeymoonPackages = packagesQuery.data ?? [];
  const destinations = destinationsQuery.data ?? [];
  const honeymoonDestinations = destinations.filter(({ slug }) =>
    ["maldives", "bali", "kashmir", "switzerland"].includes(slug),
  );
  const enquiryForm = useEnquiryFormSetting("Honeymoon");
  const {
    open: enquiryOpen,
    openManually,
    onOpenChange,
  } = useSessionEnquiryDialog("dp:experience:honeymoon:enquiry-opened", {
    enabled: enquiryForm.data?.popupEnabled ?? true,
  });

  return (
    <>
      <section className="relative min-h-[min(760px,92svh)] overflow-hidden bg-ink text-ink-foreground">
        <R2Image
          src={img.honeymoon}
          alt="A quiet, romantic escape surrounded by warm evening light"
          fetchPriority="high"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-linear-to-r from-ink/85 via-ink/45 to-ink/10" />
        <div className="relative mx-auto flex min-h-[min(760px,92svh)] max-w-7xl items-end px-5 pb-20 pt-36 lg:px-8 lg:pb-28">
          <div className="max-w-3xl">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.3em] text-gold">
              <Heart className="h-4 w-4" /> Dream Planet · Honeymoon escapes
            </p>
            <h1 className="mt-6 max-w-3xl font-display text-[clamp(3.5rem,9vw,7.5rem)] font-light leading-[0.9]">
              A beautiful beginning, <em className="text-primary">made yours.</em>
            </h1>
            <p className="mt-7 max-w-xl text-base leading-relaxed text-ink-foreground/85 sm:text-lg">
              Find a place that feels like the two of you. Take your time, discover the
              possibilities and shape a first journey together at your own pace.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={openManually}
                className="inline-flex items-center gap-2 rounded-full bg-primary px-7 py-4 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition-transform hover:-translate-y-0.5"
              >
                Begin planning <ArrowRight className="h-4 w-4" />
              </button>
              <a
                href="#honeymoon-destinations"
                className="inline-flex items-center gap-2 px-3 py-3 text-sm font-medium text-ink-foreground/90 hover:text-gold"
              >
                Find your kind of escape <ArrowDown className="h-4 w-4" />
              </a>
            </div>
            <p className="mt-8 text-xs tracking-wide text-ink-foreground/65">
              Island days · Mountain air · Unhurried time together
            </p>
          </div>
        </div>
        <div className="absolute bottom-8 right-8 hidden items-center gap-3 text-xs uppercase tracking-[0.22em] text-ink-foreground/70 lg:flex">
          <span className="h-px w-12 bg-gold/70" /> Travel for your soul
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl gap-10 px-5 py-20 md:grid-cols-[0.9fr_1.1fr] md:items-center md:py-28 lg:px-8">
        <div className="max-w-xl">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">
            The two of you, somewhere new
          </p>
          <h2 className="mt-4 font-display text-4xl font-light leading-tight sm:text-5xl">
            More than a trip. A little world of your own.
          </h2>
        </div>
        <div className="md:pl-8">
          <p className="text-lg leading-relaxed text-muted-foreground">
            The best honeymoon is personal: slow mornings or full days out, a faraway island or a
            place close to home. Start with what you both love, then explore the destination and
            travel style that bring it to life.
          </p>
          <p className="mt-5 leading-relaxed text-muted-foreground">
            Dream Planet’s existing journeys offer a few ideas to begin with. Share your wishes and
            use them as a starting point for a conversation about your plans.
          </p>
          <div className="mt-8 flex items-center gap-3 text-sm font-medium text-foreground">
            <span className="grid h-10 w-10 place-items-center rounded-full bg-accent/60 text-primary">
              <MoonStar className="h-5 w-5" />
            </span>
            A journey shaped around your own rhythm
          </div>
        </div>
      </section>

      <section id="honeymoon-destinations" className="bg-secondary/55 py-20 md:py-28">
        <div className="mx-auto max-w-7xl px-5 lg:px-8">
          <div className="mb-10 flex flex-wrap items-end justify-between gap-5">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">
                Four ways to wander
              </p>
              <h2 className="mt-4 font-display text-4xl font-light leading-tight sm:text-5xl">
                Where would you like to begin?
              </h2>
              <p className="mt-4 max-w-xl leading-relaxed text-muted-foreground">
                Browse a few Dream Planet destinations with very different moods, from the hush of
                an island lagoon to the wide-open mountain air.
              </p>
            </div>
            <Link
              to="/destinations"
              className="inline-flex items-center gap-2 text-sm font-semibold hover:text-primary"
            >
              Explore all destinations <ArrowUpRight className="h-4 w-4" />
            </Link>
          </div>
          <DestinationQueryNotice query={destinationsQuery} className="mb-5" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:grid-rows-[230px_230px]">
            {honeymoonDestinations.map((destination, index) => (
              <Link
                key={destination.slug}
                to="/destinations"
                search={{ region: "all", q: "", focus: destination.slug }}
                className={`group relative min-h-64 overflow-hidden rounded-[1.75rem] bg-ink text-ink-foreground ${index === 0 ? "lg:col-span-2 lg:row-span-2 lg:min-h-0" : ""} ${index === 3 ? "sm:col-span-2 lg:col-span-1" : ""}`}
              >
                <R2Image
                  src={destination.image}
                  alt={destination.name}
                  loading="lazy"
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-linear-to-t from-ink/85 via-ink/10 to-transparent" />
                <div className="absolute inset-x-5 bottom-5 flex items-end justify-between gap-3 sm:inset-x-6 sm:bottom-6">
                  <div>
                    <p className="text-xs uppercase tracking-[0.2em] text-gold">
                      {destination.mood}
                    </p>
                    <h3 className="mt-1 font-display text-3xl sm:text-4xl">{destination.name}</h3>
                  </div>
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-ink-foreground/50 transition-colors group-hover:border-primary group-hover:bg-primary">
                    <ArrowUpRight className="h-4 w-4" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl gap-8 px-5 py-20 md:grid-cols-[0.8fr_1.2fr] md:items-end md:py-28 lg:px-8">
        <div className="max-w-xl">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">
            A few journeys to imagine
          </p>
          <h2 className="mt-4 font-display text-4xl font-light leading-tight sm:text-5xl">
            Find a starting point for two.
          </h2>
          <p className="mt-5 leading-relaxed text-muted-foreground">
            These existing Dream Planet honeymoon packages can help you picture the possibilities.
            Check each itinerary and details as you explore.
          </p>
          <Link
            to="/packages"
            search={{ category: "Honeymoon" }}
            className="mt-7 inline-flex items-center gap-2 text-sm font-semibold hover:text-primary"
          >
            Browse honeymoon packages <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        <div className="grid gap-6 sm:grid-cols-2">
          {honeymoonPackages.map((travelPackage) => (
            <PackageCard key={travelPackage.slug} p={travelPackage} />
          ))}
          <PackageQueryNotice query={packagesQuery} />
          {packagesQuery.isSuccess && honeymoonPackages.length === 0 && (
            <p className="text-sm text-muted-foreground" role="status">
              No published honeymoon packages are available right now.
            </p>
          )}
        </div>
      </section>

      <section className="overflow-hidden bg-accent/30 py-20 md:py-28">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:px-8">
          <div className="relative min-h-[360px] overflow-hidden rounded-[2rem] sm:min-h-[500px]">
            <R2Image
              src={img.maldives}
              alt="Soft evening light on a quiet island escape"
              loading="lazy"
              className="absolute inset-0 h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-linear-to-t from-ink/65 via-transparent to-transparent" />
            <span className="absolute bottom-6 left-6 flex items-center gap-2 text-sm text-ink-foreground">
              <Waves className="h-4 w-4 text-gold" /> Choose the moments that feel like you
            </span>
          </div>
          <div className="lg:pl-5">
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">
              The little things become the big things
            </p>
            <h2 className="mt-4 font-display text-4xl font-light leading-tight sm:text-5xl">
              Make room for your kind of romance.
            </h2>
            <p className="mt-5 leading-relaxed text-muted-foreground">
              Not every couple wants the same kind of escape. These are ideas to explore and discuss
              while shaping a trip—not a promise that every experience is included in a package.
            </p>
            <div className="mt-8 divide-y divide-border border-y border-border">
              {[
                {
                  icon: Sparkles,
                  title: "A stay that sets the mood",
                  text: "A tucked-away boutique hotel, a villa, or a room with a view.",
                },
                {
                  icon: Flower2,
                  title: "Time to slow down",
                  text: "Leave open space in the itinerary for lingering breakfasts and quiet afternoons.",
                },
                {
                  icon: Compass,
                  title: "One shared adventure",
                  text: "Find a local experience or landscape you will remember together.",
                },
              ].map(({ icon: Icon, title, text }, index) => (
                <article
                  key={title}
                  className="grid grid-cols-[2.5rem_1fr_auto] items-center gap-4 py-5"
                >
                  <span className="grid h-10 w-10 place-items-center rounded-full bg-background text-primary">
                    <Icon className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="font-display text-xl">{title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{text}</p>
                  </div>
                  <span className="text-xs tracking-widest text-muted-foreground">
                    0{index + 1}
                  </span>
                </article>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-20 md:py-28 lg:px-8">
        <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr]">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">
              Made for your story
            </p>
            <h2 className="mt-4 max-w-lg font-display text-4xl font-light leading-tight sm:text-5xl">
              Thoughtful planning, without the one-size-fits-all.
            </h2>
            <p className="mt-5 max-w-lg leading-relaxed text-muted-foreground">
              Your priorities are the starting point. Use the conversation to explore the details
              that make a honeymoon feel personal to you both.
            </p>
          </div>
          <div className="grid gap-8 border-t border-border pt-7 sm:grid-cols-2">
            {[
              {
                number: "01",
                title: "Your pace",
                text: "Shape the balance between restful days, memorable outings and time to simply be together.",
              },
              {
                number: "02",
                title: "Your place",
                text: "Compare island, mountain and city escapes using the destinations already in Dream Planet’s collection.",
              },
              {
                number: "03",
                title: "Your preferences",
                text: "Share your room style, occasion, budget range and any special requests from the start.",
              },
              {
                number: "04",
                title: "A clear next step",
                text: "Review options together before deciding what suits your dates and plans.",
              },
            ].map((item) => (
              <article key={item.number} className="border-l border-primary/60 pl-5">
                <span className="text-xs font-semibold tracking-widest text-primary">
                  {item.number}
                </span>
                <h3 className="mt-3 font-display text-2xl">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{item.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-secondary/55 py-20 md:py-28">
        <div className="mx-auto grid max-w-7xl gap-12 px-5 lg:grid-cols-[0.8fr_1.2fr] lg:px-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">
              From “what if?” to “we’re going”
            </p>
            <h2 className="mt-4 font-display text-4xl font-light leading-tight sm:text-5xl">
              One thoughtful step at a time.
            </h2>
            <p className="mt-5 max-w-md leading-relaxed text-muted-foreground">
              Start with an idea. Your plans can take shape as you work through the details.
            </p>
          </div>
          <ol className="space-y-0 border-l border-primary/40 pl-7">
            {planningSteps.map((step) => (
              <li
                key={step.number}
                className="relative border-b border-border py-5 first:pt-0 last:border-0"
              >
                <span className="absolute -left-[2.4rem] top-5 grid h-8 w-8 place-items-center rounded-full bg-primary text-xs font-bold text-primary-foreground first:top-0">
                  {step.number}
                </span>
                <h3 className="font-display text-2xl">{step.title}</h3>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
                  {step.text}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-20 md:py-28 lg:px-8">
        <div className="mb-9 flex flex-wrap items-end justify-between gap-5">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">
              From the traveller stories
            </p>
            <h2 className="mt-4 font-display text-4xl font-light leading-tight sm:text-5xl">
              A couple of journeys already in the collection.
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
          honeymoonStories.length === 0 && (
            <p className="mb-7 text-sm text-muted-foreground" role="status">
              No published honeymoon traveller stories are available right now.
            </p>
          )}
        <div className="grid gap-6 md:grid-cols-2">
          {honeymoonStories.map((review) => (
            <ReviewCard key={review.id} review={review} />
          ))}
        </div>
      </section>

      <section className="bg-accent/30 py-20 md:py-28">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 lg:grid-cols-[0.7fr_1.3fr] lg:px-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">
              A few helpful details
            </p>
            <h2 className="mt-4 font-display text-4xl font-light leading-tight sm:text-5xl">
              Honeymoon planning FAQs.
            </h2>
            <p className="mt-5 max-w-sm text-muted-foreground">
              Some useful things to know before you start exploring.
            </p>
          </div>
          <Accordion type="single" collapsible className="border-t border-border">
            {faqs.map((faq, index) => (
              <AccordionItem key={faq.question} value={`honeymoon-faq-${index}`}>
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
          src={img.bali}
          alt=""
          loading="lazy"
          aria-hidden
          className="absolute inset-0 h-full w-full object-cover opacity-30"
        />
        <div className="absolute inset-0 bg-linear-to-r from-ink via-ink/80 to-ink/50" />
        <div className="relative mx-auto flex max-w-7xl flex-col items-start justify-between gap-8 md:flex-row md:items-end">
          <div className="max-w-3xl">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.25em] text-gold">
              <Heart className="h-4 w-4" /> Your next chapter
            </p>
            <h2 className="mt-4 font-display text-4xl font-light leading-tight sm:text-6xl">
              Start with the two of you.
            </h2>
            <p className="mt-5 max-w-2xl text-ink-foreground/75">
              Share what you are dreaming about. This page’s enquiry form is a demo and will not
              send or save your details.
            </p>
          </div>
          <button
            type="button"
            onClick={openManually}
            className="inline-flex shrink-0 items-center gap-2 rounded-full bg-primary px-7 py-4 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition-transform hover:-translate-y-0.5"
          >
            Plan your honeymoon <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </section>

      <EnquiryDialog
        open={enquiryOpen}
        onOpenChange={onOpenChange}
        title={configuredCopy(enquiryForm.data?.popupHeading, POPUP_TITLE)}
        description={configuredCopy(enquiryForm.data?.popupDescription, POPUP_DESCRIPTION)}
      >
        <HoneymoonEnquiryForm />
      </EnquiryDialog>
    </>
  );
}
