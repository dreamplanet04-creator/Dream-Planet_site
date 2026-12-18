import type { Firestore } from "firebase-admin/firestore";
import { ApiError } from "../../http/api-error.js";
import type { ValidationIssue } from "../../http/validate.js";
import { COLLECTIONS } from "../../services/collections.js";
import { createCollectionStore } from "../../services/firestore.service.js";
import {
  createReferenceService,
  type ReferenceService,
} from "../../services/references.service.js";
import type { CreatePackageInput, PackageDocument, PackageListQuery, UpdatePackageInput } from "./packages.schemas.js";
import { packageDocumentSchema } from "./packages.schemas.js";

type PackageReferenceInput = {
  destination?: string;
  image?: string;
  gallery?: string[];
  departures?: string[];
};

function sortBySlug(packages: PackageDocument[]): PackageDocument[] {
  return [...packages].sort((a, b) => a.slug.localeCompare(b.slug));
}

export function createPackagesService(
  db: Firestore,
  references: ReferenceService = createReferenceService(db),
) {
  const store = createCollectionStore({
    db,
    collectionName: COLLECTIONS.packages,
    schema: packageDocumentSchema,
  });

  async function requireExisting(slug: string): Promise<PackageDocument> {
    const item = await store.get(slug);
    if (!item) throw ApiError.notFound("Package", slug);
    return item;
  }

  /** Rejects dangling destination, departure city and media references before a write. */
  async function validateReferences(input: PackageReferenceInput): Promise<void> {
    const issues: ValidationIssue[] = [];

    if (input.destination !== undefined && !(await references.destinationExists(input.destination))) {
      issues.push({
        path: "destination",
        message: `Destination "${input.destination}" does not exist.`,
      });
    }

    if (input.departures !== undefined) {
      const missingCities: string[] = [];
      for (const city of input.departures) {
        if (!(await references.departureCityExists(city))) missingCities.push(city);
      }
      if (missingCities.length > 0) {
        issues.push({
          path: "departures",
          message: `Departure city(ies) not found: ${missingCities.map((city) => `"${city}"`).join(", ")}.`,
        });
      }
    }

    if (input.image !== undefined && !(await references.mediaExists(input.image))) {
      issues.push({ path: "image", message: `Media key "${input.image}" does not exist.` });
    }

    if (input.gallery !== undefined) {
      const missingKeys: string[] = [];
      for (const key of input.gallery) {
        if (!(await references.mediaExists(key))) missingKeys.push(key);
      }
      if (missingKeys.length > 0) {
        issues.push({
          path: "gallery",
          message: `Media key(s) not found: ${missingKeys.map((key) => `"${key}"`).join(", ")}.`,
        });
      }
    }

    if (issues.length > 0) throw ApiError.validation("Package validation failed.", issues);
  }

  return {
    /** Published packages only, for the public website. */
    async listPublished(query: PackageListQuery = {}): Promise<PackageDocument[]> {
      const packages = await store.list();
      return sortBySlug(
        packages.filter(
          (item) =>
            item.published &&
            (query.destination === undefined || item.destination === query.destination) &&
            (query.category === undefined || item.category === query.category),
        ),
      );
    },

    async getPublished(slug: string): Promise<PackageDocument> {
      const item = await requireExisting(slug);
      if (!item.published) throw ApiError.notFound("Package", slug);
      return item;
    },

    /** Every package, including drafts, for the CRM. */
    async listAll(): Promise<PackageDocument[]> {
      return sortBySlug(await store.list());
    },

    getBySlug(slug: string): Promise<PackageDocument> {
      return requireExisting(slug);
    },

    async create(input: CreatePackageInput): Promise<PackageDocument> {
      await validateReferences(input);
      const { slug, published, ...fields } = input;
      return store.create(slug, { slug, ...fields, published: published ?? false });
    },

    async update(slug: string, input: UpdatePackageInput): Promise<PackageDocument> {
      const existing = await requireExisting(slug);
      await validateReferences(input);
      const updated = await store.replace(slug, { ...existing, ...input, slug });
      if (!updated) throw ApiError.notFound("Package", slug);
      return updated;
    },

    async remove(slug: string): Promise<PackageDocument> {
      const existing = await requireExisting(slug);
      await store.remove(slug);
      return existing;
    },
  };
}

export type PackagesService = ReturnType<typeof createPackagesService>;
