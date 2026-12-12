import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { Check, Clock, Info, MapPin, X } from "lucide-react";
import { useState } from "react";
import { fmt, getDest, getPkg, packages } from "@/lib/data";
import { img } from "@/lib/images";
import { R2Image } from "@/components/site/R2Image";
import { EnquiryForm } from "@/components/site/EnquiryForm";
import { PackageCard } from "@/components/site/PackageCard";
import { Reveal } from "@/components/site/Reveal";
import { BorderBeam } from "@/components/site/BorderBeam";

export const Route = createFileRoute("/packages/$slug")({
  loader: ({ params }) => { const p = getPkg(params.slug); if (!p) throw notFound(); return { slug: p.slug }; },
  head: ({ loaderData }) => {
    const p = loaderData ? getPkg(loaderData.slug) : undefined;
    if (!p) return { meta: [{ title: "Package not found — Dream Planet" }, { name: "robots", content: "noindex" }] };
    return { meta: [
      { title: `${p.title} · ${p.nights}N/${p.days}D — Dream Planet` },
      { name: "description", content: p.summary },
      { property: "og:title", content: `${p.title} — Dream Planet` },
      { property: "og:description", content: p.summary },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ] };
  },
  notFoundComponent: () => (
    <div className="py-48 text-center"><p className="font-display text-4xl">This journey isn't on our map.</p><Link to="/packages" className="mt-6 inline-block text-primary underline">See all packages</Link></div>
  ),
  errorComponent: () => <div className="py-48 text-center"><p className="font-display text-3xl">This page didn't load.</p><Link to="/packages" className="mt-6 inline-block text-primary underline">Back to packages</Link></div>,
  component: Detail,
});

function Detail() {
  const { slug } = Route.useLoaderData();
  const p = getPkg(slug)!;
  const [g, setG] = useState(0);
  const [openDay, setOpenDay] = useState(0);
  const related = packages.filter((x) => x.slug !== p.slug && (x.category === p.category || x.destination === p.destination)).concat(packages.filter((x) => x.slug !== p.slug)).filter((x, i, a) => a.indexOf(x) === i).slice(0, 3);
  const cur = p.gallery[g] ?? p.image;

  return (
    <>
      <section className="relative h-[92svh] overflow-hidden bg-ink text-ink-foreground">
        <R2Image key={cur} src={img[cur]} alt={p.title} fetchPriority="high" initial={{ opacity: 0, scale: 1.08 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 1.2 }} className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-linear-to-t from-ink via-ink/30 to-ink/40" />
        <div className="relative mx-auto flex h-full max-w-7xl flex-col justify-end px-5 pb-14 lg:px-8">
          <p className="flex items-center gap-2 text-sm text-gold"><MapPin className="h-4 w-4" /> {getDest(p.destination)?.name} · {p.category}</p>
          <h1 className="mt-3 max-w-4xl text-[clamp(2.6rem,6vw,5.5rem)] font-light leading-[0.95]">{p.title}</h1>
          <div className="mt-6 flex flex-wrap items-end justify-between gap-6">
            <div className="flex flex-wrap gap-6 text-sm">
              <span className="flex items-center gap-2"><Clock className="h-4 w-4 text-primary" /> {p.nights} Nights / {p.days} Days</span>
              <span>From <span className="font-display text-2xl">{fmt(p.price)}</span></span>
            </div>
            <div className="flex gap-2">
              {p.gallery.map((k, i) => (
                <button key={k + i} onClick={() => setG(i)} aria-label={`Show photo ${i + 1}`} className={`h-16 w-20 overflow-hidden rounded-xl ring-2 transition ${g === i ? "ring-primary" : "ring-transparent opacity-60 hover:opacity-100"}`}>
                  <R2Image src={img[k]} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto grid max-w-7xl gap-14 px-5 py-20 lg:grid-cols-[1fr_380px] lg:px-8">
        <div className="min-w-0">
          <Reveal><p className="font-display text-3xl font-light leading-snug md:text-4xl">{p.summary}</p></Reveal>
          <div className="mt-10 grid gap-3 sm:grid-cols-2">
            {p.highlights.map((h, i) => <div key={h} className="flex items-center gap-4 rounded-2xl bg-secondary p-5"><span className="font-display text-2xl italic text-primary">0{i + 1}</span><span className="text-sm font-medium">{h}</span></div>)}
          </div>

          <h2 className="mt-20 text-4xl font-light">Day by day</h2>
          <ol className="relative mt-8 border-l border-dashed border-primary/40 pl-8">
            {p.itinerary.map((d, i) => (
              <li key={i} className="relative pb-6">
                <span className={`absolute -left-[45px] grid h-8 w-8 place-items-center rounded-full text-xs font-bold ${openDay === i ? "bg-primary text-primary-foreground" : "bg-secondary"}`}>{i + 1}</span>
                <button onClick={() => setOpenDay(openDay === i ? -1 : i)} aria-expanded={openDay === i} className="w-full text-left">
                  <p className="text-xs uppercase tracking-[0.25em] text-muted-foreground">Day {String(i + 1).padStart(2, "0")}</p>
                  <p className="font-display text-2xl">{d.title}</p>
                </button>
                <motion.div initial={false} animate={{ height: openDay === i ? "auto" : 0, opacity: openDay === i ? 1 : 0 }} className="overflow-hidden">
                  <p className="mt-3 max-w-2xl text-muted-foreground">{d.text}</p>
                </motion.div>
              </li>
            ))}
          </ol>

          <div className="mt-16 grid gap-8 md:grid-cols-2">
            <div className="rounded-[1.75rem] bg-card p-7 ring-1 ring-border"><h3 className="text-2xl">Inclusions</h3>
              <ul className="mt-4 space-y-2.5 text-sm">{p.inclusions.map((x) => <li key={x} className="flex gap-3"><Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />{x}</li>)}</ul></div>
            <div className="rounded-[1.75rem] bg-card p-7 ring-1 ring-border"><h3 className="text-2xl">Exclusions</h3>
              <ul className="mt-4 space-y-2.5 text-sm">{p.exclusions.map((x) => <li key={x} className="flex gap-3"><X className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />{x}</li>)}</ul></div>
          </div>
          <div className="mt-8 rounded-[1.75rem] bg-accent/50 p-7"><h3 className="flex items-center gap-2 text-2xl"><Info className="h-5 w-5" /> Good to know</h3>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-sm">{p.info.map((x) => <li key={x}>{x}</li>)}</ul></div>
        </div>

        <aside id="enquire" className="lg:sticky lg:top-24 lg:self-start">
          <div className="relative rounded-[2rem] bg-ink p-7 text-ink-foreground shadow-(--shadow-float)">
            <BorderBeam />
            <p className="text-xs uppercase tracking-[0.25em] text-gold">Starting from</p>
            <p className="font-display text-4xl">{fmt(p.price)}</p>
            <p className="mt-1 text-xs text-ink-foreground/60">{p.priceNote}</p>
            <div className="mt-6 [&_form]:grid-cols-1"><EnquiryForm kind="package" dark fields={["name", "phone", "email", "dates", "travellers", "message"]} defaults={{ message: `Interested in ${p.title}` }} submitLabel="Enquire about this journey" /></div>
          </div>
        </aside>
      </div>

      <section className="mx-auto max-w-7xl px-5 pb-28 lg:px-8">
        <h2 className="text-4xl font-light">You may also love</h2>
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{related.map((r) => <PackageCard key={r.slug} p={r} />)}</div>
      </section>

      <a href="#enquire" className="fixed inset-x-4 bottom-4 z-30 rounded-full bg-primary py-4 text-center text-sm font-semibold text-primary-foreground shadow-xl lg:hidden">Enquire · from {fmt(p.price)}</a>
    </>
  );
}
