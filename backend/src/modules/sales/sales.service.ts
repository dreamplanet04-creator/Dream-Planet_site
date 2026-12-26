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
import {
  derivePaymentStatus,
  saleDocumentSchema,
  type CreateSaleInput,
  type SaleDocument,
  type UpdateSaleInput,
} from "./sales.schemas.js";

function newSaleId(): string {
  return `sale-${randomUUID()}`;
}

/** Newest sales first by sale date; ties break on creation time, then the generated id. */
function sortNewestFirst(sales: SaleDocument[]): SaleDocument[] {
  return [...sales].sort(
    (a, b) =>
      b.saleDate.localeCompare(a.saleDate) ||
      b.createdAt.localeCompare(a.createdAt) ||
      b.id.localeCompare(a.id),
  );
}

/**
 * Balance fields are owned by the API: they are recomputed from the two stored
 * amounts on every write, so a client can never store an inconsistent balance.
 */
function balanceOf(
  saleAmount: number,
  advanceAmount: number,
): Pick<SaleDocument, "remainingAmount" | "paymentStatus"> {
  return {
    remainingAmount: saleAmount - advanceAmount,
    paymentStatus: derivePaymentStatus(saleAmount, advanceAmount),
  };
}

export function createSalesService(
  db: Firestore,
  references: ReferenceService = createReferenceService(db),
) {
  const store = createCollectionStore({
    db,
    collectionName: COLLECTIONS.sales,
    schema: saleDocumentSchema,
  });

  async function requireExisting(id: string): Promise<SaleDocument> {
    const sale = await store.get(id);
    if (!sale) throw ApiError.notFound("Sale", id);
    return sale;
  }

  /** Rejects a sale that points at a package that doesn't exist. */
  async function validateReferences(input: { packageId?: string }): Promise<void> {
    const issues: ValidationIssue[] = [];

    if (input.packageId !== undefined && !(await references.packageExists(input.packageId))) {
      issues.push({
        path: "packageId",
        message: `Package "${input.packageId}" does not exist.`,
      });
    }

    if (issues.length > 0) throw ApiError.validation("Sale validation failed.", issues);
  }

  /**
   * Rejects an advance larger than the sale total, and a total lower than money
   * already received (the advance plus payments recorded against the sale). Checked
   * against the merged amounts so a patch that changes only one side is validated too.
   */
  async function validateBalance(
    saleAmount: number,
    advanceAmount: number,
    saleId?: string,
  ): Promise<void> {
    if (advanceAmount > saleAmount) {
      throw ApiError.validation("Sale validation failed.", [
        { path: "advanceAmount", message: "Advance amount cannot exceed the sale amount." },
      ]);
    }
    if (saleId === undefined) return;
    const recorded = await references.paymentsTotalForSale(saleId);
    if (advanceAmount + recorded > saleAmount) {
      throw ApiError.validation("Sale validation failed.", [
        {
          path: "saleAmount",
          message: `Sale amount cannot be lower than the advance plus recorded payments (${advanceAmount + recorded}).`,
        },
      ]);
    }
  }

  /** Server-owned fields (id and timestamps) are added by the collection store. */
  function buildFields(
    id: string,
    input: CreateSaleInput,
  ): Omit<SaleDocument, "createdAt" | "updatedAt"> {
    const saleAmount = input.saleAmount;
    const advanceAmount = input.advanceAmount ?? 0;
    return {
      id,
      customerName: input.customerName,
      phone: input.phone,
      packageId: input.packageId,
      travelDate: input.travelDate,
      travellers: input.travellers ?? 1,
      saleAmount,
      advanceAmount,
      saleDate: input.saleDate,
      source: input.source ?? "",
      notes: input.notes ?? "",
      ...balanceOf(saleAmount, advanceAmount),
    };
  }

  return {
    /** Every sale record, newest first, for the CRM. Sales have no public API. */
    async listAll(): Promise<SaleDocument[]> {
      return sortNewestFirst(await store.list());
    },

    getById(id: string): Promise<SaleDocument> {
      return requireExisting(id);
    },

    async create(input: CreateSaleInput): Promise<SaleDocument> {
      await validateBalance(input.saleAmount, input.advanceAmount ?? 0);
      await validateReferences(input);
      const id = newSaleId();
      return store.create(id, buildFields(id, input));
    },

    async update(id: string, input: UpdateSaleInput): Promise<SaleDocument> {
      const existing = await requireExisting(id);
      const saleAmount = input.saleAmount ?? existing.saleAmount;
      const advanceAmount = input.advanceAmount ?? existing.advanceAmount;
      await validateBalance(saleAmount, advanceAmount, id);
      await validateReferences(input);
      const updated = await store.replace(id, {
        ...existing,
        ...input,
        id,
        saleAmount,
        advanceAmount,
        ...balanceOf(saleAmount, advanceAmount),
        createdAt: existing.createdAt,
      });
      if (!updated) throw ApiError.notFound("Sale", id);
      return updated;
    },

    async remove(id: string): Promise<SaleDocument> {
      const existing = await requireExisting(id);
      // Receipts reference the sale, and deleting it would orphan real money records.
      const payments = await references.paymentsUsingSale(id);
      if (payments.length > 0) {
        throw ApiError.conflict(
          `Sale "${id}" still has recorded payments: ${payments.join(", ")}.`,
          { payments },
        );
      }
      await store.remove(id);
      return existing;
    },
  };
}

export type SalesService = ReturnType<typeof createSalesService>;
