import assert from "node:assert/strict";
import test from "node:test";
import { createFrontendMigrationReport, migrateFrontendData } from "../src/migrations/migrate-frontend-data.ts";
import {
  extractExportedLiteral,
  loadFrontendSource,
} from "../src/migrations/frontend-source.ts";
import { createMigrationSchemas } from "../src/migrations/schemas.ts";

test("TypeScript AST extraction preserves escaped literals and rejects expressions", () => {
  const fixture = String.raw`export const sample = ["A\n\u2605\x21", 1_234, true, false, { nested: ["x"] }] as const;`;
  assert.deepEqual(extractExportedLiteral("fixture.ts", fixture, "sample"), [
    "A\n★!",
    1234,
    true,
    false,
    { nested: ["x"] },
  ]);
  assert.throws(
    () => extractExportedLiteral("fixture.ts", "export const sample = [loadValue()];", "sample"),
    /Dynamic expressions are unsupported/,
  );
});

test("all frontend exports validate and retain current catalog values", async () => {
  const source = await loadFrontendSource();
  const schemas = createMigrationSchemas(source.images.map(({ key }) => key));
  const destinations = source.destinations.map((value) => schemas.destinationSchema.parse(value));
  const packages = source.packages.map((value) => schemas.packageSchema.parse(value));
  const cities = source.departureCities.map((value) => schemas.departureCitySchema.parse(value));

  assert.equal(destinations.length, 9);
  assert.equal(packages.length, 9);
  assert.equal(cities.length, 11);
  assert.equal(source.images.length, 25);
  assert.deepEqual(destinations, source.destinations);
  assert.deepEqual(packages, source.packages);
  assert.deepEqual(cities, source.departureCities);
  assert.equal(new Set(source.images.map(({ key }) => key)).size, 25);
  assert.equal(new Set(source.images.map(({ sourcePath }) => sourcePath)).size, 25);

  const dubai = packages.find(({ slug }) => slug === "dubai-abu-dhabi-group-tour");
  assert.equal(dubai.price, 123000);
  assert.equal(dubai.priceNote, "per person, all-inclusive with return airfare from Mumbai");
  assert.deepEqual(dubai.itinerary[0], {
    title: "Arrival in Dubai · Marina Dhow Cruise",
    text: "Arrive at Dubai International Airport, meet our representative and transfer to the hotel for lunch and check-in. In the evening, cruise the Dubai Marina on a dhow with dinner and skyline views.",
  });
  assert.deepEqual(dubai.inclusions[0], "Return airfare from Mumbai (BOM)");
  assert.deepEqual(dubai.exclusions[0], "Personal expenses such as laundry, calls and shopping");

  const kashmir = packages.find(({ slug }) => slug === "kashmir-paradise-escape");
  assert.equal(Object.hasOwn(kashmir, "fromItinerary"), false);
  assert.deepEqual(kashmir.departures, [
    "mumbai",
    "delhi",
    "ahmedabad",
    "bengaluru",
    "hyderabad",
    "kolkata",
    "pune",
    "jaipur",
  ]);
  assert.equal(source.images[0].key, "hero");
  assert.equal(source.images[0].sourcePath, "src/assets/img/hero.jpg");
});

function createFakeFirestore(commitBehavior) {
  const documents = new Map();
  let batchCalls = 0;
  let commitCalls = 0;
  let readCalls = 0;

  const firestore = {
    collection(name) {
      return {
        doc(id) {
          const path = `${name}/${id}`;
          return {
            path,
            async get() {
              readCalls++;
              return { exists: documents.has(path), ref: { path } };
            },
          };
        },
      };
    },
    batch() {
      batchCalls++;
      const entries = [];
      return {
        create(ref, data) {
          entries.push({ path: ref.path, data });
          return this;
        },
        async commit() {
          commitCalls++;
          await commitBehavior?.(entries, documents);
          for (const { path } of entries) {
            if (documents.has(path)) {
              throw Object.assign(new Error("already exists"), { code: "already-exists" });
            }
          }
          for (const entry of entries) documents.set(entry.path, entry.data);
        },
      };
    },
  };

  return {
    firestore,
    documents,
    get batchCalls() {
      return batchCalls;
    },
    get commitCalls() {
      return commitCalls;
    },
    get readCalls() {
      return readCalls;
    },
  };
}

test("dry-run reads for conflicts but never creates or commits a batch", async () => {
  const fake = createFakeFirestore();
  const report = await migrateFrontendData(fake.firestore, "dry-run");

  assert.equal(report.status, "ready");
  assert.equal(report.plannedDocuments.length, 54);
  assert.equal(fake.readCalls, 54);
  assert.equal(fake.batchCalls, 0);
  assert.equal(fake.commitCalls, 0);
  assert.equal(fake.documents.size, 0);
  assert.deepEqual(report.writeSummary, {
    attemptedDocuments: 0,
    confirmedSuccessDocuments: 0,
    confirmedFailureDocuments: 0,
    unknownOutcomeDocuments: 0,
  });
});

test("unsupported execution modes fail before Firestore access", async () => {
  const fake = createFakeFirestore();
  await assert.rejects(() => migrateFrontendData(fake.firestore, "preview"), /Unsupported migration mode/);
  assert.equal(fake.readCalls, 0);
  assert.equal(fake.batchCalls, 0);
  assert.equal(fake.commitCalls, 0);
});

test("create-only race is reported as a confirmed failure and race conflict", async () => {
  let raced = false;
  const fake = createFakeFirestore(async (entries, documents) => {
    if (!raced) {
      raced = true;
      documents.set(entries[0].path, { winner: "concurrent writer" });
      throw Object.assign(new Error("already exists"), { code: 6 });
    }
  });
  const report = await migrateFrontendData(fake.firestore, "apply");

  assert.equal(fake.commitCalls, 1);
  assert.equal(report.writeSummary.confirmedFailureDocuments, 54);
  assert.equal(report.writeSummary.unknownOutcomeDocuments, 0);
  assert.deepEqual(report.conflicts, []);
  assert.equal(report.raceConflicts.length, 1);
  assert.equal(report.confirmedFailures[0].documentPaths.length, 54);
  assert.equal(report.unknownOutcomes.length, 0);
});

test("ambiguous commit errors are reported as unknown, without conflict relabeling or retry", async () => {
  const fake = createFakeFirestore(async (entries, documents) => {
    for (const entry of entries) documents.set(entry.path, entry.data);
    throw Object.assign(new Error("connection lost after commit"), { code: 14 });
  });
  const report = await migrateFrontendData(fake.firestore, "apply");

  assert.equal(fake.commitCalls, 1);
  assert.equal(report.status, "completed-with-unknown-outcomes");
  assert.equal(report.writeSummary.confirmedSuccessDocuments, 0);
  assert.equal(report.writeSummary.confirmedFailureDocuments, 0);
  assert.equal(report.writeSummary.unknownOutcomeDocuments, 54);
  assert.equal(report.unknownOutcomes[0].documentPaths.length, 54);
  assert.equal(report.reconciliationRequiredPaths.length, 54);
  assert.deepEqual(report.conflicts, []);
  assert.deepEqual(report.raceConflicts, []);
  assert.equal(report.firestoreReadErrors.length, 0);
});

test("compiled migration report retains the full planned document count", async () => {
  const report = await createFrontendMigrationReport();
  assert.equal(report.status, "ready");
  assert.deepEqual(report.plannedCounts, {
    destinations: 9,
    packages: 9,
    departureCities: 11,
    media: 25,
  });
  assert.equal(report.plannedDocuments.length, 54);
});
