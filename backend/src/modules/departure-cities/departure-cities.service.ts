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
  departureCityDocumentSchema,
  type CreateDepartureCityInput,
  type DepartureCityDocument,
  type UpdateDepartureCityInput,
} from "./departure-cities.schemas.js";

function sortBySlug(cities: DepartureCityDocument[]): DepartureCityDocument[] {
  return [...cities].sort((a, b) => a.slug.localeCompare(b.slug));
}

export function createDepartureCitiesService(
  db: Firestore,
  references: ReferenceService = createReferenceService(db),
) {
  const store = createCollectionStore({
    db,
    collectionName: COLLECTIONS.departureCities,
    schema: departureCityDocumentSchema,
  });

  async function requireExisting(slug: string): Promise<DepartureCityDocument> {
    const city = await store.get(slug);
    if (!city) throw ApiError.notFound("Departure city", slug);
    return city;
  }

  async function validateImage(image: string): Promise<void> {
    if (!(await references.mediaExists(image))) {
      const issues: ValidationIssue[] = [
        { path: "image", message: `Media key "${image}" does not exist.` },
      ];
      throw ApiError.validation("Departure city validation failed.", issues);
    }
  }

  return {
    /** Published departure cities only, for the public website. */
    async listPublished(): Promise<DepartureCityDocument[]> {
      const cities = await store.list();
      return sortBySlug(cities.filter((city) => city.published));
    },

    async getPublished(slug: string): Promise<DepartureCityDocument> {
      const city = await requireExisting(slug);
      if (!city.published) throw ApiError.notFound("Departure city", slug);
      return city;
    },

    /** Every departure city, including drafts, for the CRM. */
    async listAll(): Promise<DepartureCityDocument[]> {
      return sortBySlug(await store.list());
    },

    getBySlug(slug: string): Promise<DepartureCityDocument> {
      return requireExisting(slug);
    },

    async create(input: CreateDepartureCityInput): Promise<DepartureCityDocument> {
      if (input.image !== undefined) await validateImage(input.image);
      const { slug, published, ...fields } = input;
      return store.create(slug, { slug, ...fields, published: published ?? false });
    },

    async update(
      slug: string,
      input: UpdateDepartureCityInput,
    ): Promise<DepartureCityDocument> {
      const existing = await requireExisting(slug);
      if (input.image !== undefined && input.image !== null) {
        await validateImage(input.image);
      }

      const next: Record<string, unknown> = { ...existing, slug };
      const { image, ...fields } = input;
      Object.assign(next, fields);
      if (image === null) delete next.image;
      else if (image !== undefined) next.image = image;

      const updated = await store.replace(slug, next);
      if (!updated) throw ApiError.notFound("Departure city", slug);
      return updated;
    },

    async remove(slug: string): Promise<DepartureCityDocument> {
      const existing = await requireExisting(slug);
      const packages = await references.packagesUsingDepartureCity(slug);
      if (packages.length > 0) {
        throw ApiError.conflict(
          `Departure city "${slug}" is still used by package(s): ${packages.join(", ")}.`,
          { packages },
        );
      }
      await store.remove(slug);
      return existing;
    },
  };
}

export type DepartureCitiesService = ReturnType<typeof createDepartureCitiesService>;
