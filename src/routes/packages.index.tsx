import { createFileRoute } from "@tanstack/react-router";
import { PlanTripLink } from "@/components/site/PlanTripLink";
import { zodValidator, fallback } from "@tanstack/zod-adapter";
import { z } from "zod";
import { Search } from "lucide-react";
import { experiences, type Category } from "@/lib/data";
import { filterPackages } from "@/lib/filters";
import { img } from "@/lib/images";
import { PageHero } from "@/components/site/PageHero";
import { PackageCard } from "@/components/site/PackageCard";
import {
  useDepartureCities,
  useDepartureCity,
  useDestinations,
  usePackages,
} from "@/lib/api/queries";
import { DestinationQueryNotice } from "@/components/site/DestinationQueryNotice";
import { PackageQueryNotice } from "@/components/site/PackageQueryNotice";
import { DepartureCityQueryNotice } from "@/components/site/DepartureCityQueryNotice";

const schema = z.object({
  q: fallback(z.string(), "").default(""),
  budget: fallback(z.string(), "all").default("all"),
  duration: fallback(z.string(), "all").default("all"),
  category: fallback(z.string(), "all").default("all"),
  sort: fallback(z.string(), "popular").default("popular"),
  city: fallback(z.string(), "all").default("all"),
});

export const Route = createFileRoute("/packages/")({
  validateSearch: zodValidator(schema),
  head: () => ({
    meta: [
      { title: "Holiday Packages — Dream Planet" },
      {
        name: "description",
        content: "Search holiday packages by destination, budget, duration and travel style.",
      },
      { property: "og:title", content: "Holiday Packages — Dream Planet" },
      {
        property: "og:description",
        content: "Group tours, honeymoons, family holidays and luxury getaways.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Packages,
});

function Packages() {
  const s = Route.useSearch();
  const destinationsQuery = useDestinations();
  const searchText = s.q.trim().toLowerCase();
  const destinationFilter = destinationsQuery.data?.find(
    (destination) =>
      destination.slug.toLowerCase() === searchText ||
      destination.name.toLowerCase() === searchText,
  )?.slug;
  const packageCategory =
    experiences.some((experience) => experience.key === s.category) || s.category === "Spiritual"
      ? (s.category as Category)
      : undefined;
  const packagesQuery = usePackages({
    ...(packageCategory ? { category: packageCategory } : {}),
    ...(destinationFilter ? { destination: destinationFilter } : {}),
  });
  const citiesQuery = useDepartureCities();
  const selectedCityQuery = useDepartureCity(s.city === "all" ? "" : s.city);
  const navigate = Route.useNavigate();
  const set = (k: keyof z.infer<typeof schema>, v: string) =>
    navigate({
      to: ".",
      search: (p) => ({ ...p, [k]: v }) as z.infer<typeof schema>,
      replace: true,
    });
  const packages = packagesQuery.data ?? [];
  const cities = citiesQuery.data ?? [];
  const list = packagesQuery.isSuccess
    ? filterPackages(packages, destinationFilter ? { ...s, q: "" } : s)
    : [];
  const sel = "rounded-full border border-input bg-card px-4 py-2.5 text-sm";
  return (
    <>
      <PageHero
        eyebrow="Holiday packages"
        title="Choose a journey, then make it yours."
        text="Every package can be tailored — dates, hotels, meals and pace."
        image={img.maldives}
      />
      <section className="mx-auto max-w-7xl px-5 py-12 lg:px-8">
        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-2">
          {["all", ...experiences.map((e) => e.key), "Spiritual"].map((c) => (
            <button
              key={c}
              onClick={() => set("category", c)}
              className={`shrink-0 rounded-full px-4 py-2 text-sm ${s["category"] === c ? "bg-primary text-primary-foreground" : "bg-secondary"}`}
            >
              {c === "all" ? "All styles" : c}
            </button>
          ))}
        </div>
        <div className="sticky top-20 z-30 mt-4 flex flex-wrap gap-3 rounded-3xl bg-background/90 py-3 backdrop-blur">
          <label className="flex min-w-56 flex-1 items-center gap-2 rounded-full border border-input bg-card px-4 py-2.5">
            <Search className="h-4 w-4 text-muted-foreground" />
            <input
              value={s["q"]}
              onChange={(e) => set("q", e.target.value)}
              placeholder="Search by destination"
              aria-label="Search by destination"
              className="min-w-0 flex-1 bg-transparent text-sm outline-hidden"
            />
          </label>
          <select
            aria-label="Departure city"
            value={s["city"]}
            onChange={(e) => set("city", e.target.value)}
            className={sel}
          >
            <option value="all">From any city</option>
            {packagesQuery.isSuccess &&
              citiesQuery.isSuccess &&
              cities
                .filter((c) => packages.some((p) => p.departures?.includes(c.slug)))
                .map((c) => (
                  <option key={c.slug} value={c.slug}>
                    From {c.name}
                  </option>
                ))}
          </select>
          <select
            aria-label="Budget"
            value={s["budget"]}
            onChange={(e) => set("budget", e.target.value)}
            className={sel}
          >
            <option value="all">Any budget</option>
            <option value="under-40k">Under ₹40,000</option>
            <option value="40k-1l">₹40,000 – ₹1,00,000</option>
            <option value="above-1l">Above ₹1,00,000</option>
          </select>
          <select
            aria-label="Duration"
            value={s["duration"]}
            onChange={(e) => set("duration", e.target.value)}
            className={sel}
          >
            <option value="all">Any duration</option>
            <option value="short">Up to 4 nights</option>
            <option value="long">5+ nights</option>
          </select>
          <select
            aria-label="Sort"
            value={s["sort"]}
            onChange={(e) => set("sort", e.target.value)}
            className={sel}
          >
            <option value="popular">Most popular</option>
            <option value="price-asc">Price: low to high</option>
            <option value="price-desc">Price: high to low</option>
          </select>
        </div>
        <PackageQueryNotice query={packagesQuery} className="mt-6" />
        <DepartureCityQueryNotice query={citiesQuery} className="mt-3" />
        {s.city !== "all" && selectedCityQuery.isError && (
          <div className="mt-3 text-sm text-destructive" role="alert">
            Couldn’t load that published departure city: {selectedCityQuery.error.message}{" "}
            <button
              type="button"
              className="font-semibold underline"
              onClick={() => void selectedCityQuery.refetch()}
            >
              Retry
            </button>
          </div>
        )}
        {s.city !== "all" && selectedCityQuery.data && (
          <p className="mt-3 text-sm text-muted-foreground" role="status">
            Filtering packages departing from {selectedCityQuery.data.name}.
          </p>
        )}
        <DestinationQueryNotice query={destinationsQuery} className="mt-3" />
        {packagesQuery.isSuccess && (
          <p className="mt-6 text-sm text-muted-foreground">
            {list.length} {list.length === 1 ? "journey" : "journeys"}
          </p>
        )}
        {packagesQuery.isSuccess && list.length === 0 ? (
          <div className="py-24 text-center">
            <p className="font-display text-4xl font-light">No journeys match — yet.</p>
            <p className="mt-3 text-muted-foreground">
              Clear the filters, or let us design one just for you.
            </p>
            <div className="mt-6 flex justify-center gap-3">
              <button
                onClick={() => navigate({ to: ".", search: {} })}
                className="rounded-full border border-foreground px-5 py-2.5 text-sm"
              >
                Clear filters
              </button>
              <PlanTripLink className="rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground">
                Plan a custom trip
              </PlanTripLink>
            </div>
          </div>
        ) : packagesQuery.isSuccess ? (
          <div className="mt-6 grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((p, i) => (
              <div key={p.slug} className={i % 3 === 1 ? "lg:mt-12" : ""}>
                <PackageCard p={p} />
              </div>
            ))}
          </div>
        ) : null}
      </section>
    </>
  );
}
