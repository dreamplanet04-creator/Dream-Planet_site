import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Clock } from "lucide-react";
import { fmt, type Pkg } from "@/lib/data";
import { R2Image } from "@/components/site/R2Image";
import { useDestinations } from "@/lib/api/queries";

export function PackageCard({ p, tall = false }: { p: Pkg; tall?: boolean }) {
  const destinationsQuery = useDestinations();
  const destination = destinationsQuery.data?.find((item) => item.slug === p.destination);
  return (
    <Link to="/packages/$slug" params={{ slug: p.slug }} className="group block">
      <div className={`relative overflow-hidden rounded-[1.75rem] ${tall ? "aspect-[3/4]" : "aspect-[4/5]"}`}>
        <R2Image src={p.image} alt={p.title} loading="lazy" className="h-full w-full object-cover transition-transform duration-[1.4s] ease-out group-hover:scale-110" />
        <div className="absolute inset-0 bg-linear-to-t from-ink/90 via-ink/20 to-transparent" />
        <div className="absolute left-4 top-4 flex gap-2">
          <span className="rounded-full bg-background/90 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-foreground">{p.category}</span>
          {p.fromItinerary && <span className="rounded-full bg-primary px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-primary-foreground">Signature</span>}
        </div>
        <span className="absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-full bg-background/90 text-foreground transition-all duration-500 group-hover:rotate-45 group-hover:bg-primary group-hover:text-primary-foreground"><ArrowUpRight className="h-4 w-4" /></span>
        <div className="absolute inset-x-5 bottom-5 text-ink-foreground">
          <p className="text-xs uppercase tracking-[0.25em] text-gold">{destination?.name ?? (destinationsQuery.isError ? "Destination unavailable" : destinationsQuery.isPending ? "Loading destination…" : "")}</p>
          <h3 className="mt-1 font-display text-2xl leading-tight">{p.title}</h3>
          <p className="mt-2 line-clamp-2 max-h-0 overflow-hidden text-sm text-ink-foreground/80 opacity-0 transition-all duration-500 group-hover:max-h-12 group-hover:opacity-100">{p.summary}</p>
          <div className="mt-3 flex items-end justify-between border-t border-ink-foreground/20 pt-3">
            <span className="flex items-center gap-1.5 text-sm"><Clock className="h-3.5 w-3.5" /> {p.nights}N / {p.days}D</span>
            <span className="text-right"><span className="block text-[10px] uppercase tracking-wider text-ink-foreground/60">from</span><span className="font-display text-xl">{fmt(p.price)}</span></span>
          </div>
        </div>
      </div>
      <span className="mt-3 inline-block text-sm font-semibold text-foreground underline-offset-4 group-hover:text-primary group-hover:underline">View Details</span>
    </Link>
  );
}
