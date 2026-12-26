import { createFileRoute, Link } from "@tanstack/react-router";
import { zodValidator, fallback } from "@tanstack/zod-adapter";
import { z } from "zod";
import { Search } from "lucide-react";
import { useEffect } from "react";
import { fmt } from "@/lib/data";
import { useDestinations, usePackages } from "@/lib/api/queries";
import { DestinationQueryNotice } from "@/components/site/DestinationQueryNotice";
import { PackageQueryNotice } from "@/components/site/PackageQueryNotice";
import { img } from "@/lib/images";
import { R2Image } from "@/components/site/R2Image";
import { PageHero } from "@/components/site/PageHero";
import { Reveal } from "@/components/site/Reveal";
import { PlanTripLink } from "@/components/site/PlanTripLink";
import { trackDestinationView } from "@/lib/analytics";

const schema = z.object({
  region: fallback(z.string(), "all").default("all"),
  q: fallback(z.string(), "").default(""),
  focus: z.string().optional(),
});

export const Route = createFileRoute("/destinations")({
  validateSearch: zodValidator(schema),
  head: () => ({
    meta: [
      { title: "Destinations — Dream Planet" },
      {
        name: "description",
        content:
          "Explore domestic and international destinations: Kashmir, Kerala, Rajasthan, Andaman, Maldives, Bali, Dubai, Thailand and Switzerland.",
      },
      { property: "og:title", content: "Destinations — Dream Planet" },
      {
        property: "og:description",
        content: "Domestic and international journeys, curated by Dream Planet.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Destinations,
});

function Destinations() {
  const { region, q, focus } = Route.useSearch();
  const navigate = Route.useNavigate();
  const destinationsQuery = useDestinations();
  const packagesQuery = usePackages();
  const packages = packagesQuery.data ?? [];
  const destinations = destinationsQuery.data ?? [];
  const list = destinations.filter(
    (d) =>
      (region === "all" || d.region === region) && d.name.toLowerCase().includes(q.toLowerCase()),
  );
  useEffect(() => {
    if (focus)
      document.getElementById(focus)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [focus]);
  // There is no separate destination page: links open this list with `?focus=<slug>`,
  // so a focused destination is what counts as a destination view.
  useEffect(() => {
    if (focus) void trackDestinationView(focus);
  }, [focus]);

  return (
    <>
      <PageHero
        eyebrow="The Atlas"
        title="Every destination, a different version of you."
        text="From Himalayan lakes to island lagoons — browse by India or the world."
        image={img.switzerland}
      />
      <section className="mx-auto max-w-7xl px-5 py-16 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex rounded-full bg-secondary p-1">
            {[
              ["all", "All"],
              ["domestic", "India"],
              ["international", "International"],
            ].map(([v, l]) => (
              <button
                key={v}
                onClick={() => navigate({ to: ".", search: (p) => ({ ...p, region: v ?? "all" }) })}
                className={`rounded-full px-5 py-2 text-sm font-medium ${region === v ? "bg-ink text-ink-foreground" : ""}`}
              >
                {l}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 rounded-full border border-input bg-card px-4 py-2.5">
            <Search className="h-4 w-4 text-muted-foreground" />
            <input
              value={q}
              onChange={(e) =>
                navigate({ to: ".", search: (p) => ({ ...p, q: e.target.value }), replace: true })
              }
              placeholder="Search destinations"
              aria-label="Search destinations"
              className="bg-transparent text-sm outline-hidden"
            />
          </label>
        </div>
        <DestinationQueryNotice query={destinationsQuery} className="mt-6" />
        <PackageQueryNotice query={packagesQuery} className="mt-3" />
        {!destinationsQuery.isPending && !destinationsQuery.isError && list.length === 0 && (
          <p className="py-24 text-center font-display text-3xl text-muted-foreground">
            No destinations match — try another search.
          </p>
        )}
        <div className="mt-14 space-y-24">
          {list.map((d, i) => {
            const rel = packagesQuery.isSuccess
              ? packages.filter((p) => p.destination === d.slug)
              : [];
            return (
              <Reveal key={d.slug}>
                <article
                  id={d.slug}
                  className={`grid items-center gap-10 md:grid-cols-2 ${focus === d.slug ? "rounded-[2rem] ring-2 ring-primary ring-offset-8 ring-offset-background" : ""}`}
                >
                  <div className={`relative ${i % 2 ? "md:order-2" : ""}`}>
                    <R2Image
                      src={d.image}
                      alt={d.name}
                      loading="lazy"
                      className={`aspect-[4/5] w-full object-cover shadow-(--shadow-float) ${i % 2 ? "rounded-[200px_200px_2rem_2rem]" : "rounded-[2rem_200px_2rem_2rem]"}`}
                    />
                    <span className="absolute -bottom-6 left-6 rounded-full bg-primary px-5 py-2 text-xs font-semibold uppercase tracking-widest text-primary-foreground">
                      {d.region === "domestic" ? "India" : d.country}
                    </span>
                  </div>
                  <div>
                    <p className="font-display text-lg italic text-primary">{d.mood}</p>
                    <h2 className="mt-2 text-6xl font-light md:text-7xl">{d.name}</h2>
                    <p className="mt-5 max-w-md text-lg text-muted-foreground">{d.blurb}</p>
                    <p className="mt-4 text-sm">
                      <span className="font-semibold">Best time:</span> {d.bestTime}
                    </p>
                    <div className="mt-8 space-y-2">
                      {rel.map((p) => (
                        <Link
                          key={p.slug}
                          to="/packages/$slug"
                          params={{ slug: p.slug }}
                          className="flex items-center justify-between rounded-2xl border border-border bg-card px-5 py-4 hover:border-primary"
                        >
                          <span>
                            <span className="font-display text-xl">{p.title}</span>
                            <span className="block text-xs text-muted-foreground">
                              {p.nights}N / {p.days}D · {p.category}
                            </span>
                          </span>
                          <span className="font-display text-lg text-primary">{fmt(p.price)}</span>
                        </Link>
                      ))}
                      <PlanTripLink className="inline-block pt-2 text-sm font-semibold underline-offset-4 hover:underline">
                        Design a custom {d.name} trip →
                      </PlanTripLink>
                    </div>
                  </div>
                </article>
              </Reveal>
            );
          })}
        </div>
      </section>
    </>
  );
}
