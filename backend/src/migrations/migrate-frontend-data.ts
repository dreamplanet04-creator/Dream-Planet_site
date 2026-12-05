import type { DocumentData, Firestore } from "firebase-admin/firestore";
import type { z } from "zod";
import { loadFrontendSource } from "./frontend-source.js";
import { createMigrationSchemas } from "./schemas.js";

const COLLECTIONS = {
  destinations: "destinations",
  packages: "packages",
  departureCities: "departureCities",
  media: "media",
} as const;

const FIRESTORE_BATCH_LIMIT = 500;

type CollectionName = keyof typeof COLLECTIONS;
type MigrationRecord = {
  collection: CollectionName;
  id: string;
  data: DocumentData;
};

type ValidationFailure = {
  collection: CollectionName;
  index: number;
  id?: string;
  errors: string[];
};

type MigrationPlan = {
  records: MigrationRecord[];
  validationFailures: ValidationFailure[];
  referenceFailures: string[];
  duplicateIds: string[];
  sourceCounts: Record<CollectionName, number>;
};

export type MigrationReport = {
  mode: "dry-run" | "apply";
  status:
    | "ready"
    | "blocked"
    | "completed"
    | "completed-with-issues"
    | "completed-with-unknown-outcomes";
  sourceCounts: Record<CollectionName, number>;
  plannedCounts: Record<CollectionName, number>;
  plannedDocuments: string[];
  validationFailures: ValidationFailure[];
  referenceFailures: string[];
  duplicateIds: string[];
  conflicts: string[];
  raceConflicts: string[];
  firestoreReadErrors: string[];
  created: string[];
  confirmedFailures: { documentPaths: string[]; error: string }[];
  unknownOutcomes: { documentPaths: string[]; error: string }[];
  reconciliationRequiredPaths: string[];
  writeSummary: {
    attemptedDocuments: number;
    confirmedSuccessDocuments: number;
    confirmedFailureDocuments: number;
    unknownOutcomeDocuments: number;
  };
};

function toDocumentData<T extends object>(value: T): DocumentData {
  return { ...value };
}

function validateCollection<T extends object>(
  collection: CollectionName,
  values: unknown[],
  schema: z.ZodType<T>,
  getId: (record: T) => string,
  records: MigrationRecord[],
  failures: ValidationFailure[],
): T[] {
  const parsed: T[] = [];
  values.forEach((value, index) => {
    const result = schema.safeParse(value);
    if (!result.success) {
      failures.push({
        collection,
        index,
        ...(typeof value === "object" &&
        value !== null &&
        "slug" in value &&
        typeof value.slug === "string"
          ? { id: value.slug }
          : {}),
        errors: result.error.issues.map((issue) => {
          const path = issue.path.length ? issue.path.join(".") : "(record)";
          return `${path}: ${issue.message}`;
        }),
      });
      return;
    }
    parsed.push(result.data);
    records.push({
      collection,
      id: getId(result.data),
      data: toDocumentData(result.data),
    });
  });
  return parsed;
}

function duplicateDocumentIds(source: {
  destinations: unknown[];
  packages: unknown[];
  departureCities: unknown[];
  images: { key: string; sourcePath: string }[];
}): string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  const collections: [CollectionName, unknown[], "slug" | "key"][] = [
    ["destinations", source.destinations, "slug"],
    ["packages", source.packages, "slug"],
    ["departureCities", source.departureCities, "slug"],
    ["media", source.images, "key"],
  ];
  for (const [collection, values, idField] of collections) {
    for (const value of values) {
      if (typeof value !== "object" || value === null || !(idField in value)) continue;
      const id = (value as Record<string, unknown>)[idField];
      if (typeof id !== "string" || !id) continue;
      const path = `${COLLECTIONS[collection]}/${id}`;
      if (seen.has(path)) duplicates.add(path);
      seen.add(path);
    }
  }
  return [...duplicates];
}

async function buildMigrationPlan(): Promise<MigrationPlan> {
  const source = await loadFrontendSource();
  const schemas = createMigrationSchemas(source.images.map(({ key }) => key));
  const records: MigrationRecord[] = [];
  const validationFailures: ValidationFailure[] = [];

  const destinations = validateCollection(
    "destinations",
    source.destinations,
    schemas.destinationSchema,
    (record) => record.slug,
    records,
    validationFailures,
  );
  const packages = validateCollection(
    "packages",
    source.packages,
    schemas.packageSchema,
    (record) => record.slug,
    records,
    validationFailures,
  );
  const departureCities = validateCollection(
    "departureCities",
    source.departureCities,
    schemas.departureCitySchema,
    (record) => record.slug,
    records,
    validationFailures,
  );

  const mediaValues = source.images.map(({ key, sourcePath }) => ({
    key,
    sourcePath,
    objectKey: `media/site/${key}/${sourcePath.split("/").at(-1)}`,
    url: null,
  }));
  validateCollection(
    "media",
    mediaValues,
    schemas.mediaSchema,
    (record) => record.key,
    records,
    validationFailures,
  );

  const imageKeys = new Set(source.images.map(({ key }) => key));
  const destinationSlugs = new Set(destinations.map(({ slug }) => slug));
  const departureSlugs = new Set(departureCities.map(({ slug }) => slug));
  const referenceFailures: string[] = [];

  for (const destination of destinations) {
    if (!imageKeys.has(destination.image)) {
      referenceFailures.push(
        `destinations/${destination.slug}.image references unknown image key "${destination.image}".`,
      );
    }
  }
  for (const city of departureCities) {
    if (city.image && !imageKeys.has(city.image)) {
      referenceFailures.push(
        `departureCities/${city.slug}.image references unknown image key "${city.image}".`,
      );
    }
  }
  for (const pkg of packages) {
    if (!destinationSlugs.has(pkg.destination)) {
      referenceFailures.push(
        `packages/${pkg.slug}.destination references unknown destination slug "${pkg.destination}".`,
      );
    }
    for (const citySlug of pkg.departures ?? []) {
      if (!departureSlugs.has(citySlug)) {
        referenceFailures.push(
          `packages/${pkg.slug}.departures references unknown departure city slug "${citySlug}".`,
        );
      }
    }
    for (const imageKey of [pkg.image, ...pkg.gallery]) {
      if (!imageKeys.has(imageKey)) {
        referenceFailures.push(
          `packages/${pkg.slug} references unknown image key "${imageKey}".`,
        );
      }
    }
  }

  const duplicateIds = duplicateDocumentIds(source);
  return {
    records,
    validationFailures,
    referenceFailures,
    duplicateIds,
    sourceCounts: {
      destinations: source.destinations.length,
      packages: source.packages.length,
      departureCities: source.departureCities.length,
      media: source.images.length,
    },
  };
}

function plannedCounts(records: MigrationRecord[]): Record<CollectionName, number> {
  return {
    destinations: records.filter((record) => record.collection === "destinations").length,
    packages: records.filter((record) => record.collection === "packages").length,
    departureCities: records.filter((record) => record.collection === "departureCities").length,
    media: records.filter((record) => record.collection === "media").length,
  };
}

function emptyReport(plan: MigrationPlan, mode: MigrationReport["mode"]): MigrationReport {
  return {
    mode,
    status:
      plan.validationFailures.length || plan.referenceFailures.length || plan.duplicateIds.length
        ? "blocked"
        : "ready",
    sourceCounts: plan.sourceCounts,
    plannedCounts: plannedCounts(plan.records),
    plannedDocuments: plan.records.map(
      (record) => `${COLLECTIONS[record.collection]}/${record.id}`,
    ),
    validationFailures: plan.validationFailures,
    referenceFailures: plan.referenceFailures,
    duplicateIds: plan.duplicateIds,
    conflicts: [],
    raceConflicts: [],
    firestoreReadErrors: [],
    created: [],
    confirmedFailures: [],
    unknownOutcomes: [],
    reconciliationRequiredPaths: [],
    writeSummary: {
      attemptedDocuments: 0,
      confirmedSuccessDocuments: 0,
      confirmedFailureDocuments: 0,
      unknownOutcomeDocuments: 0,
    },
  };
}

async function findConflicts(
  firestore: Firestore,
  records: MigrationRecord[],
): Promise<string[]> {
  const snapshots = await Promise.all(
    records.map((record) =>
      firestore.collection(COLLECTIONS[record.collection]).doc(record.id).get(),
    ),
  );
  return snapshots
    .filter((snapshot) => snapshot.exists)
    .map((snapshot) => snapshot.ref.path);
}

function firestoreErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Unknown Firestore error.";
}

function firestoreErrorCode(error: unknown): string | number | undefined {
  if (typeof error !== "object" || error === null || !("code" in error)) return undefined;
  const { code } = error;
  return typeof code === "string" || typeof code === "number" ? code : undefined;
}

function isConfirmedFirestoreRejection(error: unknown): boolean {
  const code = firestoreErrorCode(error);
  const definiteCodes = new Set([
    "already-exists",
    "invalid-argument",
    "not-found",
    "permission-denied",
    "resource-exhausted",
    "failed-precondition",
    "out-of-range",
    "unimplemented",
    "aborted",
    "unauthenticated",
  ]);
  if (typeof code === "string") {
    const normalized = code.toLowerCase().replaceAll("_", "-");
    if (definiteCodes.has(normalized)) return true;
    const numericCode = Number(normalized);
    return Number.isInteger(numericCode) && [3, 5, 6, 7, 8, 9, 10, 11, 12, 16].includes(numericCode);
  }
  return typeof code === "number" && [3, 5, 6, 7, 8, 9, 10, 11, 12, 16].includes(code);
}

function isAlreadyExists(error: unknown): boolean {
  const code = firestoreErrorCode(error);
  return (
    code === 6 ||
    (typeof code === "string" &&
      ["6", "already-exists", "already_exists"].includes(code.toLowerCase()))
  );
}

function documentPaths(records: MigrationRecord[]): string[] {
  return records.map((record) => `${COLLECTIONS[record.collection]}/${record.id}`);
}

export async function migrateFrontendData(
  firestore: Firestore,
  mode: unknown = "dry-run",
): Promise<MigrationReport> {
  if (mode !== "dry-run" && mode !== "apply") {
    throw new Error(`Unsupported migration mode "${String(mode)}"; use "dry-run" or "apply".`);
  }
  const plan = await buildMigrationPlan();
  const report = emptyReport(plan, mode);
  if (report.status === "blocked") return report;

  try {
    report.conflicts = await findConflicts(firestore, plan.records);
  } catch (error) {
    report.status = "blocked";
    report.firestoreReadErrors.push(firestoreErrorMessage(error));
    return report;
  }
  if (mode !== "apply") return report;

  const conflictSet = new Set(report.conflicts);
  const writableRecords = plan.records.filter(
    (record) =>
      !conflictSet.has(`${COLLECTIONS[record.collection]}/${record.id}`),
  );

  for (let offset = 0; offset < writableRecords.length; offset += FIRESTORE_BATCH_LIMIT) {
    const batchRecords = writableRecords.slice(offset, offset + FIRESTORE_BATCH_LIMIT);
    const batch = firestore.batch();
    for (const record of batchRecords) {
      const ref = firestore.collection(COLLECTIONS[record.collection]).doc(record.id);
      batch.create(ref, record.data);
    }

    report.writeSummary.attemptedDocuments += batchRecords.length;
    try {
      await batch.commit();
      report.created.push(...documentPaths(batchRecords));
      report.writeSummary.confirmedSuccessDocuments += batchRecords.length;
    } catch (error) {
      const paths = documentPaths(batchRecords);
      if (isConfirmedFirestoreRejection(error)) {
        report.confirmedFailures.push({
          documentPaths: paths,
          error: firestoreErrorMessage(error),
        });
        report.writeSummary.confirmedFailureDocuments += batchRecords.length;

        if (isAlreadyExists(error)) {
          try {
            const existingAfterRejection = await findConflicts(firestore, batchRecords);
            report.raceConflicts.push(...existingAfterRejection);
          } catch (readError) {
            report.firestoreReadErrors.push(
              `Could not identify create-only conflict documents: ${firestoreErrorMessage(readError)}`,
            );
          }
        }
      } else {
        report.unknownOutcomes.push({
          documentPaths: paths,
          error: firestoreErrorMessage(error),
        });
        report.reconciliationRequiredPaths.push(...paths);
        report.writeSummary.unknownOutcomeDocuments += batchRecords.length;
      }
    }
  }

  report.status = report.writeSummary.unknownOutcomeDocuments
    ? "completed-with-unknown-outcomes"
    : report.confirmedFailures.length || report.conflicts.length || report.raceConflicts.length
      ? "completed-with-issues"
      : "completed";
  return report;
}

export async function createFrontendMigrationReport(): Promise<MigrationReport> {
  const plan = await buildMigrationPlan();
  return emptyReport(plan, "dry-run");
}
