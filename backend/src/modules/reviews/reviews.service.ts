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
import {
  CONFLICTING_DESTINATIONS_MESSAGE,
  MISSING_DESTINATION_MESSAGE,
  reviewDocumentSchema,
  type CreateReviewInput,
  type ReviewDocument,
  type ReviewReceipt,
  type SubmitReviewInput,
  type UpdateReviewInput,
} from "./reviews.schemas.js";

/**
 * R2 object-key prefix of review photos uploaded through the upload flow
 * (`media/images/<folder>/…`, see `generateObjectKey`).
 */
const REVIEW_IMAGE_OBJECT_PREFIX = "media/images/reviews/";

function newReviewId(): string {
  return `rev-${randomUUID()}`;
}

/** Newest reviews first; ties break on the generated id so ordering stays stable. */
function sortNewestFirst(reviews: ReviewDocument[]): ReviewDocument[] {
  return [...reviews].sort(
    (a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id),
  );
}

/** Public payload: moderation metadata and visitor identity stay behind the CRM API. */
type PublicReview = Omit<ReviewDocument, "updatedAt" | "submittedByUid" | "submittedByEmail">;

function toPublicReview(review: ReviewDocument): PublicReview {
  const {
    updatedAt: _updatedAt,
    submittedByUid: _submittedByUid,
    submittedByEmail: _submittedByEmail,
    ...published
  } = review;
  return published;
}

export function createReviewsService(
  db: Firestore,
  references: ReferenceService = createReferenceService(db),
) {
  const store = createCollectionStore({
    db,
    collectionName: COLLECTIONS.reviews,
    schema: reviewDocumentSchema,
  });

  async function requireExisting(id: string): Promise<ReviewDocument> {
    const review = await store.get(id);
    if (!review) throw ApiError.notFound("Review", id);
    return review;
  }

  /** Rejects dangling destination and media references before a write. */
  async function validateReferences(input: {
    destinationId?: string;
    images?: string[];
  }): Promise<void> {
    const issues: ValidationIssue[] = [];

    if (input.destinationId && !(await references.destinationExists(input.destinationId))) {
      issues.push({
        path: "destinationId",
        message: `Destination "${input.destinationId}" does not exist.`,
      });
    }
    for (const [index, key] of (input.images ?? []).entries()) {
      if (!(await references.mediaExists(key))) {
        issues.push({ path: `images.${index}`, message: `Media key "${key}" does not exist.` });
      }
    }

    if (issues.length > 0) throw ApiError.validation("Review validation failed.", issues);
  }

  /** Server-owned fields (id and timestamps) are added by the collection store. */
  function buildFields(
    id: string,
    input: CreateReviewInput,
    identity?: AuthContext,
  ): Omit<ReviewDocument, "createdAt" | "updatedAt"> {
    const fields: Omit<ReviewDocument, "createdAt" | "updatedAt"> = {
      id,
      name: input.name,
      rating: input.rating,
      title: input.title,
      text: input.text,
      destinationId: input.destinationId ?? "",
      customDestination: input.customDestination ?? "",
      images: input.images ?? [],
      status: input.status ?? "pending",
      featured: input.featured ?? false,
    };
    if (identity?.uid) fields.submittedByUid = identity.uid;
    if (identity?.email) fields.submittedByEmail = identity.email;
    return fields;
  }

  /** Rejects a destination choice that is missing or ambiguous. */
  function validateDestinationChoice(
    value: { destinationId?: string; customDestination?: string },
  ): void {
    const issues: ValidationIssue[] = [];
    if (value.destinationId && value.customDestination) {
      issues.push({ path: "customDestination", message: CONFLICTING_DESTINATIONS_MESSAGE });
    } else if (!value.destinationId && !value.customDestination) {
      issues.push({ path: "destinationId", message: MISSING_DESTINATION_MESSAGE });
    }
    if (issues.length > 0) throw ApiError.validation("Review validation failed.", issues);
  }

  /**
   * Public review photos are uploaded into the `reviews` media folder first. Only
   * those records may be attached by an unauthenticated caller, so a submission can
   * never point at site artwork or another collection's media.
   */
  async function validatePublicImages(images: string[] | undefined): Promise<void> {
    const issues: ValidationIssue[] = [];
    for (const [index, key] of (images ?? []).entries()) {
      const details = await references.mediaDetails(key);
      if (!details || !details.objectKey.startsWith(REVIEW_IMAGE_OBJECT_PREFIX)) {
        issues.push({
          path: `images.${index}`,
          message: "Review photos must be uploaded through the review photo upload first.",
        });
      }
    }
    if (issues.length > 0) throw ApiError.validation("Review validation failed.", issues);
  }

  async function persistNew(
    input: CreateReviewInput,
    identity?: AuthContext,
  ): Promise<ReviewDocument> {
    validateDestinationChoice(input);
    await validateReferences(input);
    const id = newReviewId();
    return store.create(id, buildFields(id, input, identity));
  }

  return {
    /** Published reviews only, for the public website. */
    async listPublished(): Promise<PublicReview[]> {
      return sortNewestFirst(
        (await store.list()).filter((review) => review.status === "published"),
      ).map(toPublicReview);
    },

    async getPublished(id: string): Promise<PublicReview> {
      const review = await store.get(id);
      if (!review || review.status !== "published") throw ApiError.notFound("Review", id);
      return toPublicReview(review);
    },

    /** Every review, including pending and rejected ones, for the CRM. */
    async listAll(): Promise<ReviewDocument[]> {
      return sortNewestFirst(await store.list());
    },

    getById(id: string): Promise<ReviewDocument> {
      return requireExisting(id);
    },

    async create(input: CreateReviewInput): Promise<ReviewDocument> {
      return persistNew(input);
    },

    /**
     * Public website submission. Moderation fields are fixed on the server - a
     * visitor's review is always stored as `pending` and never featured - and only
     * the receipt is returned to the caller.
     */
    async submit(input: SubmitReviewInput, identity: AuthContext): Promise<ReviewReceipt> {
      await validatePublicImages(input.images);
      // Identity comes only from the verified Firebase token, never the body.
      const stored = await persistNew(
        { ...input, status: "pending", featured: false },
        identity,
      );
      return { id: stored.id, status: "pending", createdAt: stored.createdAt };
    },

    async update(id: string, input: UpdateReviewInput): Promise<ReviewDocument> {
      const existing = await requireExisting(id);
      // The stored record may already carry one kind of destination, so the
      // choice is checked against the merged document rather than the patch alone.
      validateDestinationChoice({ ...existing, ...input });
      await validateReferences(input);
      const updated = await store.replace(id, {
        ...existing,
        ...input,
        id,
        createdAt: existing.createdAt,
      });
      if (!updated) throw ApiError.notFound("Review", id);
      return updated;
    },

    async remove(id: string): Promise<ReviewDocument> {
      const existing = await requireExisting(id);
      await store.remove(id);
      return existing;
    },
  };
}

export type ReviewsService = ReturnType<typeof createReviewsService>;
