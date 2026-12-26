import { randomUUID } from "node:crypto";
import type { Firestore } from "firebase-admin/firestore";
import { ApiError } from "../../http/api-error.js";
import type { ValidationIssue } from "../../http/validate.js";
import { COLLECTIONS } from "../../services/collections.js";
import { createCollectionStore } from "../../services/firestore.service.js";
import {
  createReferenceService,
  type ReferenceService,
} from "../../services/references.service.js";
import { derivePaymentStatus } from "../shared.schemas.js";
import {
  confirmedClientDocumentSchema,
  type ConfirmedClientDocument,
  type CreateConfirmedClientInput,
  type UpdateConfirmedClientInput,
} from "./confirmed-clients.schemas.js";

function newClientId(): string {
  return `client-${randomUUID()}`;
}

/** Newest tours first by start date; ties break on creation time, then the generated id. */
function sortNewestFirst(clients: ConfirmedClientDocument[]): ConfirmedClientDocument[] {
  return [...clients].sort(
    (a, b) =>
      b.startDate.localeCompare(a.startDate) ||
      b.createdAt.localeCompare(a.createdAt) ||
      b.id.localeCompare(a.id),
  );
}

/**
 * Balance fields are owned by the API: they are recomputed from the two stored
 * amounts on every write, so a client can never store an inconsistent balance.
 */
function balanceOf(
  totalAmount: number,
  advanceReceived: number,
): Pick<ConfirmedClientDocument, "remainingAmount" | "paymentStatus"> {
  return {
    remainingAmount: totalAmount - advanceReceived,
    paymentStatus: derivePaymentStatus(totalAmount, advanceReceived),
  };
}

export function createConfirmedClientsService(
  db: Firestore,
  references: ReferenceService = createReferenceService(db),
) {
  const store = createCollectionStore({
    db,
    collectionName: COLLECTIONS.confirmedClients,
    schema: confirmedClientDocumentSchema,
  });

  async function requireExisting(id: string): Promise<ConfirmedClientDocument> {
    const client = await store.get(id);
    if (!client) throw ApiError.notFound("Confirmed client", id);
    return client;
  }

  /** Rejects a confirmed client that points at a package that doesn't exist. */
  async function validateReferences(input: { packageId?: string }): Promise<void> {
    const issues: ValidationIssue[] = [];

    if (input.packageId !== undefined && !(await references.packageExists(input.packageId))) {
      issues.push({
        path: "packageId",
        message: `Package "${input.packageId}" does not exist.`,
      });
    }

    if (issues.length > 0) {
      throw ApiError.validation("Confirmed client validation failed.", issues);
    }
  }

  /** Cross-field date checks run against the merged record so partial patches are validated too. */
  function validateDates(startDate: string, endDate: string): void {
    if (endDate < startDate) {
      throw ApiError.validation("Confirmed client validation failed.", [
        { path: "endDate", message: "End date cannot be before the start date." },
      ]);
    }
  }

  /**
   * Rejects an advance larger than the total. Checked against the merged amounts
   * so a patch that changes only one side is validated too.
   */
  function validateBalance(totalAmount: number, advanceReceived: number): void {
    if (advanceReceived > totalAmount) {
      throw ApiError.validation("Confirmed client validation failed.", [
        {
          path: "advanceReceived",
          message: "Advance received cannot exceed the total tour amount.",
        },
      ]);
    }
  }

  /** Server-owned fields (id and timestamps) are added by the collection store. */
  function buildFields(
    id: string,
    input: CreateConfirmedClientInput,
  ): Omit<ConfirmedClientDocument, "createdAt" | "updatedAt"> {
    const totalAmount = input.totalAmount;
    const advanceReceived = input.advanceReceived ?? 0;
    return {
      id,
      fullName: input.fullName,
      phone: input.phone,
      email: input.email ?? "",
      address: input.address ?? "",
      travellers: input.travellers ?? 1,
      emergencyContact: input.emergencyContact ?? "",
      packageId: input.packageId,
      departureCity: input.departureCity ?? "",
      startDate: input.startDate,
      endDate: input.endDate,
      days: input.days ?? 1,
      nights: input.nights ?? 0,
      hotel: input.hotel ?? "",
      transport: input.transport ?? "",
      pickup: input.pickup ?? "",
      inclusions: input.inclusions ?? "",
      exclusions: input.exclusions ?? "",
      specialInstructions: input.specialInstructions ?? "",
      notes: input.notes ?? "",
      totalAmount,
      advanceReceived,
      ...balanceOf(totalAmount, advanceReceived),
      documents: input.documents ?? [],
    };
  }

  return {
    /** Every confirmed client, newest tour first. Internal records: no public API. */
    async listAll(): Promise<ConfirmedClientDocument[]> {
      return sortNewestFirst(await store.list());
    },

    getById(id: string): Promise<ConfirmedClientDocument> {
      return requireExisting(id);
    },

    async create(input: CreateConfirmedClientInput): Promise<ConfirmedClientDocument> {
      validateDates(input.startDate, input.endDate);
      validateBalance(input.totalAmount, input.advanceReceived ?? 0);
      await validateReferences(input);
      const id = newClientId();
      return store.create(id, buildFields(id, input));
    },

    async update(id: string, input: UpdateConfirmedClientInput): Promise<ConfirmedClientDocument> {
      const existing = await requireExisting(id);
      const startDate = input.startDate ?? existing.startDate;
      const endDate = input.endDate ?? existing.endDate;
      const totalAmount = input.totalAmount ?? existing.totalAmount;
      const advanceReceived = input.advanceReceived ?? existing.advanceReceived;
      validateDates(startDate, endDate);
      validateBalance(totalAmount, advanceReceived);
      await validateReferences(input);
      const updated = await store.replace(id, {
        ...existing,
        ...input,
        id,
        startDate,
        endDate,
        totalAmount,
        advanceReceived,
        ...balanceOf(totalAmount, advanceReceived),
        createdAt: existing.createdAt,
      });
      if (!updated) throw ApiError.notFound("Confirmed client", id);
      return updated;
    },

    async remove(id: string): Promise<ConfirmedClientDocument> {
      const existing = await requireExisting(id);
      await store.remove(id);
      return existing;
    },
  };
}

export type ConfirmedClientsService = ReturnType<typeof createConfirmedClientsService>;

