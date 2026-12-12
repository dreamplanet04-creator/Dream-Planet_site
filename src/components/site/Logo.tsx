import { Link } from "@tanstack/react-router";
import { img } from "@/lib/images";
import { R2Image } from "@/components/site/R2Image";

export function Logo({ light = false }: { light?: boolean }) {
  return (
    <Link to="/" className="flex shrink-0 items-center gap-3" aria-label="Dream Planet home">
      <span className={`grid h-11 w-11 place-items-center overflow-hidden rounded-full ${light ? "bg-ink-foreground" : "bg-card"} shadow-sm`}>
        <R2Image src={img.logo} alt="" className="h-9 w-9 object-contain" />
      </span>
      <span className="leading-none">
        <span className={`block font-display text-xl font-semibold ${light ? "text-ink-foreground" : "text-foreground"}`}>Dream Planet</span>
        <span className={`block text-[10px] uppercase tracking-[0.28em] ${light ? "text-ink-foreground/70" : "text-muted-foreground"}`}>Travel for your soul</span>
      </span>
    </Link>
  );
}
