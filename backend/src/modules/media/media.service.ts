import type { Firestore } from "firebase-admin/firestore";
import { ApiError } from "../../http/api-error.js";
import { COLLECTIONS } from "../../services/collections.js";
import { createCollectionStore } from "../../services/firestore.service.js";
import type { MediaObjectStorage } from "../../services/media-storage.js";
import {
  createReferenceService,
  type ReferenceService,
} from "../../services/references.service.js";
import {
  generateMediaKey,
  generateObjectKey,
  validateUploadFile,
  type MediaUploadKind,
} from "./media-upload.js";
import {
  mediaDocumentSchema,
  type CreateMediaInput,
  type MediaDocument,
  type MediaResponse,
  type UpdateMediaInput,
} from "./media.schemas.js";

function sortByKey(media: MediaResponse[]): MediaResponse[] {
  return [...media].sort((a, b) => a.key.localeCompare(b.key));
}

/**
 * Only records created by the server-side upload flow own their R2 object:
 * `kind` can't be set through the CRUD API, and migrated media lives under
 * `media/site/`. Both guards make deleting an existing R2 object impossible.
 */
function ownsR2Object(document: MediaDocument): boolean {
  if (typeof document.kind !== "string") return false;
  return (
    document.objectKey.startsWith("media/images/") ||
    document.objectKey.startsWith("media/pdfs/")
  );
}

export type MediaServiceOptions = {
  /** Public base URL of the R2 bucket; trailing slashes are ignored. */
  publicBaseUrl?: string | null;
  /** R2 upload/delete adapter; uploads are rejected when it is not configured. */
  storage?: MediaObjectStorage | null;
};

export interface UploadMediaInput {
  kind: MediaUploadKind;
  folder: string;
  filename: string;
  key?: string | undefined;
  contentType: string;
  body: Uint8Array | null;
}

export function createMediaService(
  db: Firestore,
  options: MediaServiceOptions = {},
  references: ReferenceService = createReferenceService(db),
) {
  const store = createCollectionStore({
    db,
    collectionName: COLLECTIONS.media,
    schema: mediaDocumentSchema,
  });
  const publicBaseUrl = options.publicBaseUrl?.trim().replace(/\/+$/, "") || null;
  const storage = options.storage ?? null;

  function resolveUrl(document: MediaDocument): string | null {
    if (publicBaseUrl) {
      return `${publicBaseUrl}/${document.objectKey.replace(/^\/+/, "")}`;
    }
    return document.url ?? null;
  }

  function toResponse(document: MediaDocument): MediaResponse {
    return { ...document, url: resolveUrl(document) };
  }

  async function requireExisting(key: string): Promise<MediaDocument> {
    const document = await store.get(key);
    if (!document) throw ApiError.notFound("Media", key);
    return document;
  }

  return {
    /** Published media records only, with public URLs resolved, for the website. */
    async listPublished(): Promise<MediaResponse[]> {
      const media = await store.list();
      return sortByKey(media.filter((item) => item.published).map(toResponse));
    },

    async getPublished(key: string): Promise<MediaResponse> {
      const document = await requireExisting(key);
      if (!document.published) throw ApiError.notFound("Media", key);
      return toResponse(document);
    },

    /** Every media record, including unpublished drafts, for the CRM. */
    async listAll(): Promise<MediaResponse[]> {
      return sortByKey((await store.list()).map(toResponse));
    },

    async getByKey(key: string): Promise<MediaResponse> {
      return toResponse(await requireExisting(key));
    },

    async create(input: CreateMediaInput): Promise<MediaResponse> {
      const { key, published, ...fields } = input;
      const created = await store.create(key, {
        key,
        ...fields,
        published: published ?? false,
      });
      return toResponse(created);
    },

    /**
     * Validates the uploaded bytes, writes them to Cloudflare R2 under a freshly
     * generated object key and only then creates the Firestore metadata record.
     * If metadata persistence fails, the new R2 object is deleted again.
     */
    async upload(input: UploadMediaInput): Promise<MediaResponse> {
      if (!storage) {
        throw ApiError.unavailable("Cloudflare R2 storage is not configured.");
      }

      const file = validateUploadFile(input);
      const key = input.key ?? generateMediaKey(input);
      if (await store.get(key)) {
        throw ApiError.conflict(`Media key "${key}" already exists.`);
      }

      const objectKey = generateObjectKey({
        kind: input.kind,
        folder: input.folder,
        filename: file.filename,
        extension: file.extension,
      });
      if (await storage.exists(objectKey)) {
        throw ApiError.conflict("Generated R2 object key already exists. Try again.");
      }

      await storage.put({ objectKey, body: file.body, contentType: file.mimeType });

      try {
        const created = await store.create(key, {
          key,
          objectKey,
          kind: input.kind,
          folder: input.folder,
          filename: file.filename,
          contentType: file.mimeType,
          size: file.size,
          published: true,
          ...(publicBaseUrl ? { url: `${publicBaseUrl}/${objectKey}` } : {}),
        });
        return toResponse(created);
      } catch (error) {
        try {
          await storage.remove(objectKey);
        } catch {
          // Best-effort cleanup: the upload error is what the caller needs to see.
        }
        throw error;
      }
    },

    async update(key: string, input: UpdateMediaInput): Promise<MediaResponse> {
      const existing = await requireExisting(key);
      const next: Record<string, unknown> = { ...existing, key };

      if (input.objectKey !== undefined) next.objectKey = input.objectKey;
      if (input.published !== undefined) next.published = input.published;

      if (input.url === null) next.url = null;
      else if (input.url !== undefined) next.url = input.url;

      if (input.sourcePath === null) delete next.sourcePath;
      else if (input.sourcePath !== undefined) next.sourcePath = input.sourcePath;

      const updated = await store.replace(key, next);
      if (!updated) throw ApiError.notFound("Media", key);
      return toResponse(updated);
    },

    async remove(key: string): Promise<MediaResponse> {
      const existing = await requireExisting(key);
      const usages = await references.mediaUsages(key);
      if (usages.length > 0) {
        throw ApiError.conflict(
          `Media key "${key}" is still used by: ${usages.join(", ")}.`,
          { usages },
        );
      }
      if (ownsR2Object(existing)) {
        if (!storage) {
          throw ApiError.unavailable("Cloudflare R2 storage is not configured.");
        }
        // Remove the object first: if R2 fails, the metadata record stays so the
        // admin can retry instead of leaving an orphaned object behind.
        await storage.remove(existing.objectKey);
      }
      await store.remove(key);
      return toResponse(existing);
    },
  };
}

export type MediaService = ReturnType<typeof createMediaService>;
