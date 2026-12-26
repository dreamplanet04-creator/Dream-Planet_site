import { useMemo, useState, type FormEvent } from "react";
import { CheckCircle2 } from "lucide-react";
import type { Enquiry } from "@/lib/store";
import type { ApiEnquiryType } from "@/lib/api/content";
import { useDestinations, useEnquiryFormSetting, usePublicSettings } from "@/lib/api/queries";
import { DestinationSelect } from "@/components/site/DestinationSelect";
import { ProtectedForm } from "@/components/site/ProtectedForm";
import { useEnquirySubmit } from "@/hooks/useEnquirySubmit";
import { configuredCopy, customDestinationProblem, readFormValues } from "@/lib/enquiry-forms";
import { whatsappHref } from "@/lib/public-settings";

type Field =
  "name" | "phone" | "email" | "destination" | "dates" | "travellers" | "budget" | "message";

/** Enquiry type the service receives for each kind of Website enquiry form. */
const ENQUIRY_TYPES: Record<Enquiry["kind"], ApiEnquiryType> = {
  custom: "Custom trip",
  package: "Package enquiry",
  contact: "Contact",
  callback: "Callback",
};

const SUCCESS_FALLBACK = "Thank you! For a quick reply, please call or WhatsApp us.";

export function EnquiryForm({
  kind,
  fields,
  defaults = {},
  submitLabel = "Send enquiry",
  dark = false,
  packageId,
}: {
  kind: Enquiry["kind"];
  fields: Field[];
  defaults?: Partial<Record<Field, string>>;
  submitLabel?: string;
  dark?: boolean;
  /** Journey the visitor is asking about, on a package page. */
  packageId?: string;
}) {
  const destinationsQuery = useDestinations();
  const settingsQuery = usePublicSettings();
  const type = ENQUIRY_TYPES[kind];
  const formQuery = useEnquiryFormSetting(type);
  const whatsapp = whatsappHref(settingsQuery.data?.business.whatsapp);
  const destinations = useMemo(() => destinationsQuery.data ?? [], [destinationsQuery.data]);
  const form = formQuery.data ?? null;
  const [error, setError] = useState("");
  const context = useMemo(
    () => ({ form, destinations, packageId }),
    [form, destinations, packageId],
  );
  const {
    submit: send,
    submitting,
    done,
    error: submitError,
  } = useEnquirySubmit(type, context, kind === "custom");
  const inp = `w-full rounded-xl border px-4 py-3 text-sm outline-hidden transition focus:border-primary focus:ring-2 focus:ring-primary/30 ${dark ? "border-ink-foreground/20 bg-ink-foreground/5 text-ink-foreground placeholder:text-ink-foreground/40" : "border-input bg-card text-foreground placeholder:text-muted-foreground"}`;
  const lbl = `mb-1.5 block text-xs font-semibold uppercase tracking-wider ${dark ? "text-ink-foreground/70" : "text-muted-foreground"}`;

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = readFormValues(e.currentTarget);
    const value = (name: string) => data[name]?.find((entry) => entry !== "") ?? "";
    if (!value("name")) return setError("Please tell us your name.");
    if (fields.includes("phone") && !/^[+\d][\d\s-]{7,}$/.test(value("phone")))
      return setError("Please enter a valid phone number.");
    if (value("email") && !/^\S+@\S+\.\S+$/.test(value("email")))
      return setError("Please enter a valid email.");
    const destinationProblem = customDestinationProblem(data);
    if (destinationProblem) return setError(destinationProblem);
    setError("");
    void send(data);
  }

  if (done)
    return (
      <div
        className={`rounded-2xl p-6 text-center ${dark ? "bg-ink-foreground/5" : "bg-secondary"}`}
        role="status"
      >
        <CheckCircle2 className="mx-auto h-10 w-10 text-primary" />
        <p className="mt-3 font-display text-2xl">Thank you!</p>
        <p className={`mt-2 text-sm ${dark ? "text-ink-foreground/70" : "text-muted-foreground"}`}>
          {configuredCopy(form?.successMessage, SUCCESS_FALLBACK)}
        </p>
        {whatsapp && (
          <a
            href={whatsapp}
            target="_blank"
            rel="noreferrer"
            className="mt-4 inline-flex rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground"
          >
            WhatsApp us
          </a>
        )}
      </div>
    );

  const message = error || submitError;

  return (
    <ProtectedForm tone={dark ? "dark" : "light"}>
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2" noValidate>
        {fields.includes("name") && (
          <label className="sm:col-span-1">
            <span className={lbl}>Name</span>
            <input
              name="name"
              className={inp}
              placeholder="Your full name"
              defaultValue={defaults.name}
            />
          </label>
        )}
        {fields.includes("phone") && (
          <label>
            <span className={lbl}>Phone</span>
            <input name="phone" type="tel" className={inp} placeholder="Mobile number" />
          </label>
        )}
        {fields.includes("email") && (
          <label>
            <span className={lbl}>Email</span>
            <input name="email" type="email" className={inp} placeholder="you@email.com" />
          </label>
        )}
        {fields.includes("destination") && (
          <DestinationSelect
            query={destinationsQuery}
            label="Destination"
            labelTextClassName={lbl}
            selectClassName={inp}
            noticeClassName="mt-2"
            placeholderOption={{ label: "Not sure yet", disabled: false }}
            defaultValue={defaults.destination ?? ""}
          />
        )}
        {fields.includes("dates") && (
          <label>
            <span className={lbl}>Preferred dates</span>
            <input name="dates" type="month" className={inp} />
          </label>
        )}
        {fields.includes("travellers") && (
          <label>
            <span className={lbl}>Travellers</span>
            <input name="travellers" type="number" min={1} defaultValue={2} className={inp} />
          </label>
        )}
        {fields.includes("budget") && (
          <label>
            <span className={lbl}>Budget per person</span>
            <select name="budget" className={inp}>
              <option>Under ₹40,000</option>
              <option>₹40,000 – ₹1,00,000</option>
              <option>Above ₹1,00,000</option>
              <option>Flexible</option>
            </select>
          </label>
        )}
        {fields.includes("message") && (
          <label className="sm:col-span-2">
            <span className={lbl}>Requirements</span>
            <textarea
              name="message"
              rows={3}
              className={inp}
              placeholder="Hotels, special occasions, departure city…"
              defaultValue={defaults.message}
            />
          </label>
        )}
        {message && (
          <p className="text-sm text-destructive sm:col-span-2" role="alert">
            {message}
          </p>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="rounded-full bg-primary px-6 py-3.5 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/30 transition-transform hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-70 disabled:hover:translate-y-0 sm:col-span-2"
        >
          {submitting ? "Sending…" : submitLabel}
        </button>
      </form>
    </ProtectedForm>
  );
}
