import type { Firestore } from "firebase-admin/firestore";
import { ApiError } from "../../http/api-error.js";
import { COLLECTIONS } from "../../services/collections.js";
import { createCollectionStore } from "../../services/firestore.service.js";
import type { SubmitEnquiryInput } from "../enquiries/enquiries.schemas.js";
import {
  formSettingDocumentSchema,
  type CreateFormSettingInput,
  type FormSettingDocument,
  type PublicFormSetting,
  type UpdateFormSettingInput,
} from "./form-settings.schemas.js";
import { formIdForEnquiryType, validateEnquiryAgainstForm } from "./form-settings.validation.js";

/** Form every enquiry type falls back to when it has no dedicated form. */
export const FALLBACK_FORM_ID = "general";

/** General enquiry form first, then the remaining forms by id for a stable list order. */
function sortForms<T extends { id: string }>(forms: T[]): T[] {
  return [...forms].sort((a, b) => {
    if (a.id === b.id) return 0;
    if (a.id === FALLBACK_FORM_ID) return -1;
    if (b.id === FALLBACK_FORM_ID) return 1;
    return a.id.localeCompare(b.id);
  });
}

/** Strips admin-only metadata (`active`, timestamps) from a stored form. */
function toPublicFormSetting(doc: FormSettingDocument): PublicFormSetting {
  return {
    id: doc.id,
    name: doc.name,
    usedOn: doc.usedOn,
    heading: doc.heading,
    description: doc.description,
    fields: doc.fields,
    submitLabel: doc.submitLabel,
    successMessage: doc.successMessage,
    popupEnabled: doc.popupEnabled,
    popupHeading: doc.popupHeading,
    popupDescription: doc.popupDescription,
  };
}

export function createFormSettingsService(db: Firestore) {
  const store = createCollectionStore({
    db,
    collectionName: COLLECTIONS.formSettings,
    schema: formSettingDocumentSchema,
  });

  async function requireExisting(id: string): Promise<FormSettingDocument> {
    const item = await store.get(id);
    if (!item) throw ApiError.notFound("Form setting", id);
    return item;
  }

  function buildDocument(id: string, input: CreateFormSettingInput): FormSettingDocument {
    return {
      id,
      name: input.name,
      usedOn: input.usedOn,
      heading: input.heading,
      description: input.description,
      fields: input.fields,
      submitLabel: input.submitLabel,
      successMessage: input.successMessage,
      popupEnabled: input.popupEnabled,
      popupHeading: input.popupHeading,
      popupDescription: input.popupDescription,
      active: input.active ?? true,
    };
  }

  /** Active form configuration for an enquiry type, or `null` when nothing is configured. */
  async function findForEnquiryType(type: string): Promise<FormSettingDocument | null> {
    const typeFormId = formIdForEnquiryType(type);
    if (typeFormId) {
      const specific = await store.get(typeFormId);
      if (specific) return specific;
    }
    return store.get(FALLBACK_FORM_ID);
  }

  async function listPublished(): Promise<PublicFormSetting[]> {
    const forms = await store.list();
    return sortForms(forms.filter((form) => form.active)).map(toPublicFormSetting);
  }

  async function getPublished(id: string): Promise<PublicFormSetting> {
    const form = await store.get(id);
    // Inactive forms are hidden from the public API exactly like missing ones.
    if (!form || !form.active) throw ApiError.notFound("Form setting", id);
    return toPublicFormSetting(form);
  }

  async function listAll(): Promise<FormSettingDocument[]> {
    return sortForms(await store.list());
  }

  async function getById(id: string): Promise<FormSettingDocument> {
    return requireExisting(id);
  }

  async function create(input: CreateFormSettingInput): Promise<FormSettingDocument> {
    return store.create(input.id, buildDocument(input.id, input));
  }

  async function update(id: string, input: UpdateFormSettingInput): Promise<FormSettingDocument> {
    const existing = await requireExisting(id);
    const updated = await store.replace(id, { ...existing, ...input, id });
    if (!updated) throw ApiError.notFound("Form setting", id);
    return updated;
  }

  /**
   * Applies the configured form rules to a public enquiry submission. Types
   * without a stored configuration keep the base enquiry validation untouched;
   * an inactive form stops accepting public submissions.
   */
  async function validateSubmission(input: SubmitEnquiryInput): Promise<void> {
    const form = await findForEnquiryType(input.type);
    if (!form) return;
    if (!form.active) {
      throw ApiError.validation("Enquiry validation failed.", [
        { path: "type", message: `The ${form.name} form is not accepting submissions.` },
      ]);
    }
    const issues = validateEnquiryAgainstForm(form, input);
    if (issues.length > 0) throw ApiError.validation("Enquiry validation failed.", issues);
  }

  return {
    listPublished,
    getPublished,
    listAll,
    getById,
    create,
    update,
    findForEnquiryType,
    validateSubmission,
  };
}

export type FormSettingsService = ReturnType<typeof createFormSettingsService>;
