import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, Menu, Phone, X } from "lucide-react";
import { useEffect, useState, type MouseEvent } from "react";
import { experiences } from "@/lib/data";
import { AUTH_REQUIRED_MESSAGE } from "@/lib/auth";
import { useAuthGate } from "@/hooks/use-auth-gate";
import { useDestinations, usePublicSettings } from "@/lib/api/queries";
import { DestinationQueryNotice } from "@/components/site/DestinationQueryNotice";
import { img } from "@/lib/images";
import { R2Image } from "@/components/site/R2Image";
import { fireConfettiFireworks } from "@/lib/confetti";
import { publicLinkHref, publicPhoneNumbers, telephoneHref } from "@/lib/public-settings";
import { Logo } from "./Logo";
import { AuthButton } from "./AuthButton";

type MenuKey = "destinations" | "holidays" | null;

const experienceRoutes = {
  Honeymoon: "/experiences/honeymoon",
  Family: "/experiences/family",
  Adventure: "/experiences/adventure",
  Luxury: "/experiences/luxury",
  Group: "/experiences/group",
  Corporate: "/experiences/corporate",
} as const;

const mobileLinks = [
  { to: "/", label: "Explore" },
  { to: "/destinations", label: "Destinations" },
  { to: "/packages", label: "Holiday Packages" },
  { to: "/experiences/honeymoon", label: "Honeymoon Escapes" },
  { to: "/experiences/family", label: "Family Holidays" },
  { to: "/experiences/adventure", label: "Adventure Trips" },
  { to: "/experiences/group", label: "Group Departures" },
  { to: "/experiences/luxury", label: "Luxury Getaways" },
  { to: "/experiences/corporate", label: "Corporate Travel" },
  { to: "/testimonials", label: "Traveller Stories" },
  { to: "/about", label: "About" },
  { to: "/contact", label: "Contact" },
] as const;

export function Header() {
  const destinationsQuery = useDestinations();
  const settingsQuery = usePublicSettings();
  const settings = settingsQuery.data;
  const business = settings?.business;
  const phones = publicPhoneNumbers(business);
  const headerPhone = settings?.website.headerPhone.trim() || business?.phone.trim() || "";
  const phoneHref = telephoneHref(headerPhone);
  const ctaLabel = settings?.website.headerCtaLabel;
  const ctaHref = settings ? publicLinkHref(settings.website.headerCtaLink) : undefined;
  const destinations = destinationsQuery.data ?? [];
  const path = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const { requireAuth } = useAuthGate();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState<MenuKey>(null);
  const [mobile, setMobile] = useState(false);

  const handlePlanCta = (event: MouseEvent<HTMLAnchorElement>, closeMobile = false) => {
    if (ctaHref !== "/plan") return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
      return;
    }
    event.preventDefault();
    if (closeMobile) setMobile(false);
    fireConfettiFireworks();
    requireAuth({
      message: AUTH_REQUIRED_MESSAGE,
      onAuthenticated: () => {
        void navigate({ to: "/plan" });
      },
    });
  };
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 40);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  useEffect(() => {
    setOpen(null);
    setMobile(false);
  }, [path]);
  const overHero = !scrolled && !open;
  const light = overHero;

  const linkCls = `group relative whitespace-nowrap px-1 py-2 text-sm font-medium transition-colors ${light ? "text-ink-foreground" : "text-foreground"}`;
  const underline = (
    <span className="absolute inset-x-1 -bottom-0.5 h-px origin-left scale-x-0 bg-primary transition-transform duration-500 group-hover:scale-x-100" />
  );

  return (
    <header className="fixed inset-x-0 top-0 z-50" onMouseLeave={() => setOpen(null)}>
      <div
        className={`transition-all duration-500 ${overHero ? "bg-transparent py-5" : "border-b border-border/60 bg-background/85 py-3 backdrop-blur-xl"}`}
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 lg:px-8 xl:gap-6">
          <Logo light={light} name={business?.name} tagline={business?.tagline} />
          <nav className="hidden items-center gap-6 xl:flex" aria-label="Main">
            <Link to="/" className={linkCls}>
              Explore{underline}
            </Link>
            <button
              className={`${linkCls} flex items-center gap-1`}
              onMouseEnter={() => setOpen("destinations")}
              onClick={() => setOpen(open === "destinations" ? null : "destinations")}
              aria-expanded={open === "destinations"}
            >
              Destinations <ChevronDown className="h-3.5 w-3.5" />
              {underline}
            </button>
            <button
              className={`${linkCls} flex items-center gap-1`}
              onMouseEnter={() => setOpen("holidays")}
              onClick={() => setOpen(open === "holidays" ? null : "holidays")}
              aria-expanded={open === "holidays"}
            >
              Holiday Packages <ChevronDown className="h-3.5 w-3.5" />
              {underline}
            </button>
            <Link to="/about" className={linkCls} onMouseEnter={() => setOpen(null)}>
              About{underline}
            </Link>
            <Link to="/testimonials" className={linkCls} onMouseEnter={() => setOpen(null)}>
              Testimonials{underline}
            </Link>
            <Link to="/contact" className={linkCls} onMouseEnter={() => setOpen(null)}>
              Contact{underline}
            </Link>
          </nav>
          <div className="flex items-center gap-3">
            {phoneHref && (
              <a
                href={phoneHref}
                className={`hidden items-center gap-2 whitespace-nowrap text-sm 2xl:flex ${light ? "text-ink-foreground" : "text-foreground"}`}
              >
                <Phone className="h-4 w-4 shrink-0 text-primary" /> {headerPhone}
              </a>
            )}
            <AuthButton light={light} />
            {ctaLabel && ctaHref && (
              <a
                href={ctaHref}
                onClick={handlePlanCta}
                className="hidden shrink-0 whitespace-nowrap rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/30 transition-transform hover:-translate-y-0.5 sm:inline-flex"
              >
                {ctaLabel}
              </a>
            )}
            <button
              className={`shrink-0 xl:hidden ${light ? "text-ink-foreground" : "text-foreground"}`}
              onClick={() => setMobile(true)}
              aria-label="Open menu"
            >
              <Menu />
            </button>
          </div>
        </div>
      </div>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.3 }}
            className="absolute inset-x-0 hidden border-b border-border bg-background/95 shadow-2xl backdrop-blur-xl xl:block"
          >
            <div className="mx-auto grid max-w-7xl grid-cols-[1fr_2fr] gap-10 px-8 py-10">
              {open === "destinations" ? (
                <>
                  <div className="relative overflow-hidden rounded-2xl">
                    <R2Image
                      src={img.switzerland}
                      alt=""
                      className="h-full max-h-72 w-full object-cover"
                    />
                    <div className="absolute inset-0 bg-linear-to-t from-ink/80 to-transparent" />
                    <div className="absolute bottom-5 left-5 right-5 text-ink-foreground">
                      <p className="font-display text-2xl">Where to next?</p>
                      <Link
                        to="/destinations"
                        className="mt-2 inline-block text-sm text-gold underline-offset-4 hover:underline"
                      >
                        Browse all destinations →
                      </Link>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-10">
                    {(["international", "domestic"] as const).map((r) => (
                      <div key={r}>
                        <p className="mb-4 border-b border-border pb-3 text-xs font-semibold uppercase tracking-[0.25em] text-muted-foreground">
                          {r === "international" ? "International" : "India"}
                        </p>
                        <ul className="space-y-1">
                          {destinations
                            .filter((d) => d.region === r)
                            .map((d) => (
                              <li key={d.slug}>
                                <Link
                                  to="/destinations"
                                  search={{ region: r, focus: d.slug }}
                                  className="group flex items-baseline justify-between rounded-lg px-2 py-1.5 hover:bg-secondary"
                                >
                                  <span className="font-display text-xl transition-colors group-hover:text-primary">
                                    {d.name}
                                  </span>
                                  <span className="text-xs text-muted-foreground">{d.mood}</span>
                                </Link>
                              </li>
                            ))}
                        </ul>
                      </div>
                    ))}
                    <DestinationQueryNotice query={destinationsQuery} className="col-span-2" />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <p className="font-display text-3xl leading-tight">
                      Holidays shaped around <em className="text-primary">how</em> you love to
                      travel.
                    </p>
                    <Link
                      to="/packages"
                      className="mt-5 inline-flex rounded-full border border-foreground px-5 py-2 text-sm font-medium hover:bg-foreground hover:text-background"
                    >
                      View all packages
                    </Link>
                  </div>
                  <div className="grid grid-cols-3 gap-4">
                    {experiences.map((e) => {
                      const tile = (
                        <>
                          <R2Image
                            src={img[e.image]}
                            alt=""
                            loading="lazy"
                            className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-110"
                          />
                          <div className="absolute inset-0 bg-ink/45 transition-colors group-hover:bg-ink/25" />
                          <span className="absolute bottom-3 left-3 font-display text-lg text-ink-foreground">
                            {e.title}
                          </span>
                        </>
                      );
                      const className = "group relative h-32 overflow-hidden rounded-xl";

                      if (e.key === "Spiritual") {
                        return (
                          <Link
                            key={e.key}
                            to="/packages"
                            search={{ category: e.key }}
                            className={className}
                          >
                            {tile}
                          </Link>
                        );
                      }
                      return (
                        <Link key={e.key} to={experienceRoutes[e.key]} className={className}>
                          {tile}
                        </Link>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {mobile && (
          <motion.div
            initial={{ clipPath: "circle(0% at 95% 4%)" }}
            animate={{ clipPath: "circle(150% at 95% 4%)" }}
            exit={{ clipPath: "circle(0% at 95% 4%)" }}
            transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
            className="fixed inset-0 z-50 flex flex-col bg-ink p-6 text-ink-foreground xl:hidden"
          >
            <div className="flex items-center justify-between">
              <Logo light name={business?.name} tagline={business?.tagline} />
              <div className="flex items-center gap-2">
                <AuthButton light />
                <button onClick={() => setMobile(false)} aria-label="Close menu">
                  <X />
                </button>
              </div>
            </div>
            <nav className="mt-12 flex flex-col gap-5 font-display text-4xl" aria-label="Mobile">
              {mobileLinks.map(({ to, label }, i) => (
                <motion.div
                  key={to}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.15 + i * 0.06 }}
                >
                  <Link to={to} className="hover:text-primary">
                    {label}
                  </Link>
                </motion.div>
              ))}
              {ctaLabel && ctaHref && (
                <motion.div
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.15 + mobileLinks.length * 0.06 }}
                >
                  <a
                    href={ctaHref}
                    onClick={(event) => handlePlanCta(event, true)}
                    className="hover:text-primary"
                  >
                    {ctaLabel}
                  </a>
                </motion.div>
              )}
            </nav>
            <div className="mt-auto space-y-1 text-sm text-ink-foreground/70">
              {phones.map((p) => {
                const href = telephoneHref(p);
                return href ? (
                  <a key={p} href={href} className="block">
                    {p}
                  </a>
                ) : null;
              })}
              {business?.email && (
                <a href={`mailto:${business.email}`} className="block">
                  {business.email}
                </a>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
