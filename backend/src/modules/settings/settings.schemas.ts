import { z } from "zod";
import { MEDIA_KEY_PATTERN } from "../shared.schemas.js";

/** General settings are stored in a single Firestore document (`settings/general`). */
export const SETTINGS_DOCUMENT_ID = "general";

export const settingsIdSchema = z.literal(SETTINGS_DOCUMENT_ID);

// Contact and link rules mirror the enquiry/public schemas so the CRM, the API
// and the Website all agree on what a valid phone number, email or link is.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^[0-9+().\-\s]+$/;
const WEBSITE_PATTERN =
  /^(https?:\/\/)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?::\d{1,5})?(?:[/?#][^\s]*)?$/i;
const LINK_PATTERN = /^(?:\/[^\s]*|https?:\/\/[^\s]+)$/i;
const SOCIAL_URL_PATTERN = /^https?:\/\/[^\s]+$/i;

function phoneDigits(value: string): number {
  return value.replace(/\D/g, "").length;
}

/** Trimmed text with a maximum length; an empty string means "not set". */
function optionalText(max: number, label: string) {
  return z.string().trim().max(max, `${label} must be ${max} characters or fewer.`);
}

/** Required phone number, using the same rules as public enquiry phone fields. */
function requiredPhone(label: string) {
  return z
    .string({ error: `${label} is required.` })
    .trim()
    .min(6, `${label} must be at least 6 digits.`)
    .max(30, `${label} must be 30 characters or fewer.`)
    .regex(PHONE_PATTERN, `${label} can only contain digits, spaces and + - ( ).`)
    .refine((value) => phoneDigits(value) >= 6, {
      message: `${label} must contain at least 6 digits.`,
    });
}

/** Optional phone number: empty, or a phone-shaped value with at least 6 digits. */
function optionalPhone(label: string) {
  return z
    .string()
    .trim()
    .max(30, `${label} must be 30 characters or fewer.`)
    .refine((value) => value === "" || (PHONE_PATTERN.test(value) && phoneDigits(value) >= 6), {
      message: `${label} must be a phone number with at least 6 digits.`,
    });
}

/** A comma-separated list of phone numbers (`"8983269562, 8850796538"`). */
const otherPhonesSchema = z
  .string()
  .trim()
  .max(200, "Other phones must be 200 characters or fewer.")
  .refine(
    (value) =>
      value === "" ||
      value
        .split(",")
        .map((entry) => entry.trim())
        .every((entry) => PHONE_PATTERN.test(entry) && phoneDigits(entry) >= 6),
    { message: "Other phones must be phone numbers separated by commas." },
  );

function optionalUrl(label: string, max: number) {
  return z
    .string()
    .trim()
    .max(max, `${label} must be ${max} characters or fewer.`)
    .refine((value) => value === "" || SOCIAL_URL_PATTERN.test(value), {
      message: `${label} must start with http:// or https://.`,
    });
}

const businessFields = {
  name: z
    .string()
    .trim()
    .min(1, "Business name is required.")
    .max(120, "Business name must be 120 characters or fewer."),
  tagline: optionalText(160, "Tagline"),
  phone: requiredPhone("Business phone"),
  otherPhones: otherPhonesSchema,
  email: z
    .string()
    .trim()
    .min(1, "Business email is required.")
    .max(160, "Business email must be 160 characters or fewer.")
    .regex(EMAIL_PATTERN, "Business email must be a valid email address."),
  address: optionalText(300, "Address"),
  whatsapp: optionalPhone("WhatsApp number"),
  website: z
    .string()
    .trim()
    .max(200, "Business website must be 200 characters or fewer.")
    .refine((value) => value === "" || WEBSITE_PATTERN.test(value), {
      message: "Business website must be a domain like www.example.com or a full http(s) URL.",
    }),
};

const socialLinkSchema = z
  .object({
    label: z
      .string()
      .trim()
      .min(1, "Social link label is required.")
      .max(60, "Social link label must be 60 characters or fewer."),
    url: z
      .string()
      .trim()
      .min(1, "Social link URL is required.")
      .max(300, "Social link URL must be 300 characters or fewer.")
      .regex(SOCIAL_URL_PATTERN, "Social link URL must start with http:// or https://."),
  })
  .strict();

const socialFields = {
  instagram: optionalUrl("Instagram link", 300),
  facebook: optionalUrl("Facebook link", 300),
  youtube: optionalUrl("YouTube link", 300),
  other: z.array(socialLinkSchema).max(10, "At most 10 social links can be added."),
};

const seoFields = {
  title: optionalText(70, "SEO title"),
  description: optionalText(320, "SEO description"),
  image: z
    .string()
    .trim()
    .max(120, "SEO image must be 120 characters or fewer.")
    .refine((value) => value === "" || MEDIA_KEY_PATTERN.test(value), {
      message:
        "SEO image must be a media key using lowercase letters, numbers, hyphens and underscores.",
    }),
};

const websiteFields = {
  headerCtaLabel: z
    .string()
    .trim()
    .min(1, "Header CTA label is required.")
    .max(40, "Header CTA label must be 40 characters or fewer."),
  headerCtaLink: z
    .string()
    .trim()
    .min(1, "Header CTA link is required.")
    .max(200, "Header CTA link must be 200 characters or fewer.")
    .regex(LINK_PATTERN, "Header CTA link must start with / or http(s)://."),
  headerPhone: optionalPhone("Header phone"),
  footerDescription: optionalText(400, "Footer description"),
  footerCopyright: optionalText(200, "Footer copyright"),
  services: z
    .array(
      z
        .string()
        .trim()
        .min(1, "Service names can't be empty.")
        .max(80, "Each service must be 80 characters or fewer."),
    )
    .max(20, "At most 20 services can be listed."),
  popupEnabled: z.boolean(),
  popupDelaySeconds: z
    .number({ error: "Popup delay must be a number of seconds." })
    .int("Popup delay must be a whole number of seconds.")
    .min(0, "Popup delay can't be negative.")
    .max(120, "Popup delay must be 120 seconds or fewer."),
  popupHeading: optionalText(160, "Popup heading"),
  popupDescription: optionalText(600, "Popup description"),
};

const businessSchema = z.object(businessFields).strict();
const socialSchema = z.object(socialFields).strict();
const seoSchema = z.object(seoFields).strict();
const websiteSchema = z.object(websiteFields).strict();

/** Stored Firestore document shape for `settings/general`. */
export const settingsDocumentSchema = z
  .object({
    id: settingsIdSchema,
    business: businessSchema,
    social: socialSchema,
    seo: seoSchema,
    website: websiteSchema,
    createdAt: z.string().optional(),
    updatedAt: z.string().optional(),
  })
  .strict();

// PATCH groups: every field is optional and carries no default, so a patch only
// touches the properties the caller actually sent.
const updateBusinessSchema = businessSchema
  .partial()
  .strict()
  .refine((group) => Object.keys(group).length > 0, {
    message: "Provide at least one business field to update.",
  });

const updateSocialSchema = socialSchema
  .partial()
  .strict()
  .refine((group) => Object.keys(group).length > 0, {
    message: "Provide at least one social field to update.",
  });

const updateSeoSchema = seoSchema
  .partial()
  .strict()
  .refine((group) => Object.keys(group).length > 0, {
    message: "Provide at least one SEO field to update.",
  });

const updateWebsiteSchema = websiteSchema
  .partial()
  .strict()
  .refine((group) => Object.keys(group).length > 0, {
    message: "Provide at least one website field to update.",
  });

/** PATCH body: any subset of the four settings groups. */
export const updateSettingsSchema = z
  .object({
    business: updateBusinessSchema.optional(),
    social: updateSocialSchema.optional(),
    seo: updateSeoSchema.optional(),
    website: updateWebsiteSchema.optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "Provide at least one settings group to update.",
  });

export type SettingsBusiness = z.infer<typeof businessSchema>;
export type SettingsSocial = z.infer<typeof socialSchema>;
export type SettingsSeo = z.infer<typeof seoSchema>;
export type SettingsWebsite = z.infer<typeof websiteSchema>;

/** The four editable settings groups, without document metadata. */
export type SettingsGroups = {
  business: SettingsBusiness;
  social: SettingsSocial;
  seo: SettingsSeo;
  website: SettingsWebsite;
};

export type SettingsDocument = z.infer<typeof settingsDocumentSchema>;
export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;

/** Public website payload: the same groups, without admin-only metadata. */
export type PublicSettings = SettingsGroups;

/**
 * Starting values for the CRM and the Website. They mirror the CRM demo seed
 * (`CRM/src/lib/crm/seed.ts`) so both frontends show identical content.
 */
export function createDefaultSettings(): SettingsGroups {
  return {
    business: {
      name: "Dream Planet Travel Agency",
      tagline: "Travel for your soul",
      phone: "8390880831",
      otherPhones: "8983269562, 8850796538",
      email: "info@dreamplanettravel.in",
      address:
        "Unique Empire, Shop No. 16, Tirupati Nagar Phase No. 1, Virar West – 401303, Maharashtra",
      whatsapp: "918390880831",
      website: "www.dreamplanettravel.in",
    },
    social: { instagram: "", facebook: "", youtube: "", other: [] },
    seo: {
      title: "Dream Planet — Travel for your soul | Tours & Holidays",
      description:
        "Cinematic journeys to Kashmir, Maldives, Bali, Dubai, Kerala and more. Group tours, corporate travel and customised holidays.",
      image: "",
    },
    website: {
      headerCtaLabel: "Plan Your Trip",
      headerCtaLink: "/plan",
      headerPhone: "8390880831",
      footerDescription:
        "Domestic and international journeys, planned personally from Virar West — so you can simply travel.",
      footerCopyright: "© 2026 Dream Planet Travel Agency · www.dreamplanettravel.in",
      services: [
        "Domestic & International Tours",
        "Group Tours",
        "Corporate Tours",
        "Customized Holidays",
        "Flight & Travel Ticketing",
        "Forex",
      ],
      popupEnabled: true,
      popupDelaySeconds: 8,
      popupHeading: "A journey shaped around you.",
      popupDescription:
        "Tell us what inspires you, and we'll help turn the idea into a trip worth remembering.",
    },
  };
}

export const DEFAULT_SETTINGS: SettingsGroups = createDefaultSettings();
