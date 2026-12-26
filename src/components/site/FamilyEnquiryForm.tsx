import { useDepartureCities, useDestinations } from "@/lib/api/queries";
import { DestinationSelect } from "@/components/site/DestinationSelect";
import { DepartureCityQueryNotice } from "@/components/site/DepartureCityQueryNotice";
import {
  ExperienceEnquiryForm,
  experienceFieldClass,
  experienceLabelClass,
} from "@/components/site/ExperienceEnquiryForm";

export function FamilyEnquiryForm() {
  const destinationsQuery = useDestinations();
  const citiesQuery = useDepartureCities();
  const destinations = destinationsQuery.data ?? [];
  const cities = citiesQuery.data ?? [];
  return (
    <ExperienceEnquiryForm type="Family" context={{ destinations, departureCities: cities }}>
      <label className={experienceLabelClass}>
        Full name
        <input
          name="name"
          autoComplete="name"
          className={experienceFieldClass}
          placeholder="Your full name"
          minLength={2}
          required
        />
      </label>
      <label className={experienceLabelClass}>
        Phone
        <input
          name="phone"
          type="tel"
          autoComplete="tel"
          pattern="[+]?[0-9 ()-]{8,20}"
          title="Enter a valid phone number."
          className={experienceFieldClass}
          placeholder="+91 00000 00000"
          required
        />
      </label>
      <label className={experienceLabelClass}>
        Email
        <input
          name="email"
          type="email"
          autoComplete="email"
          className={experienceFieldClass}
          placeholder="you@email.com"
          required
        />
      </label>
      <DestinationSelect
        query={destinationsQuery}
        label="Destination"
        labelClassName={experienceLabelClass}
        selectClassName={experienceFieldClass}
        required
      />
      <label className={experienceLabelClass}>
        Travel month
        <input name="travelMonth" type="month" className={experienceFieldClass} />
      </label>
      <label className={experienceLabelClass}>
        Duration
        <select name="duration" defaultValue="" className={experienceFieldClass}>
          <option value="">Not decided</option>
          <option>3–4 nights</option>
          <option>5–7 nights</option>
          <option>8 or more nights</option>
        </select>
      </label>
      <label className={experienceLabelClass}>
        Number of adults
        <input
          name="adults"
          type="number"
          min={1}
          step={1}
          defaultValue={2}
          className={experienceFieldClass}
          required
        />
      </label>
      <label className={experienceLabelClass}>
        Number of children
        <input
          name="children"
          type="number"
          min={0}
          step={1}
          defaultValue={0}
          className={experienceFieldClass}
          required
        />
      </label>
      <label className={experienceLabelClass}>
        Children’s ages{" "}
        <span className="font-normal normal-case tracking-normal">
          (if travelling with children)
        </span>
        <input
          name="childrenAges"
          className={experienceFieldClass}
          placeholder="For example, 4 and 8"
        />
      </label>
      <label className={experienceLabelClass}>
        Departure city
        <select name="departureCity" defaultValue="" className={experienceFieldClass}>
          <option value="">Not decided</option>
          {citiesQuery.isPending && <option disabled>Loading published departure cities…</option>}
          {citiesQuery.isError && <option disabled>Departure cities unavailable</option>}
          {citiesQuery.isSuccess && cities.length === 0 && <option disabled>No published departure cities</option>}
          {cities.map((city) => (
            <option key={city.slug} value={city.name}>
              {city.name}
            </option>
          ))}
        </select>
        <DepartureCityQueryNotice query={citiesQuery} className="mt-2" />
      </label>
      <label className={experienceLabelClass}>
        Approximate budget per person
        <select name="budget" defaultValue="" className={experienceFieldClass}>
          <option value="">Not decided</option>
          <option>Under ₹50,000</option>
          <option>₹50,000–₹1,00,000</option>
          <option>₹1,00,000–₹2,00,000</option>
          <option>Above ₹2,00,000</option>
        </select>
      </label>
      <label className={`${experienceLabelClass} sm:col-span-2`}>
        Special requirements{" "}
        <span className="font-normal normal-case tracking-normal">(optional)</span>
        <textarea
          name="specialRequirements"
          rows={3}
          className={experienceFieldClass}
          placeholder="Share any needs or preferences for your family"
        />
      </label>
    </ExperienceEnquiryForm>
  );
}
