import { useState, type FormEvent } from "react";
import { CheckCircle2 } from "lucide-react";
import { saveEnquiry, type Enquiry } from "@/lib/store";
import { destinations } from "@/lib/data";
import { fireConfettiFireworks } from "@/lib/confetti";

type Field = "name" | "phone" | "email" | "destination" | "dates" | "travellers" | "budget" | "message";

export function EnquiryForm({ kind, fields, defaults = {}, submitLabel = "Send enquiry", dark = false }: {
  kind: Enquiry["kind"]; fields: Field[]; defaults?: Partial<Record<Field, string>>; submitLabel?: string; dark?: boolean;
}) {
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const inp = `w-full rounded-xl border px-4 py-3 text-sm outline-hidden transition focus:border-primary focus:ring-2 focus:ring-primary/30 ${dark ? "border-ink-foreground/20 bg-ink-foreground/5 text-ink-foreground placeholder:text-ink-foreground/40" : "border-input bg-card text-foreground placeholder:text-muted-foreground"}`;
  const lbl = `mb-1.5 block text-xs font-semibold uppercase tracking-wider ${dark ? "text-ink-foreground/70" : "text-muted-foreground"}`;

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data: Record<string, string> = {};
    new FormData(e.currentTarget).forEach((v, k) => { data[k] = String(v).trim(); });
    if (!data["name"]) return setError("Please tell us your name.");
    if (fields.includes("phone") && !/^[+\d][\d\s-]{7,}$/.test(data["phone"] ?? "")) return setError("Please enter a valid phone number.");
    if (data["email"] && !/^\S+@\S+\.\S+$/.test(data["email"])) return setError("Please enter a valid email.");
    try {
      saveEnquiry(kind, data);
    } catch {
      setError("Couldn't save your enquiry on this device. Please call or WhatsApp us instead.");
      return;
    }
    setError("");
    setDone(true);
    if (kind === "custom") fireConfettiFireworks();
  }

  if (done) return (
    <div className={`rounded-2xl p-6 text-center ${dark ? "bg-ink-foreground/5" : "bg-secondary"}`} role="status">
      <CheckCircle2 className="mx-auto h-10 w-10 text-primary" />
      <p className="mt-3 font-display text-2xl">Thank you!</p>
      <p className={`mt-2 text-sm ${dark ? "text-ink-foreground/70" : "text-muted-foreground"}`}>Your details are saved on this device only — online enquiries aren't sent to our team yet. For a quick reply, please call or WhatsApp us.</p>
      <a href="https://wa.me/918390880831" target="_blank" rel="noreferrer" className="mt-4 inline-flex rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground">WhatsApp us</a>
    </div>
  );

  return (
    <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2" noValidate>
      {fields.includes("name") && <label className="sm:col-span-1"><span className={lbl}>Name</span><input name="name" className={inp} placeholder="Your full name" defaultValue={defaults.name} /></label>}
      {fields.includes("phone") && <label><span className={lbl}>Phone</span><input name="phone" type="tel" className={inp} placeholder="Mobile number" /></label>}
      {fields.includes("email") && <label><span className={lbl}>Email</span><input name="email" type="email" className={inp} placeholder="you@email.com" /></label>}
      {fields.includes("destination") && <label><span className={lbl}>Destination</span>
        <select name="destination" className={inp} defaultValue={defaults.destination ?? ""}>
          <option value="">Not sure yet</option>
          {destinations.map((d) => <option key={d.slug} value={d.name}>{d.name}</option>)}
          {defaults.destination && !destinations.some((d) => d.name === defaults.destination) && <option value={defaults.destination}>{defaults.destination}</option>}
        </select></label>}
      {fields.includes("dates") && <label><span className={lbl}>Preferred dates</span><input name="dates" type="month" className={inp} /></label>}
      {fields.includes("travellers") && <label><span className={lbl}>Travellers</span><input name="travellers" type="number" min={1} defaultValue={2} className={inp} /></label>}
      {fields.includes("budget") && <label><span className={lbl}>Budget per person</span>
        <select name="budget" className={inp}><option>Under ₹40,000</option><option>₹40,000 – ₹1,00,000</option><option>Above ₹1,00,000</option><option>Flexible</option></select></label>}
      {fields.includes("message") && <label className="sm:col-span-2"><span className={lbl}>Requirements</span><textarea name="message" rows={3} className={inp} placeholder="Hotels, special occasions, departure city…" defaultValue={defaults.message} /></label>}
      {error && <p className="text-sm text-destructive sm:col-span-2" role="alert">{error}</p>}
      <button type="submit" className="rounded-full bg-primary px-6 py-3.5 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/30 transition-transform hover:-translate-y-0.5 sm:col-span-2">{submitLabel}</button>
    </form>
  );
}
