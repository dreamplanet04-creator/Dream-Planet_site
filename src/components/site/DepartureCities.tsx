import { Link } from "@tanstack/react-router";
import { ArrowRight, PlaneTakeoff } from "lucide-react";
import { fmt } from "@/lib/data";
import { Eyebrow, Reveal } from "@/components/site/Reveal";
import { R2Image } from "@/components/site/R2Image";
import { useDepartureCities, usePackages } from "@/lib/api/queries";
import type { ApiDepartureCity, ApiPackage } from "@/lib/api/content";
import { PackageQueryNotice } from "@/components/site/PackageQueryNotice";
import { DepartureCityQueryNotice } from "@/components/site/DepartureCityQueryNotice";
import { PlanTripLink } from "@/components/site/PlanTripLink";

// Fallback pastel tile tones, for a city added before its artwork exists. Measured with the WCAG
// formula against both ends of the gradient: the airport code reads at 5.9–8.7:1 on every hue.
const tone = (hue: number, l: number, c: number) => `oklch(${l} ${c} ${hue})`;

/**
 * Card thumbnail. The supplied artworks are pale landmark illustrations (200×150, 4:3) with the
 * building centred and empty sky in both top corners, so nothing is overlaid on the drawing —
 * only two small cream chips, which stay legible over any part of the artwork. If a city has no
 * `image` yet, a generated pastel flight tile stands in so the grid never breaks.
 */
function CityTile({ city }: { city: ApiDepartureCity }) {
  if (city.image) {
    return (
      <div className="relative aspect-[4/3] overflow-hidden">
        <R2Image
          src={city.image}
          alt=""
          width={200}
          height={150}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover transition-transform duration-[1.4s] ease-out group-hover:scale-[1.06]"
        />
        <span className="absolute left-2.5 top-2.5 rounded-full bg-background/90 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-foreground ring-1 ring-border/70 backdrop-blur-sm">
          {city.code}
        </span>
        <span className="absolute right-2.5 top-2.5 grid h-7 w-7 place-items-center rounded-full bg-background/90 text-foreground ring-1 ring-border/70 backdrop-blur-sm transition-transform duration-500 group-hover:-translate-y-0.5 group-hover:translate-x-0.5">
          <PlaneTakeoff aria-hidden className="h-3.5 w-3.5" />
        </span>
      </div>
    );
  }

  return (
    <div
      className="relative aspect-[4/3] overflow-hidden"
      style={{
        background: `linear-gradient(155deg, ${tone(city.hue, 0.975, 0.035)}, ${tone(city.hue, 0.915, 0.075)})`,
      }}
    >
      <svg
        viewBox="0 0 200 150"
        preserveAspectRatio="none"
        aria-hidden
        className="absolute inset-0 h-full w-full"
      >
        <path
          d="M4 128 C 52 124, 66 40, 122 40 S 184 70, 197 20"
          fill="none"
          stroke={tone(city.hue, 0.62, 0.09)}
          strokeWidth="1.3"
          className="flight-path"
        />
        <circle cx="4" cy="128" r="3" fill={tone(city.hue, 0.55, 0.12)} />
        <circle cx="197" cy="20" r="3.5" fill={tone(city.hue, 0.5, 0.14)} />
      </svg>
      <PlaneTakeoff
        aria-hidden
        className="absolute right-3 top-3 h-4 w-4"
        style={{ color: tone(city.hue, 0.45, 0.11) }}
      />
      <span
        aria-hidden
        className="absolute inset-0 grid place-items-center font-display text-3xl font-semibold italic tracking-tight sm:text-4xl"
        style={{ color: tone(city.hue, 0.44, 0.1) }}
      >
        {city.code}
      </span>
    </div>
  );
}

function CityCard({ city, packages }: { city: ApiDepartureCity; packages: ApiPackage[] }) {
  const list = packages.filter((p) => p.departures?.includes(city.slug));
  if (list.length === 0) return null;

  const nights = list.map((p) => p.nights);
  const minNights = Math.min(...nights);
  const maxNights = Math.max(...nights);
  const from = Math.min(...list.map((p) => p.price));

  return (
    <Link
      to="/packages"
      search={{ city: city.slug }}
      className="group flex h-full flex-col overflow-hidden rounded-[1.25rem] bg-card ring-1 ring-border transition duration-500 hover:-translate-y-1 hover:shadow-(--shadow-float) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      <CityTile city={city} />

      <div className="flex flex-1 flex-col p-4">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
          Tour packages from
        </p>
        <p className="mt-1 font-display text-2xl leading-tight">{city.name}</p>
        <p className="font-display text-xs italic text-muted-foreground">{city.landmark}</p>
        <p className="mb-4 mt-2 text-xs text-muted-foreground">
          {list.length} {list.length === 1 ? "journey" : "journeys"} ·{" "}
          {minNights === maxNights ? `${minNights} nights` : `${minNights}–${maxNights} nights`}
        </p>
        <div className="mt-auto flex items-end justify-between gap-2 border-t border-border pt-3">
          <span className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
            Starts from
          </span>
          <span className="font-display text-lg leading-none tabular-nums">{fmt(from)}</span>
        </div>
      </div>
    </Link>
  );
}

export function DepartureCities() {
  const citiesQuery = useDepartureCities();
  const packagesQuery = usePackages();
  const departureCities = citiesQuery.data ?? [];
  const packages = packagesQuery.data ?? [];
  // Only cities a journey actually departs from, busiest first — no empty cards.
  const cities =
    packagesQuery.isSuccess && citiesQuery.isSuccess
      ? departureCities
          .map((city) => ({
            city,
            count: packages.filter((p) => p.departures?.includes(city.slug)).length,
          }))
          .filter((c) => c.count > 0)
          .sort((a, b) => b.count - a.count || a.city.name.localeCompare(b.city.name))
      : [];

  return (
    <section aria-labelledby="departure-cities" className="mx-auto max-w-7xl px-5 pb-28 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <Reveal>
          <Eyebrow>Departures near you</Eyebrow>
          <h2
            id="departure-cities"
            className="mt-4 max-w-2xl text-5xl font-light leading-[1.05] md:text-6xl"
          >
            Start your journey <em className="text-primary">closer to home</em>.
          </h2>
          <p className="mt-4 max-w-xl text-muted-foreground">
            Every journey can begin at your nearest airport. Pick a city to see what leaves from
            there.
          </p>
        </Reveal>
        <Reveal delay={0.1}>
          <Link
            to="/packages"
            className="group inline-flex items-center gap-2 text-sm font-semibold"
          >
            All packages{" "}
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
          </Link>
        </Reveal>
      </div>

      <div className="mt-6">
        <PackageQueryNotice query={packagesQuery} />
        <DepartureCityQueryNotice query={citiesQuery} className="mt-3" />
      </div>
      {packagesQuery.isSuccess && citiesQuery.isSuccess && cities.length === 0 && (
        <p className="mt-8 text-sm text-muted-foreground" role="status">
          No published departure cities have packages available right now.
        </p>
      )}
      <div className="mt-14 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {cities.map(({ city }, i) => (
          <Reveal key={city.slug} delay={(i % 4) * 0.05} className="h-full">
            <CityCard city={city} packages={packages} />
          </Reveal>
        ))}

        <Reveal delay={0.05} className="h-full">
          <PlanTripLink className="group flex h-full flex-col rounded-[1.25rem] border border-dashed border-border p-4 transition duration-500 hover:-translate-y-1 hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
            <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
              Not on the list?
            </span>
            <span className="mt-1 font-display text-2xl leading-tight">
              We fly from 20+ airports.
            </span>
            <span className="mb-4 mt-2 text-xs text-muted-foreground">
              Tell us where you live and we&rsquo;ll build the journey from your doorstep.
            </span>
            <span className="mt-auto inline-flex items-center gap-2 border-t border-border pt-3 text-sm font-semibold underline decoration-primary decoration-2 underline-offset-4">
              Talk to a planner{" "}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </span>
          </PlanTripLink>
        </Reveal>
      </div>

      <p className="mt-8 text-xs text-muted-foreground">
        Prices are per person on twin sharing. Flights from your city are quoted on enquiry unless a
        package states otherwise.
      </p>
    </section>
  );
}
