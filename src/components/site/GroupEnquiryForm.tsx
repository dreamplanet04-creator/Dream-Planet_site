import { destinations, departureCities, packages } from "@/lib/data";
import {
  DemoExperienceEnquiryForm,
  experienceFieldClass,
  experienceLabelClass,
} from "@/components/site/ExperienceEnquiryForm";

const groupPackages = packages.filter((travelPackage) => travelPackage.category === "Group");

export function GroupEnquiryForm() {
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
        Selected package / destination
        <select
          name="packageOrDestination"
          defaultValue=""
          className={experienceFieldClass}
          required
        >
          <option value="" disabled>
            Choose a package or destination
          </option>
          <optgroup label="Existing group packages">
            {groupPackages.map((travelPackage) => (
              <option key={travelPackage.slug} value={`package:${travelPackage.slug}`}>
                {travelPackage.title}
              </option>
            ))}
          </optgroup>
          <optgroup label="Other Dream Planet destinations">
            {destinations.map((destination) => (
              <option key={destination.slug} value={`destination:${destination.slug}`}>
                {destination.name}
              </option>
            ))}
          </optgroup>
        </select>
      </label>
      <label className={experienceLabelClass}>
        Group type
        <select name="groupType" defaultValue="" className={experienceFieldClass} required>
          <option value="" disabled>
            Select your group
          </option>
          <option>Friends</option>
          <option>Family</option>
          <option>Community</option>
          <option>Shared interests</option>
          <option>Other group</option>
        </select>
      </label>
      <label className={experienceLabelClass}>
        Number of travellers
        <input
          name="travellers"
          type="number"
          min={2}
          step={1}
          className={experienceFieldClass}
          placeholder="At least 2"
          required
        />
      </label>
      <label className={experienceLabelClass}>
        Preferred travel month
        <input name="travelMonth" type="month" className={experienceFieldClass} />
      </label>
      <label className={experienceLabelClass}>
        Departure city
        <select name="departureCity" defaultValue="" className={experienceFieldClass}>
          <option value="">Not decided</option>
          {departureCities.map((city) => (
            <option key={city.slug} value={city.name}>
              {city.name}
            </option>
          ))}
        </select>
      </label>
      <label className={experienceLabelClass}>
        Room-sharing preference
        <select name="roomSharing" defaultValue="" className={experienceFieldClass}>
          <option value="">Open to suggestions</option>
          <option>Private rooms</option>
          <option>Twin sharing</option>
          <option>Triple / family rooms</option>
          <option>Other arrangement</option>
        </select>
      </label>
      <label className={experienceLabelClass}>
        Budget per person
        <select name="budget" defaultValue="" className={experienceFieldClass}>
          <option value="">Not decided</option>
          <option>Under ₹50,000</option>
          <option>₹50,000–₹1,00,000</option>
          <option>₹1,00,000–₹2,00,000</option>
          <option>Above ₹2,00,000</option>
        </select>
      </label>
      <label className={`${experienceLabelClass} sm:col-span-2`}>
        Additional message{" "}
        <span className="font-normal normal-case tracking-normal">(optional)</span>
        <textarea
          name="message"
          rows={3}
          className={experienceFieldClass}
          placeholder="Tell us what your group would like to plan"
        />
      </label>
    </DemoExperienceEnquiryForm>
  );
}
