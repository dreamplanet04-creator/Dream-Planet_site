import { randomUUID } from "node:crypto";
import type { Firestore } from "firebase-admin/firestore";
import { ApiError } from "../../http/api-error.js";
import type { ValidationIssue } from "../../http/validate.js";
import type { AuthContext } from "../../middleware/authenticate.js";
import { COLLECTIONS } from "../../services/collections.js";
import { createCollectionStore } from "../../services/firestore.service.js";
import {
  createReferenceService,
  type ReferenceService,
} from "../../services/references.service.js";
import { createFormSettingsService } from "../form-settings/form-settings.service.js";
import {
  enquiryDocumentSchema,
  hasConflictingDestinations,
  type CreateEnquiryInput,
  type EnquiryDocument,
  type EnquiryReceipt,
  type SubmitEnquiryInput,
  type UpdateEnquiryInput,
} from "./enquiries.schemas.js";

type EnquiryFields = {
  type: EnquiryDocument["type"];
  name: string;
  phone: string;
  email?: string;
  destinationId?: string;
  customDestination?: string;
  packageId?: string;
  departureCityId?: string;
  status?: EnquiryDocument["status"];
  message?: string;
  fields?: EnquiryDocument["fields"];
  notes?: EnquiryDocument["notes"];
  followUpDate?: string;
  submittedByUid?: string;
  submittedByEmail?: string;
};

function newEnquiryId(): string {
  return `enq-${randomUUID()}`;
}

/** Newest submissions first; ties break on the generated id so ordering stays stable. */
function sortNewestFirst(enquiries: EnquiryDocument[]): EnquiryDocument[] {
  return [...enquiries].sort(
    (a, b) => b.submittedAt.localeCompare(a.submittedAt) || b.id.localeCompare(a.id),
  );
}

/** Applies the stored form configuration for an enquiry type to a submission. */
export type SubmissionFormValidator = {
  validateSubmission(input: SubmitEnquiryInput): Promise<void>;
};

export function createEnquiriesService(
  db: Firestore,
  references: ReferenceService = createReferenceService(db),
  formSettings: SubmissionFormValidator = createFormSettingsService(db),
) {
  const store = createCollectionStore({
    db,
    collectionName: COLLECTIONS.enquiries,
    schema: enquiryDocumentSchema,
  });

  async function requireExisting(id: string): Promise<EnquiryDocument> {
    const item = await store.get(id);
    if (!item) throw ApiError.notFound("Enquiry", id);
    return item;
  }

  /** Rejects dangling destination, package and departure city references before a write. */
  async function validateReferences(input: {
    destinationId?: string;
    packageId?: string;
    departureCityId?: string;
  }): Promise<void> {
    const issues: ValidationIssue[] = [];

    if (input.destinationId && !(await references.destinationExists(input.destinationId))) {
      issues.push({
        path: "destinationId",
        message: `Destination "${input.destinationId}" does not exist.`,
      });
    }
    if (input.packageId && !(await references.packageExists(input.packageId))) {
      issues.push({
        path: "packageId",
        message: `Package "${input.packageId}" does not exist.`,
      });
    }
    if (input.departureCityId && !(await references.departureCityExists(input.departureCityId))) {
      issues.push({
        path: "departureCityId",
        message: `Departure city "${input.departureCityId}" does not exist.`,
      });
    }

    if (issues.length > 0) throw ApiError.validation("Enquiry validation failed.", issues);
  }

  function buildDocument(id: string, submittedAt: string, input: EnquiryFields): EnquiryDocument {
    const document: EnquiryDocument = {
      id,
      type: input.type,
      name: input.name,
      phone: input.phone,
      email: input.email ?? "",
      destinationId: input.destinationId ?? "",
      customDestination: input.customDestination ?? "",
      packageId: input.packageId ?? "",
      departureCityId: input.departureCityId ?? "",
      status: input.status ?? "New",
      fields: input.fields ?? [],
      message: input.message ?? "",
      notes: input.notes ?? [],
      followUpDate: input.followUpDate ?? "",
      submittedAt,
    };
    if (input.submittedByUid) document.submittedByUid = input.submittedByUid;
    if (input.submittedByEmail) document.submittedByEmail = input.submittedByEmail;
    return document;
  }

  async function persistNew(fields: EnquiryFields): Promise<EnquiryDocument> {
    if (hasConflictingDestinations(fields)) {
      throw ApiError.validation("Enquiry validation failed.", [
        {
          path: "customDestination",
          message: "Choose either an existing destination or a custom destination, not both.",
        },
      ]);
    }
    await validateReferences(fields);
    const id = newEnquiryId();
    const submittedAt = new Date().toISOString();
    return store.create(id, buildDocument(id, submittedAt, fields));
  }

  return {
    /**
     * Public website submission. Ids, timestamps and workflow fields are always
     * generated on the server; only the receipt is returned to the caller.
     */
    async submit(input: SubmitEnquiryInput, identity: AuthContext): Promise<EnquiryReceipt> {
      // The configured form for this enquiry type is the source of truth for its
      // required questions and dropdown options. When no form is stored the base
      // enquiry schema above applies unchanged.
      await formSettings.validateSubmission(input);
      const stored = await persistNew({
        type: input.type,
        name: input.name,
        phone: input.phone,
        email: input.email,
        destinationId: input.destinationId,
        customDestination: input.customDestination,
        packageId: input.packageId,
        departureCityId: input.departureCityId,
        message: input.message,
        fields: input.fields,
        status: "New",
        notes: [],
        followUpDate: "",
        // Identity comes only from the verified Firebase token, never the body.
        submittedByUid: identity.uid,
        ...(identity.email ? { submittedByEmail: identity.email } : {}),
      });
      return { id: stored.id, submittedAt: stored.submittedAt };
    },

    async listAll(): Promise<EnquiryDocument[]> {
      return sortNewestFirst(await store.list());
    },

    async getById(id: string): Promise<EnquiryDocument> {
      return requireExisting(id);
    },

    async create(input: CreateEnquiryInput): Promise<EnquiryDocument> {
      return persistNew({ ...input, status: input.status ?? "New" });
    },

    async update(id: string, input: UpdateEnquiryInput): Promise<EnquiryDocument> {
      const existing = await requireExisting(id);
      // The stored record may already carry one kind of destination, so the
      // conflict check runs on the merged document rather than the patch alone.
      if (hasConflictingDestinations({ ...existing, ...input })) {
        throw ApiError.validation("Enquiry validation failed.", [
          {
            path: "customDestination",
            message: "Choose either an existing destination or a custom destination, not both.",
          },
        ]);
      }
      await validateReferences(input);
      const updated = await store.replace(id, {
        ...existing,
        ...input,
        id,
        submittedAt: existing.submittedAt,
      });
      if (!updated) throw ApiError.notFound("Enquiry", id);
      return updated;
    },

    async remove(id: string): Promise<EnquiryDocument> {
      const existing = await requireExisting(id);
      await store.remove(id);
      return existing;
    },
  };
}

export type EnquiriesService = ReturnType<typeof createEnquiriesService>;
