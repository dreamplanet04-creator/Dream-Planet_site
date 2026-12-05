import { createFileRoute, Link } from "@tanstack/react-router";
import { zodValidator, fallback } from "@tanstack/zod-adapter";
import { z } from "zod";
import { Search } from "lucide-react";
import { packages, experiences, departureCities } from "@/lib/data";
import { filterPackages } from "@/lib/filters";
import { img } from "@/lib/images";
import { PageHero } from "@/components/site/PageHero";
import { PackageCard } from "@/components/site/PackageCard";

const schema = z.object({
  q: fallback(z.string(), "").default(""), budget: fallback(z.string(), "all").default("all"),
  duration: fallback(z.string(), "all").default("all"), category: fallback(z.string(), "all").default("all"),
  sort: fallback(z.string(), "popular").default("popular"), city: fallback(z.string(), "all").default("all"),
});

export const Route = createFileRoute("/packages/")({
  validateSearch: zodValidator(schema),
  head: () => ({ meta: [
    { title: "Holiday Packages — Dream Planet" },
    { name: "description", content: "Search holiday packages by destination, budget, duration and travel style." },
    { property: "og:title", content: "Holiday Packages — Dream Planet" },
    { property: "og:description", content: "Group tours, honeymoons, family holidays and luxury getaways." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: Packages,
});

function Packages() {
  const s = Route.useSearch();
  const navigate = Route.useNavigate();
  const set = (k: keyof z.infer<typeof schema>, v: string) => navigate({ to: ".", search: (p) => ({ ...p, [k]: v }) as z.infer<typeof schema>, replace: true });
  const list = filterPackages(packages, s);
  const sel = "rounded-full border border-input bg-card px-4 py-2.5 text-sm";
  return (
    <>
      <PageHero eyebrow="Holiday packages" title="Choose a journey, then make it yours." text="Every package can be tailored — dates, hotels, meals and pace." image={img.maldives} />
      <section className="mx-auto max-w-7xl px-5 py-12 lg:px-8">
        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-2">
          {["all", ...experiences.map((e) => e.key), "Spiritual"].map((c) => (
            <button key={c} onClick={() => set("category", c)} className={`shrink-0 rounded-full px-4 py-2 text-sm ${s["category"] === c ? "bg-primary text-primary-foreground" : "bg-secondary"}`}>{c === "all" ? "All styles" : c}</button>
          ))}
        </div>
        <div className="sticky top-20 z-30 mt-4 flex flex-wrap gap-3 rounded-3xl bg-background/90 py-3 backdrop-blur">
          <label className="flex min-w-56 flex-1 items-center gap-2 rounded-full border border-input bg-card px-4 py-2.5"><Search className="h-4 w-4 text-muted-foreground" />
            <input value={s["q"]} onChange={(e) => set("q", e.target.value)} placeholder="Search by destination" aria-label="Search by destination" className="min-w-0 flex-1 bg-transparent text-sm outline-hidden" /></label>
          <select aria-label="Departure city" value={s["city"]} onChange={(e) => set("city", e.target.value)} className={sel}><option value="all">From any city</option>{departureCities.filter((c) => packages.some((p) => p.departures?.includes(c.slug))).map((c) => <option key={c.slug} value={c.slug}>From {c.name}</option>)}</select>
          <select aria-label="Budget" value={s["budget"]} onChange={(e) => set("budget", e.target.value)} className={sel}><option value="all">Any budget</option><option value="under-40k">Under ₹40,000</option><option value="40k-1l">₹40,000 – ₹1,00,000</option><option value="above-1l">Above ₹1,00,000</option></select>
          <select aria-label="Duration" value={s["duration"]} onChange={(e) => set("duration", e.target.value)} className={sel}><option value="all">Any duration</option><option value="short">Up to 4 nights</option><option value="long">5+ nights</option></select>
          <select aria-label="Sort" value={s["sort"]} onChange={(e) => set("sort", e.target.value)} className={sel}><option value="popular">Most popular</option><option value="price-asc">Price: low to high</option><option value="price-desc">Price: high to low</option></select>
        </div>
        <p className="mt-6 text-sm text-muted-foreground">{list.length} {list.length === 1 ? "journey" : "journeys"}</p>
        {list.length === 0 ? (
          <div className="py-24 text-center">
            <p className="font-display text-4xl font-light">No journeys match — yet.</p>
            <p className="mt-3 text-muted-foreground">Clear the filters, or let us design one just for you.</p>
            <div className="mt-6 flex justify-center gap-3">
              <button onClick={() => navigate({ to: ".", search: {} })} className="rounded-full border border-foreground px-5 py-2.5 text-sm">Clear filters</button>
              <Link to="/plan" className="rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground">Plan a custom trip</Link>
            </div>
          </div>
        ) : (
          <div className="mt-6 grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((p, i) => <div key={p.slug} className={i % 3 === 1 ? "lg:mt-12" : ""}><PackageCard p={p} /></div>)}
          </div>
        )}
      </section>
    </>
  );
}
