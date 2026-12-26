import type { Firestore } from "firebase-admin/firestore";
import { ApiError } from "../../http/api-error.js";
import type { ValidationIssue } from "../../http/validate.js";
import { COLLECTIONS } from "../../services/collections.js";
import { createCollectionStore } from "../../services/firestore.service.js";
import {
  createReferenceService,
  type ReferenceService,
} from "../../services/references.service.js";
import {
  SETTINGS_DOCUMENT_ID,
  createDefaultSettings,
  settingsDocumentSchema,
  type PublicSettings,
  type SettingsDocument,
  type SettingsGroups,
  type UpdateSettingsInput,
} from "./settings.schemas.js";

/** Drops `undefined` values so a sparse patch never blanks a stored field. */
function definedOnly<T extends object>(patch: Partial<T> | undefined): Partial<T> {
  if (!patch) return {};
  const entries = Object.entries(patch).filter(([, value]) => value !== undefined);
  return Object.fromEntries(entries) as Partial<T>;
}

/** Applies a per-group patch on top of the stored document, keeping every unset field. */
function mergeSettings(base: SettingsGroups, patch: UpdateSettingsInput): SettingsGroups {
  return {
    business: { ...base.business, ...definedOnly(patch.business) },
    social: { ...base.social, ...definedOnly(patch.social) },
    seo: { ...base.seo, ...definedOnly(patch.seo) },
    website: { ...base.website, ...definedOnly(patch.website) },
  };
}

/** Explicit public projection: the Website never receives document IDs or timestamps. */
function toPublicSettings(doc: SettingsDocument): PublicSettings {
  return {
    business: {
      name: doc.business.name,
      tagline: doc.business.tagline,
      phone: doc.business.phone,
      otherPhones: doc.business.otherPhones,
      email: doc.business.email,
      address: doc.business.address,
      whatsapp: doc.business.whatsapp,
      website: doc.business.website,
    },
    social: {
      instagram: doc.social.instagram,
      facebook: doc.social.facebook,
      youtube: doc.social.youtube,
      other: doc.social.other.map((link) => ({ label: link.label, url: link.url })),
    },
    seo: { title: doc.seo.title, description: doc.seo.description, image: doc.seo.image },
    website: {
      headerCtaLabel: doc.website.headerCtaLabel,
      headerCtaLink: doc.website.headerCtaLink,
      headerPhone: doc.website.headerPhone,
      footerDescription: doc.website.footerDescription,
      footerCopyright: doc.website.footerCopyright,
      services: [...doc.website.services],
      popupEnabled: doc.website.popupEnabled,
      popupDelaySeconds: doc.website.popupDelaySeconds,
      popupHeading: doc.website.popupHeading,
      popupDescription: doc.website.popupDescription,
    },
  };
}

export function createSettingsService(
  db: Firestore,
  references: ReferenceService = createReferenceService(db),
) {
  const store = createCollectionStore({
    db,
    collectionName: COLLECTIONS.settings,
    schema: settingsDocumentSchema,
  });

  /** A fresh copy of the defaults, without document metadata. */
  function defaultDocument(): SettingsDocument {
    return { id: SETTINGS_DOCUMENT_ID, ...createDefaultSettings() };
  }

  /** The stored settings document, or the defaults when nothing has been saved yet. */
  async function getSettings(): Promise<SettingsDocument> {
    return (await store.get(SETTINGS_DOCUMENT_ID)) ?? defaultDocument();
  }

  /** `seo.image` holds a media key, so it must point at an existing media record. */
  async function validateSeoImage(mediaKey: string): Promise<void> {
    if (mediaKey === "") return;
    if (await references.mediaExists(mediaKey)) return;
    const issues: ValidationIssue[] = [
      { path: "seo.image", message: `Media key "${mediaKey}" does not exist.` },
    ];
    throw ApiError.validation("Settings validation failed.", issues);
  }

  /** Creates the singleton on first save and replaces it afterwards. */
  async function persist(
    existing: SettingsDocument | null,
    document: SettingsDocument,
  ): Promise<SettingsDocument> {
    if (!existing) return store.create(SETTINGS_DOCUMENT_ID, { ...document });
    const updated = await store.replace(SETTINGS_DOCUMENT_ID, { ...document });
    if (!updated) throw ApiError.notFound("Settings", SETTINGS_DOCUMENT_ID);
    return updated;
  }

  return {
    getSettings,

    async getPublicSettings(): Promise<PublicSettings> {
      return toPublicSettings(await getSettings());
    },

    async update(input: UpdateSettingsInput): Promise<SettingsDocument> {
      const existing = await store.get(SETTINGS_DOCUMENT_ID);
      const merged = mergeSettings(existing ?? defaultDocument(), input);
      await validateSeoImage(merged.seo.image);
      return persist(existing, { ...merged, id: SETTINGS_DOCUMENT_ID });
    },

    /** Replaces the stored document with the starting values. */
    async restoreDefaults(): Promise<SettingsDocument> {
      const existing = await store.get(SETTINGS_DOCUMENT_ID);
      return persist(existing, defaultDocument());
    },
  };
}

export type SettingsService = ReturnType<typeof createSettingsService>;
