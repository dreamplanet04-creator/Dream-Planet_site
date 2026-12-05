import { createFileRoute } from "@tanstack/react-router";
import { img } from "@/lib/images";
import { PageHero } from "@/components/site/PageHero";
import { EnquiryForm } from "@/components/site/EnquiryForm";
import { BorderBeam } from "@/components/site/BorderBeam";

export const Route = createFileRoute("/plan")({
  head: () => ({ meta: [
    { title: "Plan Your Trip — Dream Planet" },
    { name: "description", content: "Tell us your destination, dates, travellers and budget — we'll design a personalised holiday." },
    { property: "og:title", content: "Plan Your Trip — Dream Planet" },
    { property: "og:description", content: "Custom holidays designed around you." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: () => (
    <>
      <PageHero eyebrow="Custom trip planner" title="Your journey, drawn from scratch." text="Four quick details and a planner will get back with a personalised itinerary." image={img.bali} />
      <section className="mx-auto -mt-12 max-w-3xl px-5 pb-28">
        <div className="relative rounded-[2rem] bg-card p-8 shadow-(--shadow-float) ring-1 ring-border md:p-12">
          <BorderBeam />
          <EnquiryForm kind="custom" fields={["name", "phone", "email", "destination", "dates", "travellers", "budget", "message"]} submitLabel="Plan my journey" />
        </div>
      </section>
    </>
  ),
});
