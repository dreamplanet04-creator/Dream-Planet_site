import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Compass,
  HeartHandshake,
  MapPin,
  Plane,
  Search,
  Sparkles,
} from "lucide-react";
import { useRef, useState } from "react";
import { experiences, fmt, offers } from "@/lib/data";
import { img } from "@/lib/images";
import { R2Image } from "@/components/site/R2Image";
import { Eyebrow, Reveal, SplitWords } from "@/components/site/Reveal";
import { PackageCard } from "@/components/site/PackageCard";
import { Reviews } from "@/components/site/Reviews";
import { EnquiryForm } from "@/components/site/EnquiryForm";
import { PlanTripLink } from "@/components/site/PlanTripLink";
import { BorderBeam } from "@/components/site/BorderBeam";
import { Globe } from "@/components/site/Globe";
import { DepartureCities } from "@/components/site/DepartureCities";
import { JourneyFeature } from "@/components/site/JourneyFeature";
import { fireConfettiFireworks } from "@/lib/confetti";
import { useDestinations, usePackages } from "@/lib/api/queries";
import { DestinationQueryNotice } from "@/components/site/DestinationQueryNotice";
import { PackageQueryNotice } from "@/components/site/PackageQueryNotice";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Thoughtful travel planning" },
      {
        name: "description",
        content: "Discover thoughtful journeys and holiday ideas, planned around you.",
      },
      { property: "og:title", content: "Thoughtful travel planning" },
      {
        property: "og:description",
        content: "Some journeys take you places. Others become part of you.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Home,
});

function Home() {
  const destinationsQuery = useDestinations();
  const destinations = destinationsQuery.data ?? [];

  return (
    <>
      <Hero destinations={destinations} />
      <Discover destinations={destinations} query={destinationsQuery} />
      <DepartureCities />
      <Featured />
      <Signature />
      <Experiences />
      <Why />
      <Offers />
      <Reviews />
      <Planner />
      <JourneyFeature
        eyebrow="Your next chapter"
        title="A journey shaped around you."
        description="Tell us what inspires you, and we'll help turn the idea into a trip worth remembering."
        linkText="Plan your journey"
      />
      <FinalCta />
    </>
  );
}

function Hero({ destinations }: { destinations: { slug: string; name: string }[] }) {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], ["0%", reduce ? "0%" : "25%"]);
  const scale = useTransform(scrollYProgress, [0, 1], [1.05, reduce ? 1.05 : 1.2]);
  const navigate = useNavigate();
  const [q, setQ] = useState("");

  return (
    <section
      ref={ref}
      className="relative flex min-h-[100svh] items-end overflow-hidden bg-ink pb-16 pt-32 text-ink-foreground"
    >
      <R2Image
        src={img.hero}
        alt="Traveller above the ocean at sunset"
        fetchPriority="high"
        style={{ y, scale }}
        className="absolute inset-0 h-full w-full object-cover"
      />
      <div className="absolute inset-0 bg-linear-to-t from-ink via-ink/30 to-ink/50" />
      <svg
        className="pointer-events-none absolute inset-0 h-full w-full opacity-60"
        viewBox="0 0 1440 900"
        preserveAspectRatio="none"
        aria-hidden
      >
        <path
          d="M-50 700 C 300 400, 700 750, 1000 300 S 1400 150, 1500 120"
          fill="none"
          stroke="var(--gold)"
          strokeWidth="1.5"
          className="flight-path"
        />
      </svg>

      <div className="relative mx-auto grid w-full max-w-7xl gap-10 px-5 lg:grid-cols-[1.5fr_1fr] lg:px-8">
        <div>
          <Eyebrow className="text-gold">Dream Planet · Travel for your soul</Eyebrow>
          <h1 className="mt-6 text-[clamp(2.8rem,7vw,6.5rem)] font-light leading-[0.95]">
            <SplitWords text="Some journeys take you places." />
            <em className="block font-normal text-primary">
              <SplitWords text="Others become part of you." delay={0.4} />
            </em>
          </h1>
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 1.1 }}
            className="mt-6 max-w-lg text-lg text-ink-foreground/80"
          >
            Hand-planned holidays across India and the world — from a houseboat night in Kerala to
            the dunes of Dubai.
          </motion.p>
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 1.3 }}
            className="mt-8 flex flex-wrap gap-3"
          >
            <Link
              to="/destinations"
              className="group inline-flex items-center gap-2 rounded-full bg-primary px-7 py-4 text-sm font-semibold text-primary-foreground shadow-xl shadow-primary/30"
            >
              Explore Destinations{" "}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </Link>
            <PlanTripLink
              onClick={fireConfettiFireworks}
              className="inline-flex items-center gap-2 rounded-full border border-ink-foreground/40 px-7 py-4 text-sm font-semibold backdrop-blur-sm hover:bg-ink-foreground hover:text-ink"
            >
              Plan Your Journey
            </PlanTripLink>
          </motion.div>
          <motion.form
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 1.5 }}
            onSubmit={(e) => {
              e.preventDefault();
              navigate({ to: "/packages", search: { q } });
            }}
            className="relative mt-10 flex max-w-xl items-center gap-2 rounded-full border border-ink-foreground/20 bg-ink-foreground/10 p-2 pl-5 backdrop-blur-xl"
          >
            <MapPin className="h-4 w-4 shrink-0 text-gold" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              list="dest-list"
              placeholder="Where do you dream of going?"
              aria-label="Search destination"
              className="min-w-0 flex-1 bg-transparent text-sm text-ink-foreground outline-hidden placeholder:text-ink-foreground/60"
            />
            <datalist id="dest-list">
              {destinations.map((d) => (
                <option key={d.slug} value={d.name} />
              ))}
            </datalist>
            <button className="flex items-center gap-2 rounded-full bg-ink-foreground px-5 py-3 text-sm font-semibold text-ink">
              <Search className="h-4 w-4" /> Search
            </button>
            <BorderBeam shape="pill" />
          </motion.form>
        </div>

        <div className="relative hidden h-[460px] lg:block" aria-hidden>
          {[
            { k: "maldives" as const, c: "right-0 top-0 w-56 rotate-6", d: 0.6, l: "Maldives" },
            { k: "kashmir" as const, c: "left-4 top-24 w-52 -rotate-6", d: 0.8, l: "Kashmir" },
            { k: "dubai" as const, c: "right-12 bottom-0 w-48 rotate-2", d: 1, l: "Dubai" },
          ].map((p) => (
            <motion.div
              key={p.k}
              initial={{ opacity: 0, y: 60 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: p.d, duration: 1 }}
              className={`absolute ${p.c}`}
            >
              <div className="animate-floaty rounded-2xl bg-ink-foreground p-2 pb-8 shadow-2xl">
                <R2Image
                  src={img[p.k]}
                  alt=""
                  className="aspect-[4/5] w-full rounded-xl object-cover"
                />
                <span className="absolute bottom-2 left-3 font-display text-sm italic text-ink">
                  {p.l}
                </span>
              </div>
            </motion.div>
          ))}
          <div className="absolute bottom-24 left-0 flex items-center gap-3 rounded-2xl bg-ink/70 px-4 py-3 backdrop-blur-md">
            <Plane className="h-5 w-5 text-primary" />
            <span className="text-xs">
              BOM → DXB · Group departure
              <br />
              <span className="text-gold">15 Feb 2027</span>
            </span>
          </div>
        </div>
      </div>
      <div className="absolute bottom-6 left-1/2 hidden -translate-x-1/2 flex-col items-center gap-2 text-[10px] uppercase tracking-[0.3em] text-ink-foreground/60 md:flex">
        Scroll
        <span className="h-10 w-px overflow-hidden bg-ink-foreground/20">
          <motion.span
            className="block h-4 w-px bg-primary"
            animate={{ y: [-16, 40] }}
            transition={{ repeat: Infinity, duration: 1.6 }}
          />
        </span>
      </div>
    </section>
  );
}

function Discover({
  destinations,
  query,
}: {
  destinations: { slug: string; name: string; image: string; mood: string }[];
  query: ReturnType<typeof useDestinations>;
}) {
  const layout = [
    "md:col-span-2 md:row-span-2",
    "",
    "",
    "md:row-span-2",
    "",
    "md:col-span-2",
    "",
    "",
    "",
  ];
  return (
    <section className="mx-auto max-w-7xl px-5 py-28 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <Reveal>
          <Eyebrow>Issue 01 · The Atlas</Eyebrow>
          <h2 className="mt-4 max-w-2xl text-5xl font-light leading-[1.05] md:text-6xl">
            Nine places that <em className="text-primary">change</em> people.
          </h2>
        </Reveal>
        <Reveal delay={0.1}>
          <Link
            to="/destinations"
            className="group inline-flex items-center gap-2 text-sm font-semibold"
          >
            All destinations{" "}
            <ArrowUpRight className="h-4 w-4 transition-transform group-hover:rotate-45" />
          </Link>
        </Reveal>
      </div>
      <DestinationQueryNotice query={query} className="mt-6" />
      <div className="mt-14 grid auto-rows-[220px] grid-cols-2 gap-4 md:grid-cols-4">
        {destinations.map((d, i) => (
          <Reveal
            key={d.slug}
            delay={(i % 4) * 0.06}
            className={`${layout[i] ?? ""} ${i === 0 ? "col-span-2 row-span-2" : ""}`}
          >
            <Link
              to="/destinations"
              search={{ focus: d.slug }}
              className="group relative block h-full overflow-hidden rounded-[1.5rem]"
            >
              <R2Image
                src={d.image}
                alt={d.name}
                loading="lazy"
                className="h-full w-full object-cover transition-transform duration-[1.4s] group-hover:scale-110"
              />
              <div className="absolute inset-0 bg-linear-to-t from-ink/80 via-transparent to-transparent" />
              <span className="absolute left-4 top-4 font-display text-sm italic text-ink-foreground/80">
                No. {String(i + 1).padStart(2, "0")}
              </span>
              <div className="absolute bottom-4 left-4 right-4 text-ink-foreground">
                <p className="text-[10px] uppercase tracking-[0.3em] text-gold">{d.mood}</p>
                <p className={`font-display ${i === 0 ? "text-5xl" : "text-2xl"}`}>{d.name}</p>
              </div>
            </Link>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

function Featured() {
  const packagesQuery = usePackages();
  const packages = packagesQuery.data ?? [];
  const rail = useRef<HTMLDivElement>(null);
  const scroll = (d: number) => rail.current?.scrollBy({ left: d * 380, behavior: "smooth" });
  return (
    <section className="overflow-hidden bg-ink py-28 text-ink-foreground">
      <div className="mx-auto flex max-w-7xl flex-wrap items-end justify-between gap-6 px-5 lg:px-8">
        <Reveal>
          <Eyebrow className="text-gold">Featured journeys</Eyebrow>
          <h2 className="mt-4 text-5xl font-light md:text-6xl">
            Curated, <em className="text-primary">not</em> catalogued.
          </h2>
        </Reveal>
        <div className="flex gap-2">
          <button
            onClick={() => scroll(-1)}
            aria-label="Scroll left"
            className="grid h-12 w-12 place-items-center rounded-full border border-ink-foreground/30 hover:bg-primary"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <button
            onClick={() => scroll(1)}
            aria-label="Scroll right"
            className="grid h-12 w-12 place-items-center rounded-full border border-ink-foreground/30 hover:bg-primary"
          >
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
      <div className="mx-auto mt-6 max-w-7xl px-5 lg:px-8">
        <PackageQueryNotice query={packagesQuery} />
      </div>
      <div
        ref={rail}
        className="no-scrollbar mt-14 flex snap-x snap-mandatory gap-6 overflow-x-auto px-5 pb-4 lg:px-[max(2rem,calc((100vw-80rem)/2+2rem))]"
      >
        {packagesQuery.isSuccess &&
          [...packages]
            .sort((a, b) => b.popularity - a.popularity)
            .map((p, i) => (
              <div
                key={p.slug}
                className={`w-[300px] shrink-0 snap-start md:w-[340px] ${i % 2 ? "md:mt-16" : ""} [&_span.mt-3]:text-ink-foreground`}
              >
                <PackageCard p={p} />
              </div>
            ))}
      </div>
    </section>
  );
}

function Signature() {
  const packagesQuery = usePackages();
  const sig = (packagesQuery.data ?? []).filter((p) => p.fromItinerary);
  const [a, setA] = useState(0);
  const cur = sig[a] ?? sig[0];
  return (
    <section className="mx-auto max-w-7xl px-5 py-28 lg:px-8">
      <Reveal>
        <Eyebrow>Signature itineraries</Eyebrow>
        <h2 className="mt-4 max-w-3xl text-5xl font-light leading-tight md:text-6xl">
          Real journeys our travellers are taking this season.
        </h2>
      </Reveal>
      <PackageQueryNotice query={packagesQuery} className="mt-6" />
      {packagesQuery.isSuccess && sig.length === 0 && (
        <p className="mt-6 text-sm text-muted-foreground" role="status">
          No published signature itineraries are available right now.
        </p>
      )}
      {packagesQuery.isSuccess && cur && (
        <div className="mt-14 grid gap-10 lg:grid-cols-[1fr_1.1fr]">
          <div className="relative aspect-[4/5] overflow-hidden rounded-[2rem] lg:aspect-auto">
            {sig.map((p, i) => (
              <R2Image
                key={p.slug}
                src={p.image}
                alt={p.title}
                loading="lazy"
                className="absolute inset-0 h-full w-full object-cover"
                initial={false}
                animate={{ opacity: i === a ? 1 : 0, scale: i === a ? 1 : 1.08 }}
                transition={{ duration: 0.9 }}
              />
            ))}
            <div className="absolute inset-0 bg-linear-to-t from-ink/80 to-transparent" />
            <div className="absolute bottom-6 left-6 right-6 text-ink-foreground">
              <p className="font-display text-sm italic text-gold">
                {cur.nights} Nights · {cur.days} Days
              </p>
              <p className="mt-1 font-display text-4xl">{cur.title}</p>
            </div>
          </div>
          <div className="divide-y divide-border border-y border-border">
            {sig.map((p, i) => (
              <button
                key={p.slug}
                onMouseEnter={() => setA(i)}
                onFocus={() => setA(i)}
                onClick={() => setA(i)}
                className="group block w-full py-7 text-left"
              >
                <div className="flex items-baseline justify-between gap-4">
                  <span
                    className={`font-display text-3xl transition-colors md:text-4xl ${i === a ? "text-primary" : ""}`}
                  >
                    {p.title}
                  </span>
                  <span className="shrink-0 font-display text-lg">{fmt(p.price)}</span>
                </div>
                <motion.div
                  initial={false}
                  animate={{ height: i === a ? "auto" : 0, opacity: i === a ? 1 : 0 }}
                  className="overflow-hidden"
                >
                  <p className="mt-3 max-w-lg text-muted-foreground">{p.summary}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {p.highlights.map((h) => (
                      <span key={h} className="rounded-full bg-secondary px-3 py-1 text-xs">
                        {h}
                      </span>
                    ))}
                  </div>
                  <Link
                    to="/packages/$slug"
                    params={{ slug: p.slug }}
                    className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-primary"
                  >
                    View itinerary <ArrowRight className="h-4 w-4" />
                  </Link>
                </motion.div>
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

function Experiences() {
  const [a, setA] = useState(0);
  return (
    <section className="relative overflow-hidden bg-secondary py-28">
      <div className="mx-auto grid max-w-7xl items-center gap-14 px-5 lg:grid-cols-2 lg:px-8">
        <div>
          <Reveal>
            <Eyebrow>Travel by feeling</Eyebrow>
            <h2 className="mt-4 text-5xl font-light md:text-6xl">
              How do you want to <em className="text-primary">feel</em>?
            </h2>
          </Reveal>
          <ul className="mt-10">
            {experiences.map((e, i) => (
              <li key={e.key}>
                <Link
                  to="/packages"
                  search={{ category: e.key }}
                  onMouseEnter={() => setA(i)}
                  onFocus={() => setA(i)}
                  className="group flex items-center justify-between border-b border-border py-4"
                >
                  <span className="flex items-baseline gap-4">
                    <span className="text-xs text-muted-foreground">0{i + 1}</span>
                    <span
                      className={`font-display text-3xl transition-all duration-500 md:text-4xl ${a === i ? "translate-x-2 text-primary italic" : ""}`}
                    >
                      {e.title}
                    </span>
                  </span>
                  <ArrowUpRight
                    className={`h-5 w-5 transition-all ${a === i ? "rotate-45 text-primary" : "text-muted-foreground"}`}
                  />
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div className="relative h-[560px]">
          {experiences.map((e, i) => (
            <motion.div
              key={e.key}
              initial={false}
              animate={{
                opacity: a === i ? 1 : 0,
                clipPath:
                  a === i
                    ? "inset(0% 0% 0% 0% round 200px 200px 24px 24px)"
                    : "inset(10% 10% 10% 10% round 200px 200px 24px 24px)",
              }}
              transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
              className="absolute inset-0"
            >
              <R2Image
                src={img[e.image]}
                alt={e.title}
                loading="lazy"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-ink/80 to-transparent p-8 text-ink-foreground">
                <p className="font-display text-2xl italic">{e.line}</p>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Why() {
  const pillars = [
    {
      i: Compass,
      t: "Planned around you",
      d: "Every itinerary starts with a conversation — your pace, your people, your budget.",
    },
    {
      i: Sparkles,
      t: "Details handled",
      d: "Flights, hotels, visas, forex and transfers arranged by one team, under one roof.",
    },
    {
      i: HeartHandshake,
      t: "With you throughout",
      d: "Real people on the phone and WhatsApp, before you leave and while you're away.",
    },
  ];
  return (
    <section className="relative overflow-hidden bg-ink py-32 text-ink-foreground">
      <svg className="absolute inset-0 h-full w-full opacity-20" viewBox="0 0 1200 600" aria-hidden>
        {Array.from({ length: 18 }).map((_, r) => (
          <line
            key={r}
            x1="0"
            x2="1200"
            y1={r * 35}
            y2={r * 35}
            stroke="var(--ink-foreground)"
            strokeWidth="0.3"
            strokeDasharray="2 6"
          />
        ))}
        <path
          d="M100 450 Q 400 100 700 300 T 1150 150"
          fill="none"
          stroke="var(--primary)"
          strokeWidth="1.2"
          className="flight-path"
        />
        <circle cx="100" cy="450" r="5" fill="var(--primary)" />
        <circle cx="1150" cy="150" r="5" fill="var(--gold)" />
      </svg>
      <div className="relative mx-auto max-w-7xl px-5 lg:px-8">
        <div className="grid items-center gap-8 lg:grid-cols-[1fr_420px]">
          <div>
            <Reveal>
              <Eyebrow className="text-gold">Why Dream Planet</Eyebrow>
            </Reveal>
            <Reveal delay={0.1}>
              <h2 className="mt-6 text-[clamp(3rem,9vw,8rem)] font-light leading-[0.9]">
                Travel for
                <br />
                <em className="text-primary">your soul.</em>
              </h2>
            </Reveal>
            <Reveal delay={0.2}>
              <p className="mt-8 max-w-xl text-lg text-ink-foreground/75">
                Not just where you go — how it feels when you get there. We plan the journey so you
                can be fully present in it.
              </p>
            </Reveal>
          </div>
          <Reveal delay={0.15} className="mx-auto w-full max-w-[360px] lg:max-w-[420px]">
            <div className="relative aspect-square overflow-hidden rounded-full border border-ink-foreground/10">
              <span className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center font-display text-6xl font-semibold tracking-[0.18em] text-ink-foreground/10 sm:text-7xl">
                THE WORLD
              </span>
              <Globe className="z-10" />
              <p className="pointer-events-none absolute bottom-7 left-0 right-0 z-30 text-center text-[10px] font-semibold uppercase tracking-[0.3em] text-gold"></p>
            </div>
          </Reveal>
        </div>
        <div className="mt-20 grid gap-10 md:grid-cols-3">
          {pillars.map((p, i) => (
            <Reveal key={p.t} delay={i * 0.12} className="border-t border-ink-foreground/20 pt-6">
              <p.i className="h-7 w-7 text-primary" />
              <p className="mt-5 font-display text-2xl">{p.t}</p>
              <p className="mt-3 text-sm text-ink-foreground/70">{p.d}</p>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

function Offers() {
  const packagesQuery = usePackages();
  const packages = packagesQuery.data ?? [];
  const availableOffers = offers.filter((offer) =>
    packages.some((item) => item.slug === offer.slug),
  );
  return (
    <section className="mx-auto max-w-7xl px-5 py-28 lg:px-8">
      <Reveal>
        <Eyebrow>Boarding now</Eyebrow>
        <h2 className="mt-4 text-5xl font-light md:text-6xl">
          Seasonal <em className="text-primary">departures</em>
        </h2>
      </Reveal>
      <PackageQueryNotice query={packagesQuery} className="mt-6" />
      <div className="mt-14 space-y-6">
        {packagesQuery.isSuccess && availableOffers.length === 0 && (
          <p className="text-sm text-muted-foreground" role="status">
            No seasonal departures are available right now.
          </p>
        )}
        {packagesQuery.isSuccess &&
          availableOffers.map((o, i) => {
            const p = packages.find((item) => item.slug === o.slug);
            if (!p) return null;
            return (
              <Reveal key={o.slug} delay={i * 0.08}>
                <Link
                  to="/packages/$slug"
                  params={{ slug: o.slug }}
                  className="group grid overflow-hidden rounded-[1.75rem] bg-card shadow-sm ring-1 ring-border transition-shadow hover:shadow-(--shadow-float) md:grid-cols-[220px_1fr_220px]"
                >
                  <R2Image
                    src={p.image}
                    alt=""
                    loading="lazy"
                    className="h-48 w-full object-cover md:h-full"
                  />
                  <div className="relative p-7">
                    <span className="rounded-full bg-accent px-3 py-1 text-[11px] font-semibold uppercase tracking-wider">
                      {o.tag}
                    </span>
                    <p className="mt-4 font-display text-3xl">{p.title}</p>
                    <p className="mt-2 text-muted-foreground">{o.text}</p>
                    <span className="absolute -right-3 top-0 hidden h-full border-r-2 border-dashed border-border md:block" />
                  </div>
                  <div className="flex flex-col justify-center gap-1 bg-primary p-7 text-primary-foreground">
                    <span className="text-[10px] uppercase tracking-[0.3em] opacity-80">
                      Starting from
                    </span>
                    <span className="font-display text-3xl">{fmt(p.price)}</span>
                    <span className="text-xs opacity-80">
                      {p.nights}N / {p.days}D
                    </span>
                    <span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold">
                      Enquire{" "}
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                    </span>
                  </div>
                </Link>
              </Reveal>
            );
          })}
      </div>
    </section>
  );
}

function Planner() {
  return (
    <section className="mx-auto grid max-w-7xl gap-14 px-5 py-28 lg:grid-cols-[1fr_1.2fr] lg:px-8">
      <Reveal>
        <Eyebrow>Custom trip planner</Eyebrow>
        <h2 className="mt-4 text-5xl font-light leading-tight md:text-6xl">
          Tell us the dream. We'll draw the <em className="text-primary">map</em>.
        </h2>
        <p className="mt-5 max-w-md text-muted-foreground">
          Share a few details and our planners will shape an itinerary around you — hotels, flights,
          sightseeing and forex included.
        </p>
        <div className="relative mt-10 hidden h-64 lg:block">
          <R2Image
            src={img.bali}
            alt=""
            loading="lazy"
            className="absolute left-0 top-0 h-56 w-44 rotate-[-4deg] rounded-[100px_100px_20px_20px] object-cover shadow-xl"
          />
          <R2Image
            src={img.switzerland}
            alt=""
            loading="lazy"
            className="absolute left-40 top-8 h-56 w-44 rotate-[5deg] rounded-[20px_20px_100px_100px] object-cover shadow-xl"
          />
        </div>
      </Reveal>
      <Reveal
        delay={0.1}
        className="relative rounded-[2rem] bg-card p-8 shadow-(--shadow-float) ring-1 ring-border"
      >
        <EnquiryForm
          kind="custom"
          fields={[
            "name",
            "phone",
            "email",
            "destination",
            "dates",
            "travellers",
            "budget",
            "message",
          ]}
          submitLabel="Plan my journey"
        />
        <BorderBeam />
      </Reveal>
    </section>
  );
}

function FinalCta() {
  return (
    <section className="relative overflow-hidden">
      <R2Image src={img.andaman} alt="" loading="lazy" className="h-[80vh] w-full object-cover" />
      <div className="absolute inset-0 bg-ink/55" />
      <div className="absolute inset-0 flex flex-col items-center justify-center px-5 text-center text-ink-foreground">
        <Reveal>
          <p className="font-display text-lg italic text-gold">The world is waiting</p>
        </Reveal>
        <Reveal delay={0.1}>
          <h2 className="mt-4 max-w-4xl text-[clamp(2.8rem,7vw,6rem)] font-light leading-[0.95]">
            Where will your soul travel next?
          </h2>
        </Reveal>
        <Reveal delay={0.2}>
          <PlanTripLink
            onClick={fireConfettiFireworks}
            className="mt-10 inline-flex items-center gap-2 rounded-full bg-primary px-8 py-4 text-sm font-semibold text-primary-foreground shadow-xl shadow-primary/30 transition-transform hover:scale-105"
          >
            Plan Your Next Journey <ArrowRight className="h-4 w-4" />
          </PlanTripLink>
        </Reveal>
      </div>
    </section>
  );
}
