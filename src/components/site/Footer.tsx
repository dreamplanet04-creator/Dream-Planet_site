import { Link } from "@tanstack/react-router";
import { ExternalLink, Facebook, Instagram, Mail, MapPin, Phone, Youtube } from "lucide-react";
import { usePublicSettings } from "@/lib/api/queries";
import { publicPhoneNumbers, publicWebsiteHref, telephoneHref } from "@/lib/public-settings";
import { Logo } from "./Logo";
import { PlanTripLink } from "./PlanTripLink";

export function Footer() {
  const settingsQuery = usePublicSettings();
  const settings = settingsQuery.data;
  const business = settings?.business;
  const phones = publicPhoneNumbers(business);
  const websiteHref = business ? publicWebsiteHref(business.website) : undefined;
  const socialLinks = [
    ...(settings?.social.instagram
      ? [
          {
            label: "Instagram",
            href: settings.social.instagram,
            icon: <Instagram className="h-4 w-4" />,
          },
        ]
      : []),
    ...(settings?.social.facebook
      ? [
          {
            label: "Facebook",
            href: settings.social.facebook,
            icon: <Facebook className="h-4 w-4" />,
          },
        ]
      : []),
    ...(settings?.social.youtube
      ? [{ label: "YouTube", href: settings.social.youtube, icon: <Youtube className="h-4 w-4" /> }]
      : []),
    ...(settings?.social.other.map((link) => ({
      label: link.label,
      href: link.url,
      icon: <ExternalLink className="h-4 w-4" />,
    })) ?? []),
  ];

  return (
    <footer className="relative overflow-hidden bg-ink text-ink-foreground">
      <p
        aria-hidden
        className="pointer-events-none min-h-[18vw] select-none whitespace-nowrap font-display text-[18vw] leading-none text-ink-foreground/[0.04]"
      >
        {business?.tagline}
      </p>
      <div className="mx-auto -mt-[8vw] grid max-w-7xl gap-12 px-5 pb-12 lg:grid-cols-[1.4fr_1fr_1fr_1.3fr] lg:px-8">
        <div className="space-y-5">
          <Logo light name={business?.name} tagline={business?.tagline} />
          {settings?.website.footerDescription && (
            <p className="max-w-xs text-sm text-ink-foreground/70">
              {settings.website.footerDescription}
            </p>
          )}
          <div className="flex gap-3">
            {socialLinks.map((link) => (
              <a
                key={link.label}
                href={link.href}
                aria-label={link.label}
                target="_blank"
                rel="noreferrer"
                className="grid h-10 w-10 place-items-center rounded-full border border-ink-foreground/20 transition-colors hover:border-primary hover:bg-primary"
              >
                {link.icon}
              </a>
            ))}
          </div>
        </div>
        <div>
          <p className="mb-4 text-xs uppercase tracking-[0.25em] text-gold">Explore</p>
          <ul className="space-y-2 text-sm text-ink-foreground/80">
            <li>
              <Link to="/destinations" className="hover:text-primary">
                Destinations
              </Link>
            </li>
            <li>
              <Link to="/packages" className="hover:text-primary">
                Holiday Packages
              </Link>
            </li>
            <li>
              <Link to="/testimonials" className="hover:text-primary">
                Traveller Stories
              </Link>
            </li>
            <li>
              <PlanTripLink className="hover:text-primary">Plan a custom trip</PlanTripLink>
            </li>
            <li>
              <Link to="/about" className="hover:text-primary">
                About us
              </Link>
            </li>
            <li>
              <Link to="/contact" className="hover:text-primary">
                Contact
              </Link>
            </li>
          </ul>
        </div>
        <div>
          <p className="mb-4 text-xs uppercase tracking-[0.25em] text-gold">Services</p>
          {settings?.website.services.length ? (
            <ul className="space-y-2 text-sm text-ink-foreground/80">
              {settings.website.services.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          ) : (
            settingsQuery.isSuccess && (
              <p className="text-sm text-ink-foreground/60">No public services are available.</p>
            )
          )}
        </div>
        <div className="space-y-3 text-sm text-ink-foreground/80">
          <p className="mb-4 text-xs uppercase tracking-[0.25em] text-gold">Visit or call</p>
          {business?.address && (
            <p className="flex gap-3">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              {business.address}
            </p>
          )}
          {phones.length > 0 && (
            <p className="flex gap-3">
              <Phone className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <span>
                {phones.map((p) => {
                  const href = telephoneHref(p);
                  return href ? (
                    <a key={p} href={href} className="block hover:text-primary">
                      {p}
                    </a>
                  ) : null;
                })}
              </span>
            </p>
          )}
          {business?.email && (
            <p className="flex gap-3">
              <Mail className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <a href={`mailto:${business.email}`} className="hover:text-primary">
                {business.email}
              </a>
            </p>
          )}
          {websiteHref && (
            <a
              href={websiteHref}
              target="_blank"
              rel="noreferrer"
              className="block hover:text-primary"
            >
              {business?.website}
            </a>
          )}
        </div>
      </div>
      {settings?.website.footerCopyright && (
        <div className="border-t border-ink-foreground/10 py-5 text-center text-xs text-ink-foreground/50">
          {settings.website.footerCopyright}
        </div>
      )}
    </footer>
  );
}
