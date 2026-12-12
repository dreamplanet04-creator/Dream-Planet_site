import { destinations } from "@/lib/data";
import {
  DemoExperienceEnquiryForm,
  experienceFieldClass,
  experienceLabelClass,
} from "@/components/site/ExperienceEnquiryForm";

export function LuxuryEnquiryForm() {
  return (
    <DemoExperienceEnquiryForm>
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
      <label className={experienceLabelClass}>
        Preferred destination
        <select name="destination" defaultValue="" className={experienceFieldClass} required>
          <option value="" disabled>
            Choose a destination
          </option>
          {destinations.map((destination) => (
            <option key={destination.slug} value={destination.name}>
              {destination.name}
            </option>
          ))}
        </select>
      </label>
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
        Number of travellers
        <input
          name="travellers"
          type="number"
          min={1}
          step={1}
          defaultValue={2}
          className={experienceFieldClass}
          required
        />
      </label>
      <label className={experienceLabelClass}>
        Preferred luxury travel style
        <select name="travelStyle" defaultValue="" className={experienceFieldClass}>
          <option value="">Open to possibilities</option>
          <option>Island retreat</option>
          <option>Scenic rail journey</option>
          <option>Leisurely private itinerary</option>
          <option>Other style</option>
        </select>
      </label>
      <label className={experienceLabelClass}>
        Accommodation preference
        <select name="accommodation" defaultValue="" className={experienceFieldClass}>
          <option value="">Open to suggestions</option>
          <option>Water villa</option>
          <option>Resort stay</option>
          <option>City hotel</option>
          <option>Other preference</option>
        </select>
      </label>
      <label className={experienceLabelClass}>
        Approximate budget per person
        <select name="budget" defaultValue="" className={experienceFieldClass}>
          <option value="">Not decided</option>
          <option>Under ₹1,00,000</option>
          <option>₹1,00,000–₹2,00,000</option>
          <option>₹2,00,000–₹4,00,000</option>
          <option>Above ₹4,00,000</option>
        </select>
      </label>
      <label className={`${experienceLabelClass} sm:col-span-2`}>
        Special requests <span className="font-normal normal-case tracking-normal">(optional)</span>
        <textarea
          name="specialRequests"
          rows={3}
          className={experienceFieldClass}
          placeholder="Share any preferences or details important to your stay"
        />
      </label>
    </DemoExperienceEnquiryForm>
  );
}
