import { useState } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import type { ApiDestination } from "@/lib/api/content";
import { DestinationQueryNotice } from "@/components/site/DestinationQueryNotice";
import { CUSTOM_DESTINATION_MAX_LENGTH, OTHER_DESTINATION_VALUE } from "@/lib/enquiry-forms";

/**
 * Destination picker shared by the Website enquiry forms: the published
 * destinations plus an `Other destination` option that reveals a free-text field
 * (`customDestination`). The manual value is only sent while `Other destination`
 * is selected and is cleared when the visitor switches back to a listed one.
 */
export function DestinationSelect({
  query,
  label,
  labelClassName,
  labelTextClassName,
  selectClassName,
  noticeClassName = "mt-2",
  placeholderOption = { label: "Choose a destination", disabled: true },
  defaultValue = "",
  required = false,
  name = "destination",
  extraOptions = [],
  valueMode = "name",
}: {
  query: UseQueryResult<ApiDestination[], Error>;
  label: string;
  labelClassName?: string;
  /** Styles the question text on its own, for labels that span it separately. */
  labelTextClassName?: string;
  selectClassName: string;
  noticeClassName?: string;
  /** Leading "no choice" option; `value` is always an empty string. */
  placeholderOption?: { label: string; disabled?: boolean };
  defaultValue?: string;
  required?: boolean;
  /** Select control name; also matches the Website form rule that reads it. */
  name?: string;
  /** Options always offered after the published destinations. */
  extraOptions?: string[];
  /** Whether each listed option's value is the destination name or its slug. */
  valueMode?: "name" | "slug";
}) {
  const destinations = query.data ?? [];
  const [selected, setSelected] = useState(defaultValue);
  const [customDestination, setCustomDestination] = useState("");
  const otherSelected = selected === OTHER_DESTINATION_VALUE;
  const optionValue = (destination: ApiDestination) =>
    valueMode === "slug" ? destination.slug : destination.name;
  const defaultValueListed =
    defaultValue === "" ||
    defaultValue === OTHER_DESTINATION_VALUE ||
    destinations.some((destination) => optionValue(destination) === defaultValue) ||
    extraOptions.includes(defaultValue);
  const labelText = (text: string) =>
    labelTextClassName ? <span className={labelTextClassName}>{text}</span> : text;

  return (
    <>
      <label className={labelClassName}>
        {labelText(label)}
        <select
          name={name}
          className={selectClassName}
          value={selected}
          onChange={(event) => {
            const next = event.target.value;
            setSelected(next);
            if (next !== OTHER_DESTINATION_VALUE) setCustomDestination("");
          }}
          required={required}
        >
          <option value="" disabled={placeholderOption.disabled ?? true}>
            {placeholderOption.label}
          </option>
          {query.isPending && <option disabled>Loading published destinations…</option>}
          {query.isError && <option disabled>Destinations unavailable</option>}
          {destinations.map((destination) => (
            <option key={destination.slug} value={optionValue(destination)}>
              {destination.name}
            </option>
          ))}
          {extraOptions.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
          {valueMode === "name" && !defaultValueListed && (
            <option value={defaultValue}>{defaultValue}</option>
          )}
          <option value={OTHER_DESTINATION_VALUE}>Other destination</option>
        </select>
        <DestinationQueryNotice query={query} className={noticeClassName} />
      </label>
      {otherSelected ? (
        <label className={labelClassName}>
          {labelText("Enter your destination")}
          <input
            name="customDestination"
            value={customDestination}
            onChange={(event) => setCustomDestination(event.target.value)}
            className={selectClassName}
            placeholder="e.g. Japan, Singapore, Vietnam"
            maxLength={CUSTOM_DESTINATION_MAX_LENGTH}
            autoComplete="off"
            required
            pattern=".*\S.*"
            title="Enter your destination."
          />
        </label>
      ) : null}
    </>
  );
}
