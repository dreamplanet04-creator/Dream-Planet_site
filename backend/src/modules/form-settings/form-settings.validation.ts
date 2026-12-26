import type { ValidationIssue } from "../../http/validate.js";
import type { SubmitEnquiryInput } from "../enquiries/enquiries.schemas.js";
import type { FormField, FormSettingDocument } from "./form-settings.schemas.js";

/** Enquiry properties that live on the stored record instead of the `fields` list. */
const CORE_KEYS = new Set(["name", "phone", "email", "message"]);

const FORM_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function normalize(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function topLevelValue(input: SubmitEnquiryInput, key: string): string {
  if (key === "name") return input.name;
  if (key === "phone") return input.phone;
  if (key === "email") return input.email ?? "";
  if (key === "message") return input.message ?? "";
  return "";
}

function issuePath(field: FormField): string {
  return CORE_KEYS.has(field.key) ? field.key : `fields.${field.key}`;
}

/**
 * Configured questions that ask where the visitor wants to go (`destination`,
 * `Preferred destination`, the group form's `packageOrDestination`, ...).
 */
function isDestinationField(field: FormField): boolean {
  return /destination/i.test(field.key) || /destination/i.test(field.label);
}

/**
 * Maps an enquiry type onto the form document ID that configures it. Types
 * without a dedicated form (`Custom trip`, `Package enquiry`, `Contact`,
 * `Callback`) fall back to the `general` form in the service.
 */
export function formIdForEnquiryType(type: string): string | null {
  const candidate = type.trim().toLowerCase().replace(/\s+/g, "-");
  return FORM_ID_PATTERN.test(candidate) ? candidate : null;
}

/**
 * Checks a public website submission against the stored form configuration for
 * its enquiry type. The base enquiry schema always runs first, so this only adds
 * the form's own rules: configured required questions, select options, and
 * rejecting question/answer pairs that are not on the form.
 */
export function validateEnquiryAgainstForm(
  form: FormSettingDocument,
  input: SubmitEnquiryInput,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const submitted = input.fields ?? [];

  const byLabel = new Map<string, string>();
  for (const field of submitted) {
    const key = normalize(field.label);
    if (!byLabel.has(key)) byLabel.set(key, field.value);
  }

  // Submitted fields may identify a configured field by its label or its key.
  const configured = new Map<string, FormField>();
  for (const field of form.fields) {
    configured.set(normalize(field.label), field);
    configured.set(normalize(field.key), field);
  }

  const unknown = new Set<string>();
  for (const field of submitted) {
    if (configured.has(normalize(field.label))) continue;
    const label = field.label.trim();
    if (unknown.has(label)) continue;
    unknown.add(label);
    issues.push({
      path: "fields",
      message: `Field "${label}" is not part of the ${form.name} form.`,
    });
  }

  for (const field of form.fields) {
    const submittedValue =
      byLabel.get(normalize(field.label)) ?? byLabel.get(normalize(field.key)) ?? "";
    const coreValue = CORE_KEYS.has(field.key) ? topLevelValue(input, field.key).trim() : "";
    const value = (coreValue || submittedValue).trim();
    const customDestination = (input.customDestination ?? "").trim();

    // A destination typed in by the visitor answers the destination question even
    // when the configured select only lists fixed options, so it is never held to
    // the option list or reported as missing.
    if (customDestination.length > 0 && isDestinationField(field)) continue;

    if (field.required && value.length === 0) {
      issues.push({ path: issuePath(field), message: `${field.label} is required.` });
      continue;
    }
    if (field.kind === "select" && value.length > 0 && !field.options.includes(value)) {
      issues.push({
        path: issuePath(field),
        message: `Choose a valid option for ${field.label}.`,
      });
    }
  }

  return issues;
}
