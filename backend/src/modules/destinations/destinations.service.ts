import type { Firestore } from "firebase-admin/firestore";
import { ApiError } from "../../http/api-error.js";
import { COLLECTIONS } from "../../services/collections.js";
import { createCollectionStore } from "../../services/firestore.service.js";
import {
  createReferenceService,
  type ReferenceService,
} from "../../services/references.service.js";
import type { ValidationIssue } from "../../http/validate.js";
import {
  destinationDocumentSchema,
  type CreateDestinationInput,
  type DestinationDocument,
  type DestinationListQuery,
  type UpdateDestinationInput,
} from "./destinations.schemas.js";

function sortBySlug(destinations: DestinationDocument[]): DestinationDocument[] {
  return [...destinations].sort((a, b) => a.slug.localeCompare(b.slug));
}

export function createDestinationsService(
  db: Firestore,
  references: ReferenceService = createReferenceService(db),
) {
  const store = createCollectionStore({
    db,
    collectionName: COLLECTIONS.destinations,
    schema: destinationDocumentSchema,
  });

  async function requireExisting(slug: string): Promise<DestinationDocument> {
    const destination = await store.get(slug);
    if (!destination) throw ApiError.notFound("Destination", slug);
    return destination;
  }

  async function validateImage(image: string): Promise<void> {
    if (!(await references.mediaExists(image))) {
      const issues: ValidationIssue[] = [
        { path: "image", message: `Media key "${image}" does not exist.` },
      ];
      throw ApiError.validation("Destination validation failed.", issues);
    }
  }

  async function validateItineraryPdf(mediaKey: string): Promise<void> {
    const media = await references.mediaDetails(mediaKey);
    if (!media) {
      const issues: ValidationIssue[] = [
        {
          path: "itineraryPdf",
          message: `Media key "${mediaKey}" does not exist.`,
        },
      ];
      throw ApiError.validation("Destination validation failed.", issues);
    }
    const isPdf =
      media.kind === "pdf" ||
      media.contentType === "application/pdf" ||
      media.objectKey.startsWith("media/pdfs/") ||
      media.objectKey.toLowerCase().endsWith(".pdf");
    if (!isPdf) {
      const issues: ValidationIssue[] = [
        { path: "itineraryPdf", message: `Media key "${mediaKey}" is not a PDF file.` },
      ];
      throw ApiError.validation("Destination validation failed.", issues);
    }
  }

  return {
    /** Published destinations only, for the public website. */
    async listPublished(query: DestinationListQuery = {}): Promise<DestinationDocument[]> {
      const destinations = await store.list();
      return sortBySlug(
        destinations.filter(
          (destination) =>
            destination.published &&
            (query.region === undefined || destination.region === query.region),
        ),
      );
    },

    async getPublished(slug: string): Promise<DestinationDocument> {
      const destination = await requireExisting(slug);
      if (!destination.published) throw ApiError.notFound("Destination", slug);
      return destination;
    },

    /** Every destination, including drafts, for the CRM. */
    async listAll(): Promise<DestinationDocument[]> {
      return sortBySlug(await store.list());
    },

    getBySlug(slug: string): Promise<DestinationDocument> {
      return requireExisting(slug);
    },

    async create(input: CreateDestinationInput): Promise<DestinationDocument> {
      await validateImage(input.image);
      if (typeof input.itineraryPdf === "string") {
        await validateItineraryPdf(input.itineraryPdf);
      }
      const { slug, published, ...fields } = input;
      return store.create(slug, { slug, ...fields, published: published ?? false });
    },

    async update(
      slug: string,
      input: UpdateDestinationInput,
    ): Promise<DestinationDocument> {
      const existing = await requireExisting(slug);
      if (input.image !== undefined) await validateImage(input.image);
      if (typeof input.itineraryPdf === "string") {
        await validateItineraryPdf(input.itineraryPdf);
      }
      const updated = await store.replace(slug, { ...existing, ...input, slug });
      if (!updated) throw ApiError.notFound("Destination", slug);
      return updated;
    },

    async remove(slug: string): Promise<DestinationDocument> {
      const existing = await requireExisting(slug);
      const packages = await references.packagesUsingDestination(slug);
      if (packages.length > 0) {
        throw ApiError.conflict(
          `Destination "${slug}" is still used by package(s): ${packages.join(", ")}.`,
          { packages },
        );
      }
      const reviews = await references.reviewsUsingDestination(slug);
      if (reviews.length > 0) {
        throw ApiError.conflict(
          `Destination "${slug}" is still used by review(s): ${reviews.join(", ")}.`,
          { reviews },
        );
      }
      await store.remove(slug);
      return existing;
    },
  };
}

export type DestinationsService = ReturnType<typeof createDestinationsService>;
