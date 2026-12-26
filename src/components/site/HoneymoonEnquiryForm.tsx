import { useDestinations } from "@/lib/api/queries";
import { DestinationSelect } from "@/components/site/DestinationSelect";
import {
  ExperienceEnquiryForm,
  experienceFieldClass as fieldClass,
  experienceLabelClass as labelClass,
} from "@/components/site/ExperienceEnquiryForm";

export function HoneymoonEnquiryForm() {
  const destinationsQuery = useDestinations();
  const destinations = destinationsQuery.data ?? [];

  return (
    <ExperienceEnquiryForm type="Honeymoon" context={{ destinations }}>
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
      <DestinationSelect
        query={destinationsQuery}
        label="Preferred destination"
        labelClassName={labelClass}
        selectClassName={fieldClass}
        noticeClassName="mt-2 normal-case tracking-normal"
        extraOptions={["Open to recommendations"]}
        required
      />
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
    </ExperienceEnquiryForm>
  );
}
