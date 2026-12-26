import { AnimatePresence, motion } from "framer-motion";
import { MessageCircle, Phone, Send, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { fmt } from "@/lib/data";
import { BorderBeam } from "@/components/site/BorderBeam";
import { useDestinations, usePackages, usePublicSettings } from "@/lib/api/queries";
import { AUTH_REQUIRED_MESSAGE } from "@/lib/auth";
import { useAuthGate } from "@/hooks/use-auth-gate";
import { ProtectedForm } from "@/components/site/ProtectedForm";
import { PlanTripLink } from "@/components/site/PlanTripLink";
import { DestinationQueryNotice } from "@/components/site/DestinationQueryNotice";
import { PackageQueryNotice } from "@/components/site/PackageQueryNotice";
import type { ApiPackage } from "@/lib/api/content";
import { publicPhoneNumbers, whatsappHref } from "@/lib/public-settings";

type Msg = {
  from: "bot" | "me";
  text: string;
  time: string;
  links?: { slug: string; title: string; price: number }[];
};
type PublicContact = { phones: string[]; hasWhatsApp: boolean };
const now = () => new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const KEY = "dp_chat";
const chips = [
  "Suggest a honeymoon",
  "Packages under ₹40k",
  "Do you arrange visas?",
  "Talk to a human",
];

// Scripted replies. Replace `reply` with an AI call later without touching the UI.
function reply(
  input: string,
  destinations: { name: string; slug: string; blurb: string; bestTime: string }[],
  packages: ApiPackage[],
  contact: PublicContact,
): Omit<Msg, "time" | "from"> {
  const q = input.toLowerCase();
  const dest = destinations.find((d) => q.includes(d.name.toLowerCase()));
  if (dest) {
    const list = packages.filter((p) => p.destination === dest.slug);
    return {
      text: `${dest.name} — ${dest.blurb} Best time: ${dest.bestTime}.${list.length ? " Here's what we have:" : " No published package is listed right now; tell me your dates and we'll design one for you."}`,
      links: list.map((p) => ({ slug: p.slug, title: p.title, price: p.price })),
    };
  }
  if (/honeymoon|couple|romantic/.test(q))
    return pick("Honeymoon", "Beautiful! These are loved by couples:", packages);
  if (/family|kids/.test(q))
    return pick("Family", "Easy-paced trips for the whole family:", packages);
  if (/group/.test(q)) return pick("Group", "Explore these published group journeys:", packages);
  if (/under|budget|cheap|40/.test(q))
    return pickPackages(
      packages.filter((p) => p.price < 40000),
      "Great-value journeys under ₹40,000:",
    );
  if (/visa|forex|ticket|flight/.test(q))
    return {
      text: "Yes — alongside holidays we handle flight & travel ticketing and forex. Ask us about visa guidance for your international itinerary. Want us to call you?",
    };
  if (/human|call|talk|agent|whatsapp/.test(q)) {
    const options = [
      contact.phones.length ? `Call us on ${contact.phones.join(" / ")}` : "",
      contact.hasWhatsApp ? "or WhatsApp" : "",
    ].filter(Boolean);
    return {
      text: options.length
        ? `Of course. ${options.join(" ")} — a travel planner will help you personally.`
        : "Of course. Public contact details are unavailable right now. Please try again later.",
    };
  }
  if (/price|cost/.test(q))
    return {
      text: "Prices depend on dates, hotels and group size. Tell me a destination and I'll show starting prices.",
    };
  return {
    text: "I can suggest trips by destination, mood or budget. Where are you dreaming of — or who's travelling with you?",
  };
}
function pick(cat: string, text: string, packages: ApiPackage[]) {
  return pickPackages(
    packages.filter((p) => p.category === cat),
    text,
  );
}
function pickPackages(packages: ApiPackage[], text: string) {
  return {
    text: packages.length ? text : "No matching published packages are available right now.",
    links: packages.map((p) => ({ slug: p.slug, title: p.title, price: p.price })),
  };
}

export function Concierge() {
  const destinationsQuery = useDestinations();
  const packagesQuery = usePackages();
  const settingsQuery = usePublicSettings();
  const destinations = destinationsQuery.data ?? [];
  const packages = packagesQuery.data ?? [];
  const contact: PublicContact = {
    phones: publicPhoneNumbers(settingsQuery.data?.business),
    hasWhatsApp: Boolean(whatsappHref(settingsQuery.data?.business.whatsapp)),
  };
  const whatsapp = whatsappHref(settingsQuery.data?.business.whatsapp);
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [typing, setTyping] = useState(false);
  const [val, setVal] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const { requireAuth } = useAuthGate();

  function toggleOpen() {
    if (open) {
      setOpen(false);
      return;
    }
    requireAuth({ message: AUTH_REQUIRED_MESSAGE, onAuthenticated: () => setOpen(true) });
  }
  useEffect(() => {
    try {
      const s = localStorage.getItem(KEY);
      if (s) {
        setMsgs(JSON.parse(s) as Msg[]);
        return;
      }
    } catch {
      /* ignore */
    }
    setMsgs([
      {
        from: "bot",
        text: "Namaste! I'm your Dream Planet travel concierge. Where would your soul like to travel?",
        time: now(),
      },
    ]);
  }, []);
  useEffect(() => {
    if (msgs.length) localStorage.setItem(KEY, JSON.stringify(msgs.slice(-40)));
    end.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs, typing]);

  function send(t: string) {
    if (!t.trim()) return;
    setMsgs((m) => [...m, { from: "me", text: t, time: now() }]);
    setVal("");
    setTyping(true);
    setTimeout(() => {
      setTyping(false);
      setMsgs((m) => [
        ...m,
        { from: "bot", time: now(), ...reply(t, destinations, packages, contact) },
      ]);
    }, 900);
  }

  return (
    <>
      {whatsapp && (
        <a
          href={whatsapp}
          target="_blank"
          rel="noreferrer"
          aria-label="WhatsApp us"
          className="fixed bottom-24 right-5 z-40 grid h-12 w-12 place-items-center rounded-full bg-card text-primary shadow-(--shadow-float) transition-transform hover:scale-110"
        >
          <Phone className="h-5 w-5" />
        </a>
      )}
      <button
        onClick={toggleOpen}
        aria-label={open ? "Close travel concierge" : "Open travel concierge"}
        className="fixed bottom-5 right-5 z-40 grid h-14 w-14 place-items-center rounded-full bg-ink text-ink-foreground shadow-(--shadow-float) transition-transform hover:scale-105"
      >
        {open ? <X /> : <MessageCircle />}
        {!open && (
          <span className="absolute -right-0.5 -top-0.5 h-3.5 w-3.5 rounded-full border-2 border-background bg-primary" />
        )}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            role="dialog"
            aria-label="Travel concierge"
            initial={{ opacity: 0, y: 30, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 30, scale: 0.95 }}
            transition={{ type: "spring", damping: 24, stiffness: 260 }}
            className="fixed bottom-24 right-5 z-50 flex h-[min(600px,75vh)] w-[min(390px,calc(100vw-2.5rem))] flex-col overflow-hidden rounded-3xl border border-border bg-background shadow-(--shadow-float)"
          >
            <div className="flex items-center gap-3 bg-ink p-4 text-ink-foreground">
              <span className="grid h-10 w-10 place-items-center rounded-full bg-primary">
                <Sparkles className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-display text-lg leading-none">Travel Concierge</p>
                <p className="mt-1 text-xs text-ink-foreground/60">
                  Scripted assistant · replies instantly
                </p>
              </div>
              <button onClick={() => setOpen(false)} aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            </div>
            <ProtectedForm
              className="flex min-h-0 flex-1 flex-col"
              contentClassName="flex min-h-0 flex-1 flex-col"
            >
              <div className="flex-1 space-y-3 overflow-y-auto p-4">
                <DestinationQueryNotice
                  query={destinationsQuery}
                  className="rounded-xl bg-secondary p-3"
                />
                <PackageQueryNotice query={packagesQuery} className="rounded-xl bg-secondary p-3" />
                {msgs.map((m, i) => (
                  <div
                    key={i}
                    className={`flex flex-col ${m.from === "me" ? "items-end" : "items-start"}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${m.from === "me" ? "rounded-br-sm bg-primary text-primary-foreground" : "rounded-bl-sm bg-secondary text-foreground"}`}
                    >
                      {m.text}
                      {m.links && m.links.length > 0 && (
                        <div className="mt-2 space-y-1.5">
                          {m.links.map((l) => (
                            <Link
                              key={l.slug}
                              to="/packages/$slug"
                              params={{ slug: l.slug }}
                              onClick={() => setOpen(false)}
                              className="flex justify-between gap-2 rounded-lg bg-background px-3 py-2 text-xs font-medium hover:text-primary"
                            >
                              <span>{l.title}</span>
                              <span className="shrink-0">{fmt(l.price)}</span>
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                    <span className="mt-1 text-[10px] text-muted-foreground">{m.time}</span>
                  </div>
                ))}
                {typing && (
                  <div
                    className="flex w-16 gap-1 rounded-2xl bg-secondary px-4 py-3"
                    aria-label="Typing"
                  >
                    {[0, 1, 2].map((d) => (
                      <motion.span
                        key={d}
                        className="h-2 w-2 rounded-full bg-muted-foreground"
                        animate={{ y: [0, -4, 0] }}
                        transition={{ repeat: Infinity, duration: 0.8, delay: d * 0.15 }}
                      />
                    ))}
                  </div>
                )}
                <div ref={end} />
              </div>
              <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 pb-2">
                {chips.map((c) => (
                  <button
                    key={c}
                    onClick={() => send(c)}
                    className="shrink-0 rounded-full border border-border px-3 py-1.5 text-xs hover:border-primary hover:text-primary"
                  >
                    {c}
                  </button>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  send(val);
                }}
                className="flex gap-2 border-t border-border p-3"
              >
                <input
                  value={val}
                  onChange={(e) => setVal(e.target.value)}
                  placeholder="Ask about a destination…"
                  aria-label="Message"
                  className="min-w-0 flex-1 rounded-full bg-secondary px-4 text-sm outline-hidden"
                />
                <button
                  aria-label="Send"
                  className="grid h-10 w-10 place-items-center rounded-full bg-primary text-primary-foreground"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </ProtectedForm>
            <PlanTripLink
              onClick={() => setOpen(false)}
              className="bg-secondary py-2 text-center text-xs font-semibold hover:text-primary"
            >
              Prefer a form? Plan your trip →
            </PlanTripLink>
            <BorderBeam />
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
