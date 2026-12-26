import { createFileRoute } from "@tanstack/react-router";
import { usePublicSettings } from "@/lib/api/queries";
import { img } from "@/lib/images";
import { R2Image } from "@/components/site/R2Image";
import { PageHero } from "@/components/site/PageHero";
import { Reveal } from "@/components/site/Reveal";
import { JourneyFeature } from "@/components/site/JourneyFeature";
import { PlanTripLink } from "@/components/site/PlanTripLink";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: "About our travel planning" },
      { name: "description", content: "Learn about our approach to planning thoughtful journeys." },
      { property: "og:title", content: "About our travel planning" },
      { property: "og:description", content: "Thoughtful journeys, planned around you." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: About,
});

function About() {
  const settingsQuery = usePublicSettings();
  const settings = settingsQuery.data;
  const business = settings?.business;
  const services = settings?.website.services ?? [];
  const aboutText = business
    ? `${business.name} plans journeys across India and the world.${business.address ? ` Find us at ${business.address}.` : ""}`
    : "Thoughtful journeys across India and the world, shaped around you.";

  return (
    <>
      <PageHero
        eyebrow="About us"
        title="We plan journeys the way you'd plan them for family."
        text={aboutText}
        image={img.rajasthan}
      />
      <section className="mx-auto grid max-w-7xl items-center gap-14 px-5 py-24 lg:grid-cols-2 lg:px-8">
        <Reveal>
          <R2Image
            src={img.group}
            alt="Travellers together on the dunes"
            loading="lazy"
            className="aspect-[4/5] w-full rounded-[200px_200px_2rem_2rem] object-cover"
          />
        </Reveal>
        <Reveal delay={0.1}>
          <h2 className="text-5xl font-light leading-tight">
            Journeys shaped around <em className="text-primary">you</em>.
          </h2>
          <p className="mt-6 text-lg text-muted-foreground">
            Every trip begins with listening. Who's travelling, what you love, what you'd rather
            skip. Then we arrange everything — flights, stays, sightseeing, visas and forex — so the
            journey feels effortless.
          </p>
          {services.length > 0 ? (
            <div className="mt-10 grid grid-cols-2 gap-3">
              {services.map((s, i) => (
                <div key={s} className="rounded-2xl bg-secondary p-5">
                  <span className="font-display text-sm italic text-primary">0{i + 1}</span>
                  <p className="mt-1 font-medium">{s}</p>
                </div>
              ))}
            </div>
          ) : (
            settingsQuery.isSuccess && (
              <p className="mt-10 text-sm text-muted-foreground" role="status">
                No public services are available right now.
              </p>
            )
          )}
          <PlanTripLink className="mt-10 inline-flex rounded-full bg-primary px-7 py-3.5 text-sm font-semibold text-primary-foreground">
            Start planning
          </PlanTripLink>
        </Reveal>
      </section>
      <JourneyFeature
        eyebrow="Your story, your way"
        title="Let's make your next journey unforgettable."
        description="Share the places you dream about. We'll take care of the details that make the journey feel effortless."
        linkText="Start planning"
      />
    </>
  );
}
