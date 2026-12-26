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
  paymentDocumentSchema,
  type CreatePaymentInput,
  type PaymentDocument,
  type UpdatePaymentInput,
} from "./payments.schemas.js";

const DEFAULT_PAYMENT_METHOD = "Bank transfer";

function newPaymentId(): string {
  return `payment-${randomUUID()}`;
}

/** Newest payments first by payment date; ties break on creation time, then the generated id. */
function sortNewestFirst(payments: PaymentDocument[]): PaymentDocument[] {
  return [...payments].sort(
    (a, b) =>
      b.paymentDate.localeCompare(a.paymentDate) ||
      b.createdAt.localeCompare(a.createdAt) ||
      b.id.localeCompare(a.id),
  );
}

export function createPaymentsService(
  db: Firestore,
  references: ReferenceService = createReferenceService(db),
) {
  const store = createCollectionStore({
    db,
    collectionName: COLLECTIONS.payments,
    schema: paymentDocumentSchema,
  });

  async function requireExisting(id: string): Promise<PaymentDocument> {
    const payment = await store.get(id);
    if (!payment) throw ApiError.notFound("Payment", id);
    return payment;
  }

  /** Rejects a payment that points at a sale that doesn't exist. */
  async function validateReferences(input: { saleId?: string }): Promise<void> {
    const issues: ValidationIssue[] = [];

    if (input.saleId !== undefined && !(await references.saleExists(input.saleId))) {
      issues.push({
        path: "saleId",
        message: `Sale "${input.saleId}" does not exist.`,
      });
    }

    if (issues.length > 0) throw ApiError.validation("Payment validation failed.", issues);
  }

  /**
   * Rejects a receipt larger than what the booking still owes. The sale's advance
   * counts as money already received, and `exceptPaymentId` leaves the receipt
   * being edited out of the total so re-recording a smaller amount still validates.
   */
  async function validateAmount(
    saleId: string,
    amount: number,
    exceptPaymentId?: string,
  ): Promise<void> {
    const sale = await references.saleDetails(saleId);
    if (!sale) return;
    const recorded = await references.paymentsTotalForSale(saleId, exceptPaymentId);
    const outstanding = Math.max(0, sale.saleAmount - sale.advanceAmount - recorded);
    if (amount > outstanding) {
      throw ApiError.validation("Payment validation failed.", [
        {
          path: "amount",
          message: `Payment amount cannot exceed the outstanding balance (${outstanding}).`,
        },
      ]);
    }
  }

  /** Server-owned fields (id and timestamps) are added by the collection store. */
  function buildFields(
    id: string,
    input: CreatePaymentInput,
  ): Omit<PaymentDocument, "createdAt" | "updatedAt"> {
    return {
      id,
      saleId: input.saleId,
      amount: input.amount,
      method: input.method ?? DEFAULT_PAYMENT_METHOD,
      paymentDate: input.paymentDate,
      reference: input.reference ?? "",
      notes: input.notes ?? "",
    };
  }

  return {
    /** Every recorded payment, newest first, for the CRM. Payments have no public API. */
    async listAll(): Promise<PaymentDocument[]> {
      return sortNewestFirst(await store.list());
    },

    getById(id: string): Promise<PaymentDocument> {
      return requireExisting(id);
    },

    async create(input: CreatePaymentInput): Promise<PaymentDocument> {
      await validateReferences(input);
      await validateAmount(input.saleId, input.amount);
      const id = newPaymentId();
      return store.create(id, buildFields(id, input));
    },

    async update(id: string, input: UpdatePaymentInput): Promise<PaymentDocument> {
      const existing = await requireExisting(id);
      const saleId = input.saleId ?? existing.saleId;
      const amount = input.amount ?? existing.amount;
      await validateReferences(input);
      await validateAmount(saleId, amount, id);
      const updated = await store.replace(id, {
        ...existing,
        ...input,
        id,
        saleId,
        amount,
        createdAt: existing.createdAt,
      });
      if (!updated) throw ApiError.notFound("Payment", id);
      return updated;
    },

    async remove(id: string): Promise<PaymentDocument> {
      const existing = await requireExisting(id);
      await store.remove(id);
      return existing;
    },
  };
}

export type PaymentsService = ReturnType<typeof createPaymentsService>;
