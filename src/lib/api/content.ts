import { apiGet, apiPostAuthenticated, apiPostBinaryAuthenticated, ApiError } from "./client";
import type { Category, DepartureCity, Pkg } from "@/lib/data";

export type ApiDestination = {
  slug: string;
  name: string;
  region: "domestic" | "international";
  country: string;
  image: string;
  mood: string;
  blurb: string;
  bestTime: string;
  itineraryPdf?: string | null;
  published?: boolean;
  createdAt?: string;
  updatedAt?: string;
};

export type ApiMedia = {
  key: string;
  objectKey: string;
  url: string | null;
  sourcePath?: string;
  published?: boolean;
  kind?: "image" | "pdf";
  contentType?: string;
};

export type ApiPackage = Pkg & {
  published?: boolean;
  createdAt?: string;
  updatedAt?: string;
};

export type ApiDepartureCity = Omit<DepartureCity, "image"> & {
  image?: string;
  published?: boolean;
  createdAt?: string;
  updatedAt?: string;
};

export type ApiReview = {
  id: string;
  name: string;
  rating: number;
  title: string;
  text: string;
  destinationId: string;
  /** Manually entered destination; absent on reviews stored before it existed. */
  customDestination?: string;
  images: string[];
  status: "pending" | "published" | "rejected";
  featured: boolean;
  createdAt: string;
};

export type ApiPublicSettings = {
  business: {
    name: string;
    tagline: string;
    phone: string;
    otherPhones: string;
    email: string;
    address: string;
    whatsapp: string;
    website: string;
  };
  social: {
    instagram: string;
    facebook: string;
    youtube: string;
    other: { label: string; url: string }[];
  };
  seo: {
    title: string;
    description: string;
    image: string;
  };
  website: {
    headerCtaLabel: string;
    headerCtaLink: string;
    headerPhone: string;
    footerDescription: string;
    footerCopyright: string;
    services: string[];
    popupEnabled: boolean;
    popupDelaySeconds: number;
    popupHeading: string;
    popupDescription: string;
  };
};

export type PackageFilters = {
  destination?: string;
  category?: Category;
};

export type ResolvedMedia = ApiMedia & { resolvedUrl: string };
export type MediaMap = Readonly<Record<string, ResolvedMedia>>;

export function getMedia(signal?: AbortSignal): Promise<ApiMedia[]> {
  return apiGet<ApiMedia[]>("/media", signal);
}

export function getDestinations(signal?: AbortSignal): Promise<ApiDestination[]> {
  return apiGet<ApiDestination[]>("/destinations", signal);
}

export function getDestination(slug: string, signal?: AbortSignal): Promise<ApiDestination> {
  return apiGet<ApiDestination>(`/destinations/${encodeURIComponent(slug)}`, signal);
}

export function getPackages(
  filters: PackageFilters = {},
  signal?: AbortSignal,
): Promise<ApiPackage[]> {
  const params = new URLSearchParams();
  if (filters.destination) params.set("destination", filters.destination);
  if (filters.category) params.set("category", filters.category);
  const search = params.toString();
  const query = search ? `?${search}` : "";
  return apiGet<ApiPackage[]>(`/packages${query}`, signal);
}

export function getPackage(slug: string, signal?: AbortSignal): Promise<ApiPackage> {
  return apiGet<ApiPackage>(`/packages/${encodeURIComponent(slug)}`, signal);
}

export function getDepartureCities(signal?: AbortSignal): Promise<ApiDepartureCity[]> {
  return apiGet<ApiDepartureCity[]>("/departure-cities", signal);
}

export function getDepartureCity(slug: string, signal?: AbortSignal): Promise<ApiDepartureCity> {
  return apiGet<ApiDepartureCity>(`/departure-cities/${encodeURIComponent(slug)}`, signal);
}

function isApiReview(value: unknown): value is ApiReview {
  if (!isRecord(value)) return false;
  const customDestination = value["customDestination"];
  return (
    typeof value["id"] === "string" &&
    typeof value["name"] === "string" &&
    Number.isInteger(value["rating"]) &&
    Number(value["rating"]) >= 1 &&
    Number(value["rating"]) <= 5 &&
    typeof value["title"] === "string" &&
    typeof value["text"] === "string" &&
    typeof value["destinationId"] === "string" &&
    (customDestination === undefined || typeof customDestination === "string") &&
    isStringArray(value["images"]) &&
    (value["status"] === "pending" ||
      value["status"] === "published" ||
      value["status"] === "rejected") &&
    typeof value["featured"] === "boolean" &&
    typeof value["createdAt"] === "string" &&
    !Number.isNaN(Date.parse(value["createdAt"]))
  );
}

export async function getReviews(signal?: AbortSignal): Promise<ApiReview[]> {
  const data = await apiGet<unknown>("/reviews", signal);
  if (!Array.isArray(data) || !data.every(isApiReview)) {
    throw new ApiError("The service returned invalid public reviews.", 0, "INVALID_RESPONSE");
  }
  return data.filter((review) => review.status === "published");
}

/** Media key of an uploaded review photo; mirrors the service's `MEDIA_KEY_PATTERN`. */
const MEDIA_KEY_PATTERN = /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/;

export type ApiReviewSubmission = {
  name: string;
  rating: number;
  title: string;
  text: string;
  /** Listed destination slug, omitted when `customDestination` is supplied. */
  destinationId?: string;
  /** Trip destination typed in by the traveller when it isn't one of the listed ones. */
  customDestination?: string;
  images?: string[];
};

export type ApiReviewReceipt = {
  id: string;
  status: "pending";
  createdAt: string;
};

export type ApiReviewImageReceipt = {
  key: string;
  url: string | null;
};

function isReviewReceipt(value: unknown): value is ApiReviewReceipt {
  return (
    isRecord(value) &&
    typeof value["id"] === "string" &&
    value["status"] === "pending" &&
    typeof value["createdAt"] === "string" &&
    !Number.isNaN(Date.parse(value["createdAt"]))
  );
}

function isReviewImageReceipt(value: unknown): value is ApiReviewImageReceipt {
  return (
    isRecord(value) &&
    typeof value["key"] === "string" &&
    MEDIA_KEY_PATTERN.test(value["key"]) &&
    (value["url"] === null || typeof value["url"] === "string")
  );
}

/**
 * Submits a visitor review. The service stores it as `pending` for moderation and
 * answers with a receipt only, so a review becomes public after the CRM approves it.
 */
export async function submitReview(
  submission: ApiReviewSubmission,
  signal?: AbortSignal,
): Promise<ApiReviewReceipt> {
  const data = await apiPostAuthenticated<unknown>("/reviews", submission, signal);
  if (!isReviewReceipt(data)) {
    throw new ApiError("The service returned an invalid review receipt.", 0, "INVALID_RESPONSE");
  }
  return data;
}

/** Uploads one review photo to Cloudflare R2 through the API and returns its media key. */
export async function uploadReviewImage(
  photo: Blob,
  filename: string,
  signal?: AbortSignal,
): Promise<ApiReviewImageReceipt> {
  const query = new URLSearchParams({ filename }).toString();
  const data = await apiPostBinaryAuthenticated<unknown>(
    `/reviews/images?${query}`,
    photo,
    photo.type || "image/jpeg",
    signal,
  );
  if (!isReviewImageReceipt(data)) {
    throw new ApiError("The service returned an invalid review photo.", 0, "INVALID_RESPONSE");
  }
  return data;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isPublicSettings(value: unknown): value is ApiPublicSettings {
  if (!isRecord(value)) return false;
  const { business, social, seo, website } = value;
  if (!isRecord(business) || !isRecord(social) || !isRecord(seo) || !isRecord(website)) {
    return false;
  }

  const businessFields = [
    "name",
    "tagline",
    "phone",
    "otherPhones",
    "email",
    "address",
    "whatsapp",
    "website",
  ] as const;
  const socialFields = ["instagram", "facebook", "youtube"] as const;
  const seoFields = ["title", "description", "image"] as const;
  const websiteFields = [
    "headerCtaLabel",
    "headerCtaLink",
    "headerPhone",
    "footerDescription",
    "footerCopyright",
    "popupHeading",
    "popupDescription",
  ] as const;

  return (
    businessFields.every((field) => typeof business[field] === "string") &&
    socialFields.every((field) => typeof social[field] === "string") &&
    Array.isArray(social["other"]) &&
    social["other"].every(
      (link) =>
        isRecord(link) && typeof link["label"] === "string" && typeof link["url"] === "string",
    ) &&
    seoFields.every((field) => typeof seo[field] === "string") &&
    websiteFields.every((field) => typeof website[field] === "string") &&
    isStringArray(website["services"]) &&
    typeof website["popupEnabled"] === "boolean" &&
    typeof website["popupDelaySeconds"] === "number"
  );
}

export async function getPublicSettings(signal?: AbortSignal): Promise<ApiPublicSettings> {
  const data = await apiGet<unknown>("/settings", signal);
  if (!isPublicSettings(data)) {
    throw new ApiError("The service returned invalid public settings.", 0, "INVALID_RESPONSE");
  }
  return data;
}

export type ApiFormField = {
  key: string;
  label: string;
  kind: "input" | "select" | "textarea";
  placeholder: string;
  help: string;
  required: boolean;
  options: string[];
};

export type ApiFormSetting = {
  id: string;
  name: string;
  usedOn: string;
  heading: string;
  description: string;
  fields: ApiFormField[];
  submitLabel: string;
  successMessage: string;
  popupEnabled: boolean;
  popupHeading: string;
  popupDescription: string;
};

export type ApiEnquiryType =
  | "Custom trip"
  | "Package enquiry"
  | "Contact"
  | "Callback"
  | "Corporate"
  | "Honeymoon"
  | "Family"
  | "Adventure"
  | "Group"
  | "Luxury";

export type ApiEnquiryField = { label: string; value: string };

export type ApiEnquirySubmission = {
  type: ApiEnquiryType;
  name: string;
  phone: string;
  email?: string;
  destinationId?: string;
  /** Destination typed in by the visitor when it is not one of the listed destinations. */
  customDestination?: string;
  packageId?: string;
  departureCityId?: string;
  message?: string;
  fields?: ApiEnquiryField[];
};

export type ApiEnquiryReceipt = {
  id: string;
  submittedAt: string;
};

function formText(value: Record<string, unknown>, key: string): string {
  const text = value[key];
  return typeof text === "string" ? text : "";
}

function mapFormField(value: unknown): ApiFormField | null {
  if (!isRecord(value)) return null;
  const { key, label, kind } = value;
  if (typeof key !== "string" || typeof label !== "string") return null;
  if (kind !== "input" && kind !== "select" && kind !== "textarea") return null;
  return {
    key,
    label,
    kind,
    placeholder: formText(value, "placeholder"),
    help: formText(value, "help"),
    required: value["required"] === true,
    options: isStringArray(value["options"]) ? value["options"] : [],
  };
}

function mapFormSetting(value: unknown): ApiFormSetting | null {
  if (!isRecord(value)) return null;
  const { id, name, fields } = value;
  if (typeof id !== "string" || typeof name !== "string" || !Array.isArray(fields)) return null;
  const mapped = fields.map(mapFormField);
  if (mapped.some((field) => field === null)) return null;
  return {
    id,
    name,
    usedOn: formText(value, "usedOn"),
    heading: formText(value, "heading"),
    description: formText(value, "description"),
    fields: mapped as ApiFormField[],
    submitLabel: formText(value, "submitLabel"),
    successMessage: formText(value, "successMessage"),
    popupEnabled: value["popupEnabled"] !== false,
    popupHeading: formText(value, "popupHeading"),
    popupDescription: formText(value, "popupDescription"),
  };
}

/** Enquiry forms configured in the CRM, in the order the service returns them. */
export async function getFormSettings(signal?: AbortSignal): Promise<ApiFormSetting[]> {
  const data = await apiGet<unknown>("/form-settings", signal);
  const forms = Array.isArray(data) ? data.map(mapFormSetting) : null;
  if (!forms || forms.some((form) => form === null)) {
    throw new ApiError(
      "The service returned invalid enquiry form settings.",
      0,
      "INVALID_RESPONSE",
    );
  }
  return forms as ApiFormSetting[];
}

function isEnquiryReceipt(value: unknown): value is ApiEnquiryReceipt {
  return (
    isRecord(value) &&
    typeof value["id"] === "string" &&
    typeof value["submittedAt"] === "string" &&
    !Number.isNaN(Date.parse(value["submittedAt"]))
  );
}

/** Submits a visitor enquiry; the service validates it against its configured form. */
export async function submitEnquiry(
  submission: ApiEnquirySubmission,
  signal?: AbortSignal,
): Promise<ApiEnquiryReceipt> {
  const data = await apiPostAuthenticated<unknown>("/enquiries", submission, signal);
  if (!isEnquiryReceipt(data)) {
    throw new ApiError("The service returned an invalid enquiry receipt.", 0, "INVALID_RESPONSE");
  }
  return data;
}
