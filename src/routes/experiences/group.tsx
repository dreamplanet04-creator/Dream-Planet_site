import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Compass,
  MapPin,
  MessageCircle,
  UsersRound,
} from "lucide-react";
import { EnquiryDialog } from "@/components/site/EnquiryDialog";
import { GroupEnquiryForm } from "@/components/site/GroupEnquiryForm";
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
import { useEnquiryFormSetting, usePackages, usePublishedReviews } from "@/lib/api/queries";
import { configuredCopy } from "@/lib/enquiry-forms";
import { PackageQueryNotice } from "@/components/site/PackageQueryNotice";
import { ReviewQueryNotice } from "@/components/site/ReviewQueryNotice";
import { img } from "@/lib/images";

const groupStyles = [
  {
    number: "01",
    title: "Friends",
    text: "Turn a shared idea into time away together.",
  },
  {
    number: "02",
    title: "Families",
    text: "Bring generations together around a common journey.",
  },
  {
    number: "03",
    title: "Communities",
    text: "Plan for the people who already share a place or interest.",
  },
  {
    number: "04",
    title: "Shared interests",
    text: "Start with what brings your group together, then choose a destination.",
  },
];

const faqs = [
  {
    question: "Are any group departures currently confirmed?",
    answer:
      "This page shows existing package data only. It does not indicate confirmed departure dates, seat availability or booking status; check the package details with Dream Planet.",
  },
  {
    question: "Can I enquire for a group with its own destination in mind?",
    answer:
      "Yes. Choose an existing package or destination in the form and use the additional message to share your group’s preferences.",
  },
  {
    question: "What group sizes can you plan for?",
    answer:
      "Share your current traveller count in the form. Specific arrangements depend on the destination, itinerary and details confirmed for the trip.",
  },
  {
    question: "Does this form make a reservation?",
    answer:
      "No. Submitting the form sends your details to our planning team so they can follow up. It does not reserve or hold any place.",
  },
];

export const Route = createFileRoute("/experiences/group")({
  head: () => ({
    meta: [
      { title: "Group Trips — Dream Planet" },
      {
        name: "description",
        content:
          "Explore Dream Planet's existing group tour itinerary and plan a journey together.",
      },
      { property: "og:title", content: "Group Trips — Dream Planet" },
      {
        property: "og:description",
        content: "Bring your people together around a journey you can shape as a group.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: GroupExperience,
});

const POPUP_TITLE = "Plan a group trip";
const POPUP_DESCRIPTION =
  "Tell us who is travelling and where you are considering, and a planner will get back to you.";

function GroupExperience() {
  const packagesQuery = usePackages({ category: "Group" });
  const reviewsQuery = usePublishedReviews();
  const groupStories = (reviewsQuery.data ?? []).filter((review) =>
    ["dubai", "rajasthan", "andaman"].includes(review.destination),
  );
  const groupPackages = packagesQuery.data ?? [];
  const featuredPackage = groupPackages[0];
  const enquiryForm = useEnquiryFormSetting("Group");
  const {
    open: enquiryOpen,
    openManually,
    onOpenChange,
  } = useSessionEnquiryDialog("dp:experience:group:enquiry-opened", {
    enabled: enquiryForm.data?.popupEnabled ?? true,
  });

  return (
    <>
      <section className="relative min-h-[min(760px,92svh)] overflow-hidden bg-ink text-ink-foreground">
        <R2Image
          src={img.group}
          alt="Travellers sharing a journey together"
          fetchPriority="high"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-linear-to-r from-ink/90 via-ink/50 to-ink/20" />
        <div className="relative mx-auto grid min-h-[min(760px,92svh)] max-w-7xl items-end gap-10 px-5 pb-20 pt-36 lg:grid-cols-[1fr_auto] lg:items-end lg:px-8 lg:pb-24">
          <div className="max-w-3xl">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.3em] text-gold">
              <UsersRound className="h-4 w-4" /> Dream Planet · Group trips
            </p>
            <h1 className="mt-6 font-display text-[clamp(3.4rem,8vw,7.2rem)] font-light leading-[0.9]">
              The best stories are <em className="text-primary">shared.</em>
            </h1>
            <p className="mt-6 max-w-2xl text-base leading-relaxed text-ink-foreground/85 sm:text-lg">
              Bring your people, your ideas and your own way of travelling. Find a starting point
              for a journey that belongs to the whole group.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={openManually}
                className="inline-flex items-center gap-2 rounded-full bg-primary px-7 py-4 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition-transform hover:-translate-y-0.5"
              >
                Plan together <ArrowRight className="h-4 w-4" />
              </button>
              <a
                href="#group-journeys"
                className="inline-flex items-center gap-2 px-4 py-3 text-sm font-medium hover:text-gold"
              >
                See a group itinerary <ArrowDown className="h-4 w-4" />
              </a>
            </div>
          </div>
          <div className="hidden max-w-56 border-l border-gold/60 pl-5 text-sm leading-relaxed text-ink-foreground/75 lg:block">
            One destination can mean a different thing to every traveller. Start by sharing what
            connects your group.
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-20 md:py-28 lg:px-8">
        <div className="grid gap-8 md:grid-cols-[1fr_1.2fr] md:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">
              Many people, one shared idea
            </p>
            <h2 className="mt-4 max-w-xl font-display text-4xl font-light leading-tight sm:text-5xl">
              Together is a wonderful way to travel.
            </h2>
          </div>
          <p className="max-w-2xl text-lg leading-relaxed text-muted-foreground md:justify-self-end">
            Group journeys start with the people going, the destination that interests them and the
            kind of experience they want to share. Browse the published group journeys below to
            compare their listed details.
          </p>
        </div>
      </section>

      <section id="group-journeys" className="bg-secondary/55 py-20 md:py-28">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 lg:grid-cols-[0.85fr_1.15fr] lg:items-center lg:px-8">
          <div className="order-2 lg:order-1">
            {groupPackages.map((travelPackage) => (
              <PackageCard key={travelPackage.slug} p={travelPackage} tall />
            ))}
            <PackageQueryNotice query={packagesQuery} />
            {packagesQuery.isSuccess && groupPackages.length === 0 && (
              <p className="text-sm text-muted-foreground" role="status">
                No published group packages are available right now.
              </p>
            )}
          </div>
          <div className="order-1 lg:order-2 lg:pl-8">
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">
              From the existing collection
            </p>
            <h2 className="mt-4 font-display text-4xl font-light leading-tight sm:text-5xl">
              Explore published group journeys.
            </h2>
            <p className="mt-5 leading-relaxed text-muted-foreground">
              Review each published itinerary and its inclusions for details; this page does not
              represent live departure or seat availability.
            </p>
            {featuredPackage && (
              <div className="mt-7 border-y border-border py-5">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
                  Highlights shown in this package
                </p>
                <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                  {featuredPackage.highlights.map((highlight) => (
                    <li key={highlight} className="flex items-start gap-2 text-sm">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                      {highlight}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="overflow-hidden py-20 md:py-28">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 lg:grid-cols-[0.75fr_1.25fr] lg:px-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">
              Who’s coming along?
            </p>
            <h2 className="mt-4 max-w-lg font-display text-4xl font-light leading-tight sm:text-5xl">
              Every group has its own reason to go.
            </h2>
            <p className="mt-5 max-w-md leading-relaxed text-muted-foreground">
              These are ways to describe the people travelling together—not confirmed groups or
              scheduled departures.
            </p>
          </div>
          <div className="divide-y divide-border border-y border-border">
            {groupStyles.map((style) => (
              <article
                key={style.number}
                className="grid gap-2 py-5 sm:grid-cols-[3rem_0.65fr_1.35fr] sm:items-center sm:gap-5"
              >
                <span className="font-display text-sm text-primary">{style.number}</span>
                <h3 className="font-display text-2xl">{style.title}</h3>
                <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">
                  {style.text}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="relative overflow-hidden bg-ink py-20 text-ink-foreground md:py-28">
        <R2Image
          src={img.dubai}
          alt=""
          aria-hidden
          loading="lazy"
          className="absolute inset-0 h-full w-full object-cover opacity-25"
        />
        <div className="absolute inset-0 bg-linear-to-r from-ink via-ink/90 to-ink/45" />
        <div className="relative mx-auto grid max-w-7xl gap-10 px-5 lg:grid-cols-[0.75fr_1.25fr] lg:px-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-gold">
              A journey becomes a story
            </p>
            <h2 className="mt-4 max-w-lg font-display text-4xl font-light leading-tight sm:text-5xl">
              The little details everyone remembers.
            </h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {[
              {
                icon: MapPin,
                title: "A place to explore",
                text: "Choose a destination that gives your group something to discover together.",
              },
              {
                icon: MessageCircle,
                title: "Room to compare",
                text: "Bring everyone’s preferences into the first planning conversation.",
              },
              {
                icon: Compass,
                title: "A clear route",
                text: "Review the itinerary and package details as a group before deciding.",
              },
              {
                icon: UsersRound,
                title: "Shared moments",
                text: "Use existing package highlights as inspiration for what your group values.",
              },
            ].map(({ icon: Icon, title, text }, index) => (
              <article key={title} className="rounded-2xl border border-white/15 bg-ink/35 p-5">
                <div className="flex items-center justify-between">
                  <Icon className="h-5 w-5 text-gold" />
                  <span className="text-xs tracking-widest text-ink-foreground/55">
                    0{index + 1}
                  </span>
                </div>
                <h3 className="mt-5 font-display text-xl">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-foreground/70">{text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-accent/30 py-20 md:py-28">
        <div className="mx-auto grid max-w-7xl gap-12 px-5 lg:grid-cols-[0.8fr_1.2fr] lg:px-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">
              How a group journey takes shape
            </p>
            <h2 className="mt-4 font-display text-4xl font-light leading-tight sm:text-5xl">
              One decision at a time.
            </h2>
            <p className="mt-5 max-w-md leading-relaxed text-muted-foreground">
              No booking status is implied here. Begin with a conversation, then review the
              information available for your preferred trip.
            </p>
          </div>
          <ol className="relative space-y-0 border-l border-primary/40 pl-7">
            {[
              [
                "01",
                "Gather the brief",
                "Share a group type, traveller count and preferred month.",
              ],
              [
                "02",
                "Pick a starting point",
                "Explore the group itinerary or another destination.",
              ],
              [
                "03",
                "Review arrangements",
                "Compare the proposed route, room preferences and costs.",
              ],
              ["04", "Confirm together", "Make decisions when the details are clear to everyone."],
            ].map(([number, title, text]) => (
              <li
                key={number}
                className="relative border-b border-border py-5 first:pt-0 last:border-0"
              >
                <span className="absolute -left-[2.4rem] top-5 grid h-8 w-8 place-items-center rounded-full bg-primary text-xs font-bold text-primary-foreground first:top-0">
                  {number}
                </span>
                <h3 className="font-display text-2xl">{title}</h3>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
                  {text}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-20 md:py-28 lg:px-8">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-5">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">
              From shared journeys
            </p>
            <h2 className="mt-4 font-display text-4xl font-light leading-tight sm:text-5xl">
              Traveller stories, already in the collection.
            </h2>
          </div>
          <Link
            to="/testimonials"
            className="inline-flex items-center gap-2 text-sm font-semibold hover:text-primary"
          >
            Browse all stories <ArrowUpRight className="h-4 w-4" />
          </Link>
        </div>
        <ReviewQueryNotice query={reviewsQuery} className="mb-7" />
        {reviewsQuery.isSuccess && reviewsQuery.data.length > 0 && groupStories.length === 0 && (
          <p className="mb-7 text-sm text-muted-foreground" role="status">
            No published group traveller stories are available right now.
          </p>
        )}
        <div className="grid gap-6 md:grid-cols-3">
          {groupStories.map((review) => (
            <ReviewCard key={review.id} review={review} />
          ))}
        </div>
      </section>

      <section className="bg-secondary/55 py-20 md:py-28">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 lg:grid-cols-[0.7fr_1.3fr] lg:px-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">
              Before you gather everyone
            </p>
            <h2 className="mt-4 font-display text-4xl font-light leading-tight sm:text-5xl">
              Group trip FAQs.
            </h2>
          </div>
          <Accordion type="single" collapsible className="border-t border-border">
            {faqs.map((faq, index) => (
              <AccordionItem key={faq.question} value={`group-faq-${index}`}>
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

      <section className="relative overflow-hidden bg-ink px-5 py-20 text-ink-foreground md:py-28">
        <div className="absolute -right-32 -top-32 h-96 w-96 rounded-full border border-gold/20" />
        <div className="absolute -right-12 -top-12 h-56 w-56 rounded-full border border-gold/20" />
        <div className="relative mx-auto flex max-w-7xl flex-col items-start justify-between gap-8 md:flex-row md:items-end">
          <div className="max-w-3xl">
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-gold">
              Bring your people together
            </p>
            <h2 className="mt-4 font-display text-4xl font-light leading-tight sm:text-6xl">
              Start with the journey you want to share.
            </h2>
            <p className="mt-5 max-w-2xl text-ink-foreground/70">
              Tell us who is travelling and where you have in mind; a planner will follow up with
              options.
            </p>
          </div>
          <button
            type="button"
            onClick={openManually}
            className="inline-flex shrink-0 items-center gap-2 rounded-full bg-primary px-7 py-4 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition-transform hover:-translate-y-0.5"
          >
            Start a group enquiry <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </section>

      <EnquiryDialog
        open={enquiryOpen}
        onOpenChange={onOpenChange}
        title={configuredCopy(enquiryForm.data?.popupHeading, POPUP_TITLE)}
        description={configuredCopy(enquiryForm.data?.popupDescription, POPUP_DESCRIPTION)}
      >
        <GroupEnquiryForm />
      </EnquiryDialog>
    </>
  );
}
