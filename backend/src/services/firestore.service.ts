import type { DocumentSnapshot, Firestore } from "firebase-admin/firestore";
import type { z } from "zod";
import { ApiError } from "../http/api-error.js";

const FIRESTORE_ALREADY_EXISTS = 6;

function firestoreErrorCode(error: unknown): string | number | undefined {
  if (typeof error !== "object" || error === null || !("code" in error)) {
    return undefined;
  }
  const { code } = error as { code: unknown };
  return typeof code === "string" || typeof code === "number" ? code : undefined;
}

/** Detects Firestore's ALREADY_EXISTS (gRPC code 6) rejection from `DocumentReference.create`. */
export function isAlreadyExistsError(error: unknown): boolean {
  const code = firestoreErrorCode(error);
  if (typeof code === "number") return code === FIRESTORE_ALREADY_EXISTS;
  if (typeof code !== "string") return false;
  const normalized = code.toLowerCase().replaceAll("_", "-");
  return (
    normalized === "already-exists" || normalized === String(FIRESTORE_ALREADY_EXISTS)
  );
}

/** Removes properties whose value is `undefined`; Firestore rejects undefined field values. */
function stripUndefined(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripUndefined);
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, entry]) => entry !== undefined)
      .map(([key, entry]) => [key, stripUndefined(entry)]);
    return Object.fromEntries(entries);
  }
  return value;
}

export type CollectionStore<T extends object> = {
  readonly collectionName: string;
  /** Reads every document in the collection and validates it against the document schema. */
  list(): Promise<T[]>;
  /** Reads one document by ID, or `null` when it does not exist. */
  get(id: string): Promise<T | null>;
  /** Creates a document that must not exist yet; throws a 409 conflict when the ID is taken. */
  create(id: string, data: Record<string, unknown>): Promise<T>;
  /** Replaces an existing document and preserves `createdAt`; returns `null` when it is missing. */
  replace(id: string, data: Record<string, unknown>): Promise<T | null>;
  /** Deletes a document; returns whether it existed. */
  remove(id: string): Promise<boolean>;
};

/**
 * Typed wrapper around a single Firestore collection. It centralises the shared
 * mechanics (ID handling, schema validation of stored documents, timestamps and
 * already-exists mapping) so resource services stay small.
 */
export function createCollectionStore<T extends object>(options: {
  db: Firestore;
  collectionName: string;
  schema: z.ZodType<T>;
}): CollectionStore<T> {
  const { db, collectionName, schema } = options;

  function parseStoredDocument(id: string, data: Record<string, unknown>): T {
    const result = schema.safeParse(data);
    if (!result.success) {
      const issues = result.error.issues
        .map((issue) => {
          const path = issue.path.length > 0 ? issue.path.map(String).join(".") : "(document)";
          return `${path}: ${issue.message}`;
        })
        .join("; ");
      throw new Error(
        `Stored document "${collectionName}/${id}" failed validation: ${issues}`,
      );
    }
    return result.data;
  }

  function parseSnapshot(snapshot: DocumentSnapshot): T | null {
    if (!snapshot.exists) return null;
    return parseStoredDocument(snapshot.id, snapshot.data() ?? {});
  }

  return {
    collectionName,
    async list() {
      const snapshot = await db.collection(collectionName).get();
      return snapshot.docs.map((doc) => parseStoredDocument(doc.id, doc.data() ?? {}));
    },
    async get(id) {
      return parseSnapshot(await db.collection(collectionName).doc(id).get());
    },
    async create(id, data) {
      const now = new Date().toISOString();
      const stored = stripUndefined({ ...data, createdAt: now, updatedAt: now }) as Record<
        string,
        unknown
      >;
      try {
        await db.collection(collectionName).doc(id).create(stored);
      } catch (error) {
        if (isAlreadyExistsError(error)) {
          throw ApiError.conflict(`${collectionName} document "${id}" already exists.`);
        }
        throw error;
      }
      return parseStoredDocument(id, stored);
    },
    async replace(id, data) {
      const ref = db.collection(collectionName).doc(id);
      const snapshot = await ref.get();
      if (!snapshot.exists) return null;
      const existing = snapshot.data() ?? {};
      const now = new Date().toISOString();
      const createdAt = typeof existing.createdAt === "string" ? existing.createdAt : now;
      const stored = stripUndefined({ ...data, createdAt, updatedAt: now }) as Record<
        string,
        unknown
      >;
      await ref.set(stored);
      return parseStoredDocument(id, stored);
    },
    async remove(id) {
      const ref = db.collection(collectionName).doc(id);
      const snapshot = await ref.get();
      if (!snapshot.exists) return false;
      await ref.delete();
      return true;
    },
  };
}
