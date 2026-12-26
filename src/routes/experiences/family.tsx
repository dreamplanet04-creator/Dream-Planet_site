import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Compass,
  Heart,
  Leaf,
  MapPin,
  Sun,
  UsersRound,
} from "lucide-react";
import { EnquiryDialog } from "@/components/site/EnquiryDialog";
import { FamilyEnquiryForm } from "@/components/site/FamilyEnquiryForm";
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
    question: "Can a trip work for different ages?",
    answer:
      "Share the ages of everyone travelling and the pace your family prefers. The team can use those details to discuss suitable itinerary options.",
  },
  {
    question: "Can we start with an existing family package?",
    answer:
      "Browse the published family packages on this page and review each itinerary. Use the enquiry to ask about your dates and needs.",
  },
  {
    question: "Can we request a different destination?",
    answer:
      "Yes. The form includes destinations already in Dream Planet’s destination list, and you can mention another preference in special requirements.",
  },
  {
    question: "Does the enquiry form send our details?",
    answer:
      "Yes. Submitting the form sends your details to our team’s enquiry system so a planner can follow up. It does not make a booking or take payment.",
  },
];

export const Route = createFileRoute("/experiences/family")({
  head: () => ({
    meta: [
      { title: "Family Holidays — Dream Planet" },
      {
        name: "description",
        content:
          "Explore family destinations and existing family holiday packages with Dream Planet.",
      },
      { property: "og:title", content: "Family Holidays — Dream Planet" },
      {
        property: "og:description",
        content: "Thoughtful family travel ideas with space for every age and pace.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: FamilyExperience,
});

const POPUP_TITLE = "Plan a family holiday";
const POPUP_DESCRIPTION =
  "Share your family’s travel preferences and a planner will get back to you.";

function FamilyExperience() {
  const destinationsQuery = useDestinations();
  const packagesQuery = usePackages({ category: "Family" });
  const reviewsQuery = usePublishedReviews();
  const familyStories = (reviewsQuery.data ?? []).filter((review) =>
    ["andaman", "kerala", "dubai"].includes(review.destination),
  );
  const familyPackages = packagesQuery.data ?? [];
  const familyMoments = familyPackages
    .flatMap((travelPackage) =>
      travelPackage.highlights.map((highlight) => ({
        title: highlight,
        detail: travelPackage.title,
        image: travelPackage.image,
      })),
    )
    .slice(0, 3);
  const destinations = destinationsQuery.data ?? [];
  const familyDestinations = destinations.filter(({ slug }) =>
    ["kerala", "andaman", "rajasthan"].includes(slug),
  );
  const enquiryForm = useEnquiryFormSetting("Family");
  const {
    open: enquiryOpen,
    openManually,
    onOpenChange,
  } = useSessionEnquiryDialog("dp:experience:family:enquiry-opened", {
    enabled: enquiryForm.data?.popupEnabled ?? true,
  });

  return (
    <>
      <section className="relative min-h-[min(740px,90svh)] overflow-hidden bg-ink text-ink-foreground">
        <R2Image
          src={img.kerala}
          alt="Kerala scenery from a Dream Planet family itinerary"
          fetchPriority="high"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-linear-to-r from-ink/85 via-ink/55 to-ink/15" />
        <div className="relative mx-auto flex min-h-[min(740px,90svh)] max-w-7xl items-end px-5 pb-20 pt-36 lg:px-8 lg:pb-24">
          <div className="max-w-3xl">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.3em] text-gold">
              <UsersRound className="h-4 w-4" /> Dream Planet · Family holidays
            </p>
            <h1 className="mt-6 font-display text-[clamp(3.2rem,8vw,7rem)] font-light leading-[0.94]">
              Big memories, at <em className="text-primary">everyone’s</em> pace.
            </h1>
            <p className="mt-6 max-w-2xl text-base leading-relaxed text-ink-foreground/85 sm:text-lg">
              Make room for little discoveries, slower moments and the details that help a family
              feel at ease on the way.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={openManually}
                className="inline-flex items-center gap-2 rounded-full bg-primary px-7 py-4 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition-transform hover:-translate-y-0.5"
              >
                Plan a family holiday <ArrowRight className="h-4 w-4" />
              </button>
              <a
                href="#family-destinations"
                className="inline-flex items-center gap-2 rounded-full border border-ink-foreground/35 px-5 py-4 text-sm font-medium hover:border-gold hover:text-gold"
              >
                Explore places <ArrowDown className="h-4 w-4" />
              </a>
            </div>
            <div className="mt-8 flex flex-wrap gap-x-5 gap-y-2 text-xs text-ink-foreground/75">
              <span>For the whole family</span>
              <span aria-hidden>·</span>
              <span>Choose your own pace</span>
              <span aria-hidden>·</span>
              <span>Start with a real itinerary</span>
            </div>
          </div>
        </div>
        <div className="absolute bottom-8 right-8 hidden max-w-52 rounded-2xl border border-white/25 bg-ink/35 p-4 text-sm leading-relaxed text-ink-foreground backdrop-blur-md lg:block">
          <Heart className="mb-2 h-4 w-4 text-gold" />
          The best moments happen in between the plans.
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl gap-10 px-5 py-20 md:grid-cols-[0.85fr_1.15fr] md:items-center md:py-28 lg:px-8">
        <div className="relative min-h-[320px] overflow-hidden rounded-[2rem] bg-secondary sm:min-h-[420px]">
          <R2Image
            src={img.andaman}
            alt="Andaman shoreline featured in an existing family package"
            loading="lazy"
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-linear-to-t from-ink/65 to-transparent" />
          <span className="absolute bottom-5 left-5 flex items-center gap-2 text-sm text-ink-foreground">
            <MapPin className="h-4 w-4 text-gold" /> A place to explore together
          </span>
        </div>
        <div className="md:pl-5">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">
            Travel made for togetherness
          </p>
          <h2 className="mt-4 max-w-xl font-display text-4xl font-light leading-tight sm:text-5xl">
            A holiday where every generation finds its moment.
          </h2>
          <p className="mt-5 text-lg leading-relaxed text-muted-foreground">
            Family travel is a balance of interests, energy and time together. Begin with what
            everyone enjoys, then explore a destination and pace that feel right for your family.
          </p>
          <p className="mt-4 leading-relaxed text-muted-foreground">
            Dream Planet’s current family journeys offer a starting point: Kerala’s hills and
            backwaters, or the islands and beaches of Andaman.
          </p>
          <div className="mt-8 flex items-center gap-3 text-sm font-medium text-foreground">
            <span className="grid h-10 w-10 place-items-center rounded-full bg-accent/65 text-primary">
              <Sun className="h-5 w-5" />
            </span>
            A little more space for the moments that matter
          </div>
        </div>
      </section>

      <section id="family-destinations" className="bg-accent/25 py-20 md:py-28">
        <div className="mx-auto max-w-7xl px-5 lg:px-8">
          <div className="mb-10 flex flex-wrap items-end justify-between gap-5">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">
                Somewhere for everyone
              </p>
              <h2 className="mt-4 font-display text-4xl font-light leading-tight sm:text-5xl">
                Find your family’s kind of away.
              </h2>
              <p className="mt-4 max-w-xl leading-relaxed text-muted-foreground">
                These destination profiles are part of Dream Planet’s existing collection. Follow
                the imagery, then explore the itinerary details.
              </p>
            </div>
            <Link
              to="/destinations"
              className="inline-flex items-center gap-2 text-sm font-semibold hover:text-primary"
            >
              See all destinations <ArrowUpRight className="h-4 w-4" />
            </Link>
          </div>
          <DestinationQueryNotice query={destinationsQuery} className="mb-5" />
          <div className="grid gap-4 md:grid-cols-5">
            {familyDestinations.map((destination, index) => (
              <Link
                key={destination.slug}
                to="/destinations"
                search={{ region: "all", q: "", focus: destination.slug }}
                className={`group relative min-h-[300px] overflow-hidden rounded-[1.75rem] bg-ink text-ink-foreground md:col-span-2 ${index === 0 ? "md:col-span-3 md:row-span-2 md:min-h-[620px]" : ""}`}
              >
                <R2Image
                  src={destination.image}
                  alt={destination.name}
                  loading="lazy"
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-linear-to-t from-ink/85 via-transparent to-ink/10" />
                <div className="absolute inset-x-5 bottom-5 flex items-end justify-between gap-3 sm:inset-x-6 sm:bottom-6">
                  <div>
                    <p className="text-xs uppercase tracking-[0.2em] text-gold">
                      {destination.mood}
                    </p>
                    <h3 className="mt-1 font-display text-3xl sm:text-4xl">{destination.name}</h3>
                  </div>
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-white/45 transition-colors group-hover:border-primary group-hover:bg-primary">
                    <ArrowUpRight className="h-4 w-4" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-20 md:py-28 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-[0.7fr_1.3fr] lg:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">
              Ready-made starting points
            </p>
            <h2 className="mt-4 font-display text-4xl font-light leading-tight sm:text-5xl">
              Family packages, already in the collection.
            </h2>
          </div>
          <p className="max-w-2xl leading-relaxed text-muted-foreground lg:justify-self-end">
            Explore the existing itineraries and their listed details. Use them as a guide to the
            kind of journey you might want to plan.
          </p>
        </div>
        <div className="mt-10 grid gap-7 sm:grid-cols-2">
          {familyPackages.map((travelPackage) => (
            <PackageCard key={travelPackage.slug} p={travelPackage} tall />
          ))}
          <PackageQueryNotice query={packagesQuery} />
          {packagesQuery.isSuccess && familyPackages.length === 0 && (
            <p className="text-sm text-muted-foreground" role="status">
              No published family packages are available right now.
            </p>
          )}
        </div>
      </section>

      <section className="overflow-hidden bg-secondary/55 py-20 md:py-28">
        <div className="mx-auto max-w-7xl px-5 lg:px-8">
          <div className="grid gap-8 md:grid-cols-[0.75fr_1.25fr] md:items-end">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">
                Little discoveries, shared
              </p>
              <h2 className="mt-4 max-w-lg font-display text-4xl font-light leading-tight sm:text-5xl">
                Three moments from the current itineraries.
              </h2>
            </div>
            <p className="max-w-2xl leading-relaxed text-muted-foreground md:justify-self-end">
              These highlights come from published family packages. Activities and availability
              depend on the specific itinerary and its details.
            </p>
          </div>
          <div className="mt-10 grid gap-4 lg:grid-cols-3">
            {familyMoments.map((moment, index) => (
              <article
                key={`${moment.detail}-${moment.title}`}
                className="group relative min-h-[350px] overflow-hidden rounded-[1.75rem] bg-ink text-ink-foreground"
              >
                <R2Image
                  src={moment.image}
                  alt=""
                  loading="lazy"
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-linear-to-t from-ink/90 via-ink/10 to-transparent" />
                <div className="absolute inset-x-5 bottom-5">
                  <p className="text-xs font-semibold tracking-widest text-gold">0{index + 1}</p>
                  <h3 className="mt-2 font-display text-2xl">{moment.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-foreground/80">
                    {moment.detail}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl gap-12 px-5 py-20 md:grid-cols-[0.8fr_1.2fr] md:py-28 lg:px-8">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">
            The Dream Planet approach
          </p>
          <h2 className="mt-4 max-w-lg font-display text-4xl font-light leading-tight sm:text-5xl">
            Start with what your family needs.
          </h2>
          <p className="mt-5 max-w-lg leading-relaxed text-muted-foreground">
            Share a few practical details and the kind of days everyone enjoys. They make a useful
            foundation for planning the next steps together.
          </p>
        </div>
        <div className="divide-y divide-border border-y border-border">
          {[
            {
              icon: UsersRound,
              title: "Every age, considered",
              text: "Let the team know who is travelling and what makes a day comfortable for them.",
            },
            {
              icon: Leaf,
              title: "A pace that feels right",
              text: "Balance time together with rest, movement and the places you want to explore.",
            },
            {
              icon: Compass,
              title: "Details in one conversation",
              text: "Bring destination, travel month, departure city and budget into the same first brief.",
            },
          ].map(({ icon: Icon, title, text }, index) => (
            <article
              key={title}
              className="grid grid-cols-[2.5rem_1fr_auto] items-center gap-4 py-5"
            >
              <span className="grid h-10 w-10 place-items-center rounded-full bg-accent/55 text-primary">
                <Icon className="h-5 w-5" />
              </span>
              <div>
                <h3 className="font-display text-xl">{title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{text}</p>
              </div>
              <span className="text-xs tracking-widest text-muted-foreground">0{index + 1}</span>
            </article>
          ))}
        </div>
      </section>

      <section className="bg-ink py-20 text-ink-foreground md:py-28">
        <div className="mx-auto grid max-w-7xl gap-12 px-5 lg:grid-cols-[0.75fr_1.25fr] lg:px-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-gold">
              From idea to itinerary
            </p>
            <h2 className="mt-4 font-display text-4xl font-light leading-tight sm:text-5xl">
              A clear path to planning together.
            </h2>
          </div>
          <ol className="grid gap-0 border-t border-ink-foreground/20 sm:grid-cols-2">
            {[
              [
                "01",
                "Tell us who's coming",
                "Share travellers’ ages, interests and practical needs.",
              ],
              [
                "02",
                "Choose a direction",
                "Talk through the destination and dates you have in mind.",
              ],
              [
                "03",
                "Review the options",
                "Look at itinerary details, budget and travel arrangements.",
              ],
              [
                "04",
                "Confirm what works",
                "Move ahead only once the final plan and details are clear.",
              ],
            ].map(([number, title, text]) => (
              <li key={number} className="border-b border-ink-foreground/20 py-6 sm:pr-7">
                <span className="text-xs font-semibold tracking-widest text-gold">{number}</span>
                <h3 className="mt-3 font-display text-2xl">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-foreground/70">{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-20 md:py-28 lg:px-8">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-5">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">
              Notes from the road
            </p>
            <h2 className="mt-4 font-display text-4xl font-light leading-tight sm:text-5xl">
              Family moments in the traveller stories.
            </h2>
          </div>
          <Link
            to="/testimonials"
            className="inline-flex items-center gap-2 text-sm font-semibold hover:text-primary"
          >
            Browse traveller stories <ArrowUpRight className="h-4 w-4" />
          </Link>
        </div>
        <ReviewQueryNotice query={reviewsQuery} className="mb-7" />
        {reviewsQuery.isSuccess && reviewsQuery.data.length > 0 && familyStories.length === 0 && (
          <p className="mb-7 text-sm text-muted-foreground" role="status">
            No published family traveller stories are available right now.
          </p>
        )}
        <div className="grid gap-6 md:grid-cols-3">
          {familyStories.map((review) => (
            <ReviewCard key={review.id} review={review} />
          ))}
        </div>
      </section>

      <section className="bg-accent/25 py-20 md:py-28">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 lg:grid-cols-[0.7fr_1.3fr] lg:px-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">
              Good to know
            </p>
            <h2 className="mt-4 font-display text-4xl font-light leading-tight sm:text-5xl">
              Family holiday FAQs.
            </h2>
          </div>
          <Accordion type="single" collapsible className="border-t border-border">
            {faqs.map((faq, index) => (
              <AccordionItem key={faq.question} value={`family-faq-${index}`}>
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
        <div className="absolute -right-20 -top-32 h-96 w-96 rounded-full border border-white/20" />
        <div className="absolute -right-8 -top-20 h-72 w-72 rounded-full border border-white/20" />
        <div className="relative mx-auto flex max-w-7xl flex-col items-start justify-between gap-8 md:flex-row md:items-end">
          <div className="max-w-3xl">
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary-foreground/75">
              Your next family story
            </p>
            <h2 className="mt-4 font-display text-4xl font-light leading-tight sm:text-6xl">
              Tell us what makes a holiday yours.
            </h2>
            <p className="mt-5 max-w-2xl text-primary-foreground/80">
              Share your dates, traveller mix and preferences; a planner will follow up with ideas.
            </p>
          </div>
          <button
            type="button"
            onClick={openManually}
            className="inline-flex shrink-0 items-center gap-2 rounded-full bg-background px-7 py-4 text-sm font-semibold text-foreground transition-transform hover:-translate-y-0.5"
          >
            Start a family enquiry <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </section>

      <EnquiryDialog
        open={enquiryOpen}
        onOpenChange={onOpenChange}
        title={configuredCopy(enquiryForm.data?.popupHeading, POPUP_TITLE)}
        description={configuredCopy(enquiryForm.data?.popupDescription, POPUP_DESCRIPTION)}
      >
        <FamilyEnquiryForm />
      </EnquiryDialog>
    </>
  );
}
