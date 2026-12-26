import { useDestinations } from "@/lib/api/queries";
import { DestinationSelect } from "@/components/site/DestinationSelect";
import {
  ExperienceEnquiryForm,
  experienceFieldClass as fieldClass,
  experienceLabelClass as labelClass,
} from "@/components/site/ExperienceEnquiryForm";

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
  const destinationsQuery = useDestinations();
  const destinations = destinationsQuery.data ?? [];

  return (
    <ExperienceEnquiryForm type="Corporate" context={{ destinations }}>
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
      <DestinationSelect
        query={destinationsQuery}
        label="Destination"
        labelClassName={labelClass}
        selectClassName={fieldClass}
        noticeClassName="mt-2 normal-case tracking-normal"
        placeholderOption={{ label: "Select a destination", disabled: true }}
        required
      />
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
    </ExperienceEnquiryForm>
  );
}
