import { ApiError } from "@/lib/api/client";
import { AUTH_REQUIRED_MESSAGE } from "@/lib/auth";
import type {
  ApiDepartureCity,
  ApiDestination,
  ApiEnquiryField,
  ApiEnquirySubmission,
  ApiEnquiryType,
  ApiFormField,
  ApiFormSetting,
  ApiPackage,
} from "@/lib/api/content";

/** Form the enquiry service falls back to for types without a dedicated one. */
export const GENERAL_FORM_ID = "general";

const FORM_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Enquiry properties the service stores on the record instead of the `fields` list. */
const CORE_KEYS = new Set(["name", "phone", "email", "message"]);

const MAX_FIELDS = 25;
const MAX_FIELD_VALUE = 1000;
const MAX_MESSAGE_LENGTH = 4000;

/** Select value of the `Other destination` option; never a listed destination name. */
export const OTHER_DESTINATION_VALUE = "__other__";

/** Longest manually entered destination the service accepts. */
export const CUSTOM_DESTINATION_MAX_LENGTH = 120;

/** Stored form document id for an enquiry type; mirrors the service's own helper. */
export function formIdForEnquiryType(type: string): string | null {
  const candidate = type.trim().toLowerCase().replace(/\s+/g, "-");
  return FORM_ID_PATTERN.test(candidate) ? candidate : null;
}

/** The stored form that configures an enquiry type, falling back to `general`. */
export function resolveFormSetting(forms: ApiFormSetting[], type: string): ApiFormSetting | null {
  const id = formIdForEnquiryType(type);
  return (
    forms.find((form) => form.id === id) ??
    forms.find((form) => form.id === GENERAL_FORM_ID) ??
    null
  );
}

/** Wording left over from the pre-launch preview forms; never shown on the live site. */
const PREVIEW_WORDING =
  /\b(?:demo|preview enquiry|not connected|not sent or saved|does not submit|not submit)\b/i;

/** Stored wording when it reads as live copy, the Website's own copy otherwise. */
export function configuredCopy(stored: string | undefined, fallback: string): string {
  const text = (stored ?? "").trim();
  if (!text) return fallback;
  if (!PREVIEW_WORDING.test(text)) return text;
  const kept = text
    .split(/(?<=[.!?])\s+/)
    .filter((sentence) => !PREVIEW_WORDING.test(sentence))
    .join(" ")
    .trim();
  return kept || fallback;
}

export type FormValues = Record<string, string[]>;

/** Reads a submitted form's controls, trimmed, keeping every value of a repeated name. */
export function readFormValues(form: HTMLFormElement): FormValues {
  const values: FormValues = {};
  new FormData(form).forEach((raw, name) => {
    const value = typeof raw === "string" ? raw.trim() : "";
    (values[name] ??= []).push(value);
  });
  return values;
}

function single(values: FormValues, name: string): string {
  return values[name]?.find((value) => value !== "") ?? "";
}

function multiple(values: FormValues, name: string): string[] {
  return (values[name] ?? []).filter((value) => value !== "");
}

/** Whether the visitor picked the `Other destination` option on the form. */
export function otherDestinationSelected(values: FormValues): boolean {
  return (
    single(values, "destination") === OTHER_DESTINATION_VALUE ||
    single(values, "packageOrDestination") === OTHER_DESTINATION_VALUE
  );
}

/**
 * Visitor-facing problem with a manually entered destination, or an empty
 * string when nothing needs fixing. Only applies while `Other destination` is
 * selected; the text is trimmed so whitespace-only input is rejected.
 */
export function customDestinationProblem(values: FormValues): string {
  if (!otherDestinationSelected(values)) return "";
  const custom = single(values, "customDestination").trim();
  if (!custom) return "Please enter your destination.";
  if (custom.length > CUSTOM_DESTINATION_MAX_LENGTH) {
    return `Destination must be ${CUSTOM_DESTINATION_MAX_LENGTH} characters or fewer.`;
  }
  return "";
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** `2026-12` becomes `December 2026`; anything else is kept as typed. */
export function formatMonth(value: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(value);
  if (!match) return value;
  const month = MONTH_NAMES[Number(match[2]) - 1];
  return month ? `${month} ${match[1]}` : value;
}

/** Fields filled by `<input type="month">`, which browsers submit as `YYYY-MM`. */
const MONTH_INPUTS = new Set(["dates", "travelMonth"]);

export type EnquiryContext = {
  /** Stored configuration for the form; `null` keeps every answer in the message. */
  form: ApiFormSetting | null;
  destinations?: ApiDestination[] | undefined;
  departureCities?: ApiDepartureCity[] | undefined;
  packages?: ApiPackage[] | undefined;
  /** Journey the enquiry was sent from, on a package page. */
  packageId?: string | undefined;
  destinationId?: string | undefined;
};

type FieldRule = {
  /** Control name in the Website form; also the stored field key. */
  name: string;
  /** Website question text, used when the stored form cannot take the answer. */
  label: string;
  /** Reference the service stores on the record instead of the `fields` list. */
  reference?: "destination" | "departureCity" | "packageOrDestination";
};

type FormRules = {
  fields: FieldRule[];
  /** Inputs the stored form has no question for, e.g. the adventure interest checkboxes. */
  extras?: { name: string; label: string }[];
};

/** How each Website enquiry form maps onto its stored form and the enquiry record. */
export const ENQUIRY_RULES: Record<ApiEnquiryType, FormRules> = {
  "Custom trip": {
    fields: [
      { name: "destination", label: "Destination", reference: "destination" },
      { name: "dates", label: "Preferred dates" },
      { name: "travellers", label: "Travellers" },
      { name: "budget", label: "Budget per person" },
    ],
  },
  "Package enquiry": {
    fields: [
      { name: "dates", label: "Preferred dates" },
      { name: "travellers", label: "Travellers" },
    ],
  },
  Contact: {
    fields: [{ name: "destination", label: "Destination", reference: "destination" }],
  },
  Callback: { fields: [] },
  Corporate: {
    fields: [
      { name: "company", label: "Company name" },
      { name: "eventType", label: "Event type" },
      { name: "destination", label: "Destination", reference: "destination" },
      { name: "travelMonth", label: "Travel month" },
      { name: "delegates", label: "Number of delegates" },
      { name: "duration", label: "Duration (days)" },
      { name: "budget", label: "Budget range" },
      { name: "logistics", label: "Venue / logistics requirements" },
    ],
  },
  Honeymoon: {
    fields: [
      { name: "destination", label: "Preferred destination", reference: "destination" },
      { name: "travelMonth", label: "Travel month" },
      { name: "duration", label: "Trip duration" },
      { name: "budget", label: "Approximate budget per person" },
      { name: "travellers", label: "Number of travellers" },
      { name: "occasion", label: "Occasion" },
      { name: "roomPreference", label: "Room preference" },
      { name: "specialRequests", label: "Special requests" },
    ],
  },
  Family: {
    fields: [
      { name: "destination", label: "Destination", reference: "destination" },
      { name: "travelMonth", label: "Travel month" },
      { name: "duration", label: "Duration" },
      { name: "adults", label: "Number of adults" },
      { name: "children", label: "Number of children" },
      { name: "childrenAges", label: "Children's ages" },
      { name: "departureCity", label: "Departure city", reference: "departureCity" },
      { name: "budget", label: "Approximate budget per person" },
      { name: "specialRequirements", label: "Special requirements" },
    ],
  },
  Adventure: {
    fields: [
      { name: "destination", label: "Preferred destination", reference: "destination" },
      { name: "travelMonth", label: "Travel month" },
      { name: "duration", label: "Duration" },
      { name: "travellers", label: "Number of travellers" },
      { name: "difficultyPreference", label: "Experience / difficulty preference" },
      { name: "departureCity", label: "Departure city", reference: "departureCity" },
      { name: "budget", label: "Approximate budget per person" },
      { name: "specialRequirements", label: "Special requirements" },
    ],
    extras: [{ name: "activities", label: "Adventure activities / interests" }],
  },
  Group: {
    fields: [
      {
        name: "packageOrDestination",
        label: "Selected package / destination",
        reference: "packageOrDestination",
      },
      { name: "groupType", label: "Group type" },
      { name: "travellers", label: "Number of travellers" },
      { name: "travelMonth", label: "Preferred travel month" },
      { name: "departureCity", label: "Departure city", reference: "departureCity" },
      { name: "roomSharing", label: "Room-sharing preference" },
      { name: "budget", label: "Budget per person" },
    ],
  },
  Luxury: {
    fields: [
      { name: "destination", label: "Preferred destination", reference: "destination" },
      { name: "travelMonth", label: "Travel month" },
      { name: "duration", label: "Duration" },
      { name: "travellers", label: "Number of travellers" },
      { name: "travelStyle", label: "Preferred luxury travel style" },
      { name: "accommodation", label: "Accommodation preference" },
      { name: "budget", label: "Approximate budget per person" },
      { name: "specialRequests", label: "Special requests" },
    ],
  },
};

export type BuiltEnquiry = {
  /** Payload for `POST /api/enquiries`, or `null` when a stored question cannot be answered. */
  submission: ApiEnquirySubmission | null;
  /** Questions the stored form requires that this Website form cannot answer. */
  problems: string[];
};

function destinationName(context: EnquiryContext, slug: string | undefined): string | undefined {
  if (!slug) return undefined;
  return context.destinations?.find((item) => item.slug === slug)?.name;
}

function firstOption(candidates: (string | undefined)[], options: string[]): string | undefined {
  const usable = candidates.filter((item): item is string => !!item);
  return usable.find((item) => options.includes(item)) ?? usable[0];
}

/**
 * Stored options that read as "no specific choice" (`Not decided`, `Open to
 * recommendations`, `To be discussed`, ...). When a stored select has no option
 * for the visitor's answer, one of these keeps the question answerable.
 */
const OPEN_OPTION = /\b(?:open to|recommend\w*|not decided|to be discussed|other)\b/i;

function openOption(options: string[]): string | undefined {
  return options.find((option) => OPEN_OPTION.test(option));
}

type ReferenceChoice = {
  value: string;
  note: string;
  packageId?: string;
  destinationId?: string;
};

/** Resolves the group form's combined package/destination select into a label and a reference. */
function resolvePackageOrDestination(
  raw: string,
  context: EnquiryContext,
  stored: ApiFormField | undefined,
): ReferenceChoice {
  const separator = raw.indexOf(":");
  const kind = separator === -1 ? "" : raw.slice(0, separator);
  const slug = separator === -1 ? raw : raw.slice(separator + 1);
  const options = stored?.options ?? [];

  if (kind === "package") {
    const travelPackage = context.packages?.find((item) => item.slug === slug);
    const destination = destinationName(context, travelPackage?.destination);
    const value = firstOption([destination, travelPackage?.title, slug], options);
    return {
      packageId: slug,
      value: value ?? destination ?? travelPackage?.title ?? slug,
      note: `Selected package: ${travelPackage?.title ?? slug}`,
    };
  }
  if (kind === "destination") {
    const name = destinationName(context, slug);
    const value = firstOption([name, slug], options);
    return {
      destinationId: slug,
      value: value ?? name ?? slug,
      note: `Selected destination: ${name ?? slug}`,
    };
  }
  return { value: raw, note: "" };
}

/**
 * Turns a submitted Website form into an enquiry the service can accept. Answers
 * are only sent as `fields` when the stored form has a matching question that
 * accepts the value; anything else is kept in the message for the planner, and a
 * required stored question that cannot be answered blocks the submission.
 */
export function buildEnquiry(
  type: ApiEnquiryType,
  values: FormValues,
  context: EnquiryContext,
): BuiltEnquiry {
  const rules = ENQUIRY_RULES[type];
  const fields: ApiEnquiryField[] = [];
  const notes: string[] = [];
  const problems: string[] = [];
  const handled = new Set<string>();

  const submission: ApiEnquirySubmission = {
    type,
    name: single(values, "name"),
    phone: single(values, "phone"),
  };
  const email = single(values, "email");
  if (email) submission.email = email;

  /** Manual destination text, sent as `customDestination` instead of a destination slug. */
  const customDestination = single(values, "customDestination").trim();
  const recordCustomDestination = (): void => {
    if (!customDestination) {
      problems.push("Please enter your destination.");
      return;
    }
    if (customDestination.length > CUSTOM_DESTINATION_MAX_LENGTH) {
      problems.push(`Destination must be ${CUSTOM_DESTINATION_MAX_LENGTH} characters or fewer.`);
      return;
    }
    submission.customDestination = customDestination;
  };

  const configured = new Map<string, ApiFormField>();
  for (const field of context.form?.fields ?? []) {
    configured.set(field.key.trim().toLowerCase(), field);
  }

  for (const rule of rules.fields) {
    const raw = single(values, rule.name);
    if (!raw) continue;
    const stored = configured.get(rule.name.toLowerCase());

    let value = MONTH_INPUTS.has(rule.name) ? formatMonth(raw) : raw;
    if (rule.reference === "packageOrDestination") {
      if (raw === OTHER_DESTINATION_VALUE) {
        // The manually entered destination is stored on the record, so it is not
        // matched to a destination slug or held to a stored select's options.
        if (stored) handled.add(stored.key);
        recordCustomDestination();
        continue;
      }
      const choice = resolvePackageOrDestination(raw, context, stored);
      value = choice.value;
      if (choice.packageId) submission.packageId = choice.packageId;
      if (choice.destinationId) submission.destinationId = choice.destinationId;
      if (choice.note) notes.push(choice.note);
    }
    if (rule.reference === "destination") {
      if (raw === OTHER_DESTINATION_VALUE) {
        if (stored) handled.add(stored.key);
        recordCustomDestination();
        continue;
      }
      const destination = context.destinations?.find((item) => item.name === raw);
      if (destination) submission.destinationId = destination.slug;
    }
    if (rule.reference === "departureCity") {
      const city = context.departureCities?.find((item) => item.name === raw);
      if (city) submission.departureCityId = city.slug;
    }

    if (!stored) {
      // The stored form has no such question, so the planner gets the answer in the message.
      notes.push(`${rule.label}: ${value}`);
      continue;
    }
    handled.add(stored.key);
    if (stored.kind === "select" && !stored.options.includes(value)) {
      // The visitor's answer is not one of the stored options. An "open" option
      // keeps the question answerable and the real answer travels in the message.
      const open = stored.required ? openOption(stored.options) : undefined;
      if (open) {
        notes.push(`${stored.label}: ${value}`);
        fields.push({ label: stored.label, value: open.slice(0, MAX_FIELD_VALUE) });
      } else if (stored.required) {
        const options = stored.options.join(", ") || "no option";
        problems.push(`${stored.label} only accepts ${options} on our form.`);
      } else {
        notes.push(`${stored.label}: ${value}`);
      }
      continue;
    }
    fields.push({ label: stored.label, value: value.slice(0, MAX_FIELD_VALUE) });
  }

  for (const extra of rules.extras ?? []) {
    const answers = multiple(values, extra.name);
    if (answers.length === 0) continue;
    const joined = answers.join(", ");
    const stored = configured.get(extra.name.toLowerCase());
    if (stored && stored.kind !== "select") {
      handled.add(stored.key);
      fields.push({ label: stored.label, value: joined.slice(0, MAX_FIELD_VALUE) });
      continue;
    }
    notes.push(`${stored?.label ?? extra.label}: ${joined}`);
  }

  for (const field of context.form?.fields ?? []) {
    if (!field.required || CORE_KEYS.has(field.key) || handled.has(field.key)) continue;
    problems.push(`${field.label} is required.`);
  }

  if (context.packageId && !submission.packageId) submission.packageId = context.packageId;
  if (context.destinationId && !submission.destinationId && !submission.customDestination) {
    submission.destinationId = context.destinationId;
  }

  const message = [single(values, "message"), ...notes]
    .filter(Boolean)
    .join("\n")
    .slice(0, MAX_MESSAGE_LENGTH);
  if (message) submission.message = message;
  if (fields.length > 0) submission.fields = fields.slice(0, MAX_FIELDS);

  return { submission: problems.length > 0 ? null : submission, problems };
}

function validationMessages(details: unknown): string[] {
  if (!Array.isArray(details)) return [];
  const messages: string[] = [];
  for (const issue of details) {
    if (!issue || typeof issue !== "object") continue;
    const message = (issue as { message?: unknown }).message;
    if (typeof message === "string" && message.trim() && !messages.includes(message)) {
      messages.push(message.trim());
    }
  }
  return messages;
}

/** Visitor-facing wording for a failed enquiry submission. */
export function enquiryErrorMessage(error: unknown): string {
  const generic = "We couldn't send your enquiry. Please try again, or call or WhatsApp us.";
  if (!(error instanceof ApiError)) return generic;
  if (error.status === 401 || error.code === "UNAUTHENTICATED") {
    return AUTH_REQUIRED_MESSAGE;
  }
  if (error.code === "RATE_LIMITED" || error.status === 429) {
    const details = error.details as { retryAfterSeconds?: unknown } | undefined;
    const seconds = typeof details?.retryAfterSeconds === "number" ? details.retryAfterSeconds : 0;
    const wait =
      seconds > 0 ? `in about ${Math.max(1, Math.ceil(seconds / 60))} minute(s)` : "shortly";
    return `You've sent us several enquiries already. Please try again ${wait}, or call or WhatsApp us.`;
  }
  if (error.status === 0 || error.code === "NETWORK_ERROR") {
    return "We couldn't reach our server. Check your connection and try again — your answers are still here.";
  }
  if (error.code === "VALIDATION_ERROR" || error.status === 400) {
    const messages = validationMessages(error.details);
    return messages.length > 0 ? messages.join(" ") : error.message || generic;
  }
  if (error.status >= 500) {
    return "Our enquiry service is briefly unavailable. Please try again in a few minutes, or call or WhatsApp us.";
  }
  return error.message || generic;
}
