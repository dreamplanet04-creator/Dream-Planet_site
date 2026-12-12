import { useState, type FormEvent } from "react";
import { AlertCircle } from "lucide-react";
import { destinations } from "@/lib/data";

const fieldClass =
  "mt-1.5 w-full rounded-xl border border-input bg-card px-4 py-3 text-sm text-foreground outline-hidden transition placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/25";
const labelClass = "block text-xs font-semibold uppercase tracking-wider text-muted-foreground";
const events = [
  "Meeting",
  "Conference",
  "Incentive travel",
  "Exhibition",
  "Corporate retreat",
  "Team building",
  "Educational tour",
];

export function CorporateEnquiryForm() {
  const [previewSubmitted, setPreviewSubmitted] = useState(false);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;

    setPreviewSubmitted(true);
  }

  return (
    <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
      <label className={labelClass}>
        Contact person name
        <input
          name="name"
          autoComplete="name"
          className={fieldClass}
          placeholder="Your full name"
          required
        />
      </label>
      <label className={labelClass}>
        Company name
        <input
          name="company"
          autoComplete="organization"
          className={fieldClass}
          placeholder="Company or organisation"
          required
        />
      </label>
      <label className={labelClass}>
        Work email
        <input
          name="email"
          type="email"
          autoComplete="email"
          className={fieldClass}
          placeholder="you@company.com"
          required
        />
      </label>
      <label className={labelClass}>
        Mobile number
        <input
          name="phone"
          type="tel"
          autoComplete="tel"
          pattern="[+]?[0-9 ()-]{8,20}"
          title="Enter a valid phone number."
          className={fieldClass}
          placeholder="+91 00000 00000"
          required
        />
      </label>
      <label className={labelClass}>
        Event type
        <select name="eventType" defaultValue="" className={fieldClass} required>
          <option value="" disabled>
            Select an event type
          </option>
          {events.map((eventType) => (
            <option key={eventType}>{eventType}</option>
          ))}
        </select>
      </label>
      <label className={labelClass}>
        Destination
        <select name="destination" defaultValue="" className={fieldClass} required>
          <option value="" disabled>
            Select a destination
          </option>
          {destinations.map((destination) => (
            <option key={destination.slug} value={destination.name}>
              {destination.name}
            </option>
          ))}
        </select>
      </label>
      <label className={labelClass}>
        Travel month
        <input name="travelMonth" type="month" className={fieldClass} required />
      </label>
      <label className={labelClass}>
        Number of delegates
        <input
          name="delegates"
          type="number"
          min={1}
          step={1}
          className={fieldClass}
          placeholder="e.g. 40"
          required
        />
      </label>
      <label className={labelClass}>
        Duration (days)
        <input
          name="duration"
          type="number"
          min={1}
          step={1}
          className={fieldClass}
          placeholder="e.g. 3"
          required
        />
      </label>
      <label className={labelClass}>
        Budget range
        <select name="budget" defaultValue="" className={fieldClass} required>
          <option value="" disabled>
            Select a range
          </option>
          <option>Under ₹5 lakh</option>
          <option>₹5–15 lakh</option>
          <option>₹15–30 lakh</option>
          <option>Above ₹30 lakh</option>
          <option>To be discussed</option>
        </select>
      </label>
      <label className={`${labelClass} sm:col-span-2`}>
        Venue / logistics requirements{" "}
        <span className="font-normal normal-case tracking-normal">(optional)</span>
        <textarea
          name="logistics"
          rows={2}
          className={fieldClass}
          placeholder="Venue, transport, accommodation or AV needs"
        />
      </label>
      <label className={`${labelClass} sm:col-span-2`}>
        Additional message{" "}
        <span className="font-normal normal-case tracking-normal">(optional)</span>
        <textarea
          name="message"
          rows={3}
          className={fieldClass}
          placeholder="Anything else we should know?"
        />
      </label>

      {previewSubmitted && (
        <p
          role="status"
          className="flex gap-2 rounded-xl bg-accent/50 p-4 text-sm text-foreground sm:col-span-2"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          Demo only: this enquiry has not been sent or saved. The enquiry service is not connected
          yet.
        </p>
      )}
      <button
        type="submit"
        className="rounded-full bg-primary px-6 py-3.5 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition-transform hover:-translate-y-0.5 sm:col-span-2"
      >
        Preview enquiry
      </button>
    </form>
  );
}
