import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  BriefcaseBusiness,
  Building2,
  GraduationCap,
  MapPinned,
  Mountain,
  Presentation,
  Trophy,
  UsersRound,
} from "lucide-react";
import { CorporateEnquiryForm } from "@/components/site/CorporateEnquiryForm";
import { EnquiryDialog } from "@/components/site/EnquiryDialog";
import { R2Image } from "@/components/site/R2Image";
import { useSessionEnquiryDialog } from "@/hooks/useSessionEnquiryDialog";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { useDestinations, useEnquiryFormSetting } from "@/lib/api/queries";
import { configuredCopy } from "@/lib/enquiry-forms";
import { DestinationQueryNotice } from "@/components/site/DestinationQueryNotice";
import { img } from "@/lib/images";

const eventServices = [
  {
    title: "Meetings",
    text: "Bring people together in a setting that gives the agenda room to breathe.",
    icon: Presentation,
  },
  {
    title: "Conferences",
    text: "Coordinate the destination, stay and travel around your programme.",
    icon: Building2,
  },
  {
    title: "Incentive travel",
    text: "Shape a shared journey around the people and milestones you want to celebrate.",
    icon: Trophy,
  },
  {
    title: "Exhibitions",
    text: "Plan the travel details around your team’s exhibition schedule.",
    icon: BriefcaseBusiness,
  },
  {
    title: "Corporate retreats",
    text: "Take a team away from routine for focused time together.",
    icon: Mountain,
  },
  {
    title: "Team building",
    text: "Make space for group experiences alongside the travel plan.",
    icon: UsersRound,
  },
  {
    title: "Educational tours",
    text: "Build a practical itinerary around learning objectives and visits.",
    icon: GraduationCap,
  },
];

const process = [
  {
    number: "01",
    title: "Share your brief",
    text: "Tell us what you are planning, where you want to go and who is travelling.",
  },
  {
    number: "02",
    title: "Talk it through",
    text: "We clarify the priorities, schedule, group needs and budget range with you.",
  },
  {
    number: "03",
    title: "Shape the plan",
    text: "Review a proposed itinerary and refine the details to suit your event.",
  },
  {
    number: "04",
    title: "Travel together",
    text: "Move into the confirmed arrangements with a clear plan for the journey.",
  },
];

const faqs = [
  {
    question: "What kinds of corporate travel can I enquire about?",
    answer:
      "You can enquire about meetings, conferences, incentive travel, exhibitions, retreats, team-building trips and educational tours.",
  },
  {
    question: "Can we request a domestic or international destination?",
    answer:
      "Yes. Choose from the Dream Planet destination list in the form, or mention another destination in the requirements field so the team can review your brief.",
  },
  {
    question: "What details should we include in our first enquiry?",
    answer:
      "An approximate travel month, destination, delegate count, duration and budget range help describe your plans. Venue and logistics details are optional at this stage.",
  },
  {
    question: "What happens after I submit the form?",
    answer:
      "Your details are sent to our team’s enquiry system and a planner follows up. The form does not create a booking or take payment.",
  },
];

export const Route = createFileRoute("/experiences/corporate")({
  head: () => ({
    meta: [
      { title: "Corporate Travel — Dream Planet" },
      {
        name: "description",
        content:
          "Plan corporate meetings, conferences, retreats and group travel with Dream Planet.",
      },
      { property: "og:title", content: "Corporate Travel — Dream Planet" },
      {
        property: "og:description",
        content: "Corporate journeys planned around your event, destination and team.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: CorporateExperience,
});

const POPUP_TITLE = "Plan your corporate journey";
const POPUP_DESCRIPTION = "Share a few details about your event and our team will get back to you.";

function CorporateExperience() {
  const destinationsQuery = useDestinations();
  const destinations = destinationsQuery.data ?? [];
  const corporateDestinations = destinations.filter(({ slug }) =>
    ["dubai", "kerala", "switzerland", "thailand"].includes(slug),
  );
  const enquiryForm = useEnquiryFormSetting("Corporate");
  const {
    open: enquiryOpen,
    openManually,
    onOpenChange,
  } = useSessionEnquiryDialog("dp:experience:corporate:enquiry-opened", {
    enabled: enquiryForm.data?.popupEnabled ?? true,
  });

  return (
    <>
      <section className="relative min-h-[min(780px,92svh)] overflow-hidden bg-ink text-ink-foreground">
        <R2Image
          src={img.group}
          alt="A group of travellers setting out together"
          fetchPriority="high"
          className="absolute inset-0 h-full w-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-linear-to-r from-ink via-ink/80 to-ink/20" />
        <div className="relative mx-auto flex min-h-[min(780px,92svh)] max-w-7xl items-end px-5 pb-20 pt-36 lg:px-8 lg:pb-24">
          <div className="max-w-3xl">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.3em] text-gold">
              <BriefcaseBusiness className="h-4 w-4" /> Dream Planet · Corporate travel
            </p>
            <h1 className="mt-6 max-w-3xl text-[clamp(3rem,8vw,6.8rem)] font-light leading-[0.95]">
              Corporate travel, <em className="text-primary">thoughtfully</em> coordinated.
            </h1>
            <p className="mt-6 max-w-2xl text-base text-ink-foreground/80 sm:text-lg">
              Meetings, incentive journeys and team retreats shaped around your purpose, people and
              plans.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={openManually}
                className="inline-flex items-center gap-2 rounded-full bg-primary px-7 py-4 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition-transform hover:-translate-y-0.5"
              >
                Discuss your event <ArrowRight className="h-4 w-4" />
              </button>
              <a
                href="#corporate-services"
                className="inline-flex items-center gap-2 rounded-full border border-ink-foreground/30 px-6 py-4 text-sm font-medium hover:border-gold hover:text-gold"
              >
                Explore services <ArrowDown className="h-4 w-4" />
              </a>
            </div>
            <p className="mt-8 text-xs text-ink-foreground/60">
              Meetings · Conferences · Incentives · Team journeys
            </p>
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl gap-10 px-5 py-20 md:grid-cols-[0.7fr_1.3fr] md:items-start md:py-28 lg:px-8">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">
            Travel with a purpose
          </p>
          <h2 className="mt-4 text-4xl font-light leading-tight md:text-5xl">
            Good journeys make room for good work.
          </h2>
        </div>
        <div className="max-w-3xl md:pt-1">
          <p className="text-lg leading-relaxed text-muted-foreground">
            Corporate travel has its own moving parts: people, schedules, destinations and the
            reason everyone is gathering. Dream Planet helps bring those details into one considered
            travel plan, whether you are organising a focused meeting, a team retreat or a larger
            event.
          </p>
          <p className="mt-5 leading-relaxed text-muted-foreground">
            Start with the essentials. We’ll use your brief to understand what the trip needs to do
            for your team and what arrangements matter most.
          </p>
        </div>
      </section>

      <section id="corporate-services" className="bg-secondary/70 py-20 md:py-28">
        <div className="mx-auto grid max-w-7xl gap-12 px-5 lg:grid-cols-[0.75fr_1.25fr] lg:px-8">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">
              What we can plan
            </p>
            <h2 className="mt-4 text-4xl font-light leading-tight md:text-5xl">
              One journey. Many ways to bring people together.
            </h2>
            <p className="mt-5 max-w-md leading-relaxed text-muted-foreground">
              Tell us what your event needs to achieve; we’ll help shape the travel around it.
            </p>
            <button
              type="button"
              onClick={openManually}
              className="mt-7 inline-flex items-center gap-2 text-sm font-semibold text-foreground hover:text-primary"
            >
              Talk through your plans <ArrowUpRight className="h-4 w-4" />
            </button>
          </div>
          <div className="divide-y divide-border border-y border-border">
            {eventServices.map(({ title, text, icon: Icon }, index) => (
              <article
                key={title}
                className="grid gap-3 py-5 sm:grid-cols-[3rem_1fr_auto] sm:items-center sm:gap-5"
              >
                <span className="grid h-11 w-11 place-items-center rounded-full bg-background text-primary">
                  <Icon className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="font-display text-2xl">{title}</h3>
                  <p className="mt-1 max-w-xl text-sm leading-relaxed text-muted-foreground">
                    {text}
                  </p>
                </div>
                <span className="hidden font-display text-sm text-muted-foreground sm:block">
                  {String(index + 1).padStart(2, "0")}
                </span>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="relative overflow-hidden bg-ink py-20 text-ink-foreground md:py-28">
        <div className="mx-auto max-w-7xl px-5 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-gold">
              The Dream Planet approach
            </p>
            <h2 className="mt-4 text-4xl font-light leading-tight md:text-5xl">
              Clear plans for the people behind the event.
            </h2>
          </div>
          <div className="mt-12 grid gap-8 border-t border-ink-foreground/20 pt-8 md:grid-cols-3">
            {[
              {
                number: "01",
                title: "Built around your brief",
                text: "Start with your event goals, travel window, team size and budget—not a one-size-fits-all itinerary.",
              },
              {
                number: "02",
                title: "Details considered together",
                text: "Bring destination, accommodation, transport and event logistics into the same planning conversation.",
              },
              {
                number: "03",
                title: "A plan your team can use",
                text: "Keep the proposed journey and its key arrangements clear as the details take shape.",
              },
            ].map((item) => (
              <article key={item.number} className="border-l border-primary/70 pl-5">
                <span className="text-xs font-semibold tracking-widest text-gold">
                  {item.number}
                </span>
                <h3 className="mt-4 font-display text-2xl">{item.title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-ink-foreground/70">{item.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-20 md:py-28 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">
              A world of possibilities
            </p>
            <h2 className="mt-4 text-4xl font-light leading-tight md:text-5xl">
              Start with a destination.
            </h2>
            <p className="mt-4 text-muted-foreground">
              Explore destinations already featured in Dream Planet journeys and packages.
            </p>
          </div>
          <Link
            to="/destinations"
            className="inline-flex items-center gap-2 text-sm font-semibold hover:text-primary"
          >
            Browse all destinations <ArrowUpRight className="h-4 w-4" />
          </Link>
        </div>
        <DestinationQueryNotice query={destinationsQuery} className="mt-5" />
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {corporateDestinations.map((destination, index) => (
            <Link
              key={destination.slug}
              to="/destinations"
              search={{ region: "all", q: "", focus: destination.slug }}
              className={`group relative min-h-72 overflow-hidden rounded-[1.5rem] bg-ink text-ink-foreground ${index === 1 ? "lg:mt-10" : ""}`}
            >
              <R2Image
                src={destination.image}
                alt={destination.name}
                loading="lazy"
                className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-linear-to-t from-ink/90 via-ink/15 to-transparent" />
              <div className="absolute inset-x-5 bottom-5">
                <p className="text-xs uppercase tracking-[0.2em] text-gold">{destination.mood}</p>
                <h3 className="mt-1 font-display text-3xl">{destination.name}</h3>
                <span className="mt-2 inline-flex items-center gap-2 text-sm text-ink-foreground/80">
                  Explore destination{" "}
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="bg-accent/35 py-20 md:py-28">
        <div className="mx-auto grid max-w-7xl gap-12 px-5 lg:grid-cols-[0.75fr_1.25fr] lg:px-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">
              From first brief to departure
            </p>
            <h2 className="mt-4 text-4xl font-light leading-tight md:text-5xl">
              A straightforward way to get started.
            </h2>
            <p className="mt-5 max-w-md leading-relaxed text-muted-foreground">
              The first step is a conversation about what you need. The plan follows from there.
            </p>
          </div>
          <ol className="relative space-y-0 border-l border-primary/40 pl-7">
            {process.map((step) => (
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

      <section className="mx-auto grid max-w-7xl gap-8 px-5 py-20 md:grid-cols-2 md:items-center md:py-28 lg:px-8">
        <div className="relative min-h-80 overflow-hidden rounded-[2rem] bg-ink">
          <R2Image
            src={img.kerala}
            alt="A Dream Planet destination for a team journey"
            loading="lazy"
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-linear-to-t from-ink/75 to-transparent" />
          <p className="absolute bottom-5 left-6 flex items-center gap-2 text-sm text-ink-foreground">
            <MapPinned className="h-4 w-4 text-gold" /> Traveller stories from Dream Planet
          </p>
        </div>
        <div className="md:pl-5">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">
            Experiences, shared
          </p>
          <h2 className="mt-4 text-4xl font-light leading-tight md:text-5xl">
            Every team trip has its own story.
          </h2>
          <p className="mt-5 max-w-xl leading-relaxed text-muted-foreground">
            Browse stories shared by Dream Planet travellers. They are personal travel reviews, not
            corporate client case studies.
          </p>
          <Link
            to="/testimonials"
            className="mt-7 inline-flex items-center gap-2 rounded-full border border-foreground/25 px-6 py-3 text-sm font-semibold transition-colors hover:border-primary hover:text-primary"
          >
            Read traveller stories <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      <section className="bg-secondary/60 py-20 md:py-28">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 lg:grid-cols-[0.7fr_1.3fr] lg:px-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">
              Useful details
            </p>
            <h2 className="mt-4 text-4xl font-light leading-tight md:text-5xl">
              Corporate travel FAQs.
            </h2>
            <p className="mt-5 max-w-sm text-muted-foreground">
              A few answers to help you prepare a useful first brief.
            </p>
          </div>
          <Accordion type="single" collapsible className="border-t border-border">
            {faqs.map((faq, index) => (
              <AccordionItem key={faq.question} value={`faq-${index}`}>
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
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-8 md:flex-row md:items-end">
          <div className="max-w-3xl">
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-gold">
              Let’s plan together
            </p>
            <h2 className="mt-4 text-4xl font-light leading-tight md:text-6xl">
              Tell us what brings your team together.
            </h2>
            <p className="mt-5 max-w-2xl text-ink-foreground/70">
              Share the outline of your event and travel needs. The form is currently a demo and
              will not send or store your details.
            </p>
          </div>
          <button
            type="button"
            onClick={openManually}
            className="inline-flex shrink-0 items-center gap-2 rounded-full bg-primary px-7 py-4 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition-transform hover:-translate-y-0.5"
          >
            Open enquiry form <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </section>

      <EnquiryDialog
        open={enquiryOpen}
        onOpenChange={onOpenChange}
        title={configuredCopy(enquiryForm.data?.popupHeading, POPUP_TITLE)}
        description={configuredCopy(enquiryForm.data?.popupDescription, POPUP_DESCRIPTION)}
      >
        <CorporateEnquiryForm />
      </EnquiryDialog>
    </>
  );
}
