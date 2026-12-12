import { useState, type FormEvent } from "react";
import { AlertCircle } from "lucide-react";
import { destinations } from "@/lib/data";

const fieldClass =
  "mt-1.5 w-full rounded-xl border border-input bg-card px-4 py-3 text-sm text-foreground outline-hidden transition placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/25";
const labelClass = "block text-xs font-semibold uppercase tracking-wider text-muted-foreground";

export function HoneymoonEnquiryForm() {
  const [previewSubmitted, setPreviewSubmitted] = useState(false);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!event.currentTarget.reportValidity()) return;

    setPreviewSubmitted(true);
  }

  return (
    <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
      <label className={labelClass}>
        Name
        <input
          name="name"
          autoComplete="name"
          className={fieldClass}
          placeholder="Your full name"
          required
        />
      </label>
      <label className={labelClass}>
        Phone number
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
        Email
        <input
          name="email"
          type="email"
          autoComplete="email"
          className={fieldClass}
          placeholder="you@email.com"
          required
        />
      </label>
      <label className={labelClass}>
        Preferred destination
        <select name="destination" defaultValue="" className={fieldClass} required>
          <option value="" disabled>
            Choose a destination
          </option>
          {destinations.map((destination) => (
            <option key={destination.slug} value={destination.name}>
              {destination.name}
            </option>
          ))}
          <option>Open to recommendations</option>
        </select>
      </label>
      <label className={labelClass}>
        Travel month
        <input name="travelMonth" type="month" className={fieldClass} />
      </label>
      <label className={labelClass}>
        Trip duration
        <select name="duration" defaultValue="" className={fieldClass}>
          <option value="">Not decided</option>
          <option>3–4 nights</option>
          <option>5–7 nights</option>
          <option>8 or more nights</option>
        </select>
      </label>
      <label className={labelClass}>
        Approximate budget per person
        <select name="budget" defaultValue="" className={fieldClass}>
          <option value="">Not decided</option>
          <option>Under ₹50,000</option>
          <option>₹50,000–₹1,00,000</option>
          <option>₹1,00,000–₹2,00,000</option>
          <option>Above ₹2,00,000</option>
        </select>
      </label>
      <label className={labelClass}>
        Number of travellers
        <input
          name="travellers"
          type="number"
          min={1}
          step={1}
          defaultValue={2}
          className={fieldClass}
          required
        />
      </label>
      <label className={labelClass}>
        Occasion
        <select name="occasion" defaultValue="Honeymoon" className={fieldClass}>
          <option>Honeymoon</option>
          <option>Anniversary</option>
          <option>Elopement</option>
          <option>Other celebration</option>
        </select>
      </label>
      <label className={labelClass}>
        Room preference
        <select name="roomPreference" defaultValue="" className={fieldClass}>
          <option value="">Open to suggestions</option>
          <option>Resort room</option>
          <option>Private pool villa</option>
          <option>Overwater villa</option>
          <option>Boutique hotel</option>
        </select>
      </label>
      <label className={`${labelClass} sm:col-span-2`}>
        Special requests <span className="font-normal normal-case tracking-normal">(optional)</span>
        <textarea
          name="specialRequests"
          rows={3}
          className={fieldClass}
          placeholder="A celebration, an experience, or a detail that matters to you"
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
