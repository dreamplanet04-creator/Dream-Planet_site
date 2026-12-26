import { Link } from "@tanstack/react-router";
import { img } from "@/lib/images";
import { R2Image } from "@/components/site/R2Image";

export function Logo({
  light = false,
  name,
  tagline,
}: {
  light?: boolean;
  name?: string | undefined;
  tagline?: string | undefined;
}) {
  return (
    <Link to="/" className="flex shrink-0 items-center gap-3" aria-label={name ? `${name} home` : "Home"}>
      <span className={`grid h-11 w-11 place-items-center overflow-hidden rounded-full ${light ? "bg-ink-foreground" : "bg-card"} shadow-sm`}>
        <R2Image src={img.logo} alt="" className="h-9 w-9 object-contain" />
      </span>
      {(name || tagline) && (
        <span className="min-w-0 leading-none">
          {name && <span className={`block max-w-[9rem] truncate font-display text-base font-semibold sm:max-w-none sm:text-xl ${light ? "text-ink-foreground" : "text-foreground"}`}>{name}</span>}
          {tagline && <span className={`block max-w-[9rem] truncate text-[10px] uppercase tracking-[0.28em] sm:max-w-none ${light ? "text-ink-foreground/70" : "text-muted-foreground"}`}>{tagline}</span>}
        </span>
      )}
    </Link>
  );
}
