import { Link } from "@tanstack/react-router";
import { Facebook, Instagram, Mail, MapPin, Phone, Youtube } from "lucide-react";
import { business, services } from "@/lib/data";
import { Logo } from "./Logo";

export function Footer() {
  return (
    <footer className="relative overflow-hidden bg-ink text-ink-foreground">
      <p aria-hidden className="pointer-events-none select-none whitespace-nowrap font-display text-[18vw] leading-none text-ink-foreground/[0.04]">Travel for your soul</p>
      <div className="mx-auto -mt-[8vw] grid max-w-7xl gap-12 px-5 pb-12 lg:grid-cols-[1.4fr_1fr_1fr_1.3fr] lg:px-8">
        <div className="space-y-5">
          <Logo light />
          <p className="max-w-xs text-sm text-ink-foreground/70">Domestic and international journeys, planned personally from Virar West — so you can simply travel.</p>
          <div className="flex gap-3">
            {[Instagram, Facebook, Youtube].map((I, i) => (
              <a key={i} href="#" aria-label="Social link" className="grid h-10 w-10 place-items-center rounded-full border border-ink-foreground/20 transition-colors hover:border-primary hover:bg-primary"><I className="h-4 w-4" /></a>
            ))}
          </div>
        </div>
        <div>
          <p className="mb-4 text-xs uppercase tracking-[0.25em] text-gold">Explore</p>
          <ul className="space-y-2 text-sm text-ink-foreground/80">
            <li><Link to="/destinations" className="hover:text-primary">Destinations</Link></li>
            <li><Link to="/packages" className="hover:text-primary">Holiday Packages</Link></li>
            <li><Link to="/testimonials" className="hover:text-primary">Traveller Stories</Link></li>
            <li><Link to="/plan" className="hover:text-primary">Plan a custom trip</Link></li>
            <li><Link to="/about" className="hover:text-primary">About us</Link></li>
            <li><Link to="/contact" className="hover:text-primary">Contact</Link></li>
          </ul>
        </div>
        <div>
          <p className="mb-4 text-xs uppercase tracking-[0.25em] text-gold">Services</p>
          <ul className="space-y-2 text-sm text-ink-foreground/80">{services.map((s) => <li key={s}>{s}</li>)}</ul>
        </div>
        <div className="space-y-3 text-sm text-ink-foreground/80">
          <p className="mb-4 text-xs uppercase tracking-[0.25em] text-gold">Visit or call</p>
          <p className="flex gap-3"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />{business.address}</p>
          <p className="flex gap-3"><Phone className="mt-0.5 h-4 w-4 shrink-0 text-primary" /><span>{business.phones.map((p) => <a key={p} href={`tel:${p}`} className="block hover:text-primary">{p}</a>)}</span></p>
          <p className="flex gap-3"><Mail className="mt-0.5 h-4 w-4 shrink-0 text-primary" /><a href={`mailto:${business.email}`} className="hover:text-primary">{business.email}</a></p>
        </div>
      </div>
      <div className="border-t border-ink-foreground/10 py-5 text-center text-xs text-ink-foreground/50">© {new Date().getFullYear()} {business.name} · {business.website}</div>
    </footer>
  );
}
