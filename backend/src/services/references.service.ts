import type { Firestore } from "firebase-admin/firestore";
import { COLLECTIONS } from "./collections.js";

type StoredEntry = { id: string; data: Record<string, unknown> };

/** Tolerant numeric read: a missing or odd stored value counts as zero. */
function numberOrZero(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

async function readCollection(db: Firestore, collectionName: string): Promise<StoredEntry[]> {
  const snapshot = await db.collection(collectionName).get();
  return snapshot.docs.map((doc) => ({ id: doc.id, data: doc.data() ?? {} }));
}

/**
 * Read-only cross-collection checks. Write paths use these to reject dangling
 * references, and delete paths use them to refuse deleting content still in use.
 * Reads are tolerant (no schema parsing) so a single odd document cannot break them.
 */
export function createReferenceService(db: Firestore) {
  async function documentExists(collectionName: string, id: string): Promise<boolean> {
    const snapshot = await db.collection(collectionName).doc(id).get();
    return snapshot.exists;
  }

  return {
    mediaExists(key: string): Promise<boolean> {
      return documentExists(COLLECTIONS.media, key);
    },

    /** Raw media metadata used to verify a referenced media record (e.g. that it is a PDF). */
    async mediaDetails(
      key: string,
    ): Promise<{ objectKey: string; kind: string | null; contentType: string | null } | null> {
      const snapshot = await db.collection(COLLECTIONS.media).doc(key).get();
      if (!snapshot.exists) return null;
      const data = snapshot.data() ?? {};
      return {
        objectKey: typeof data.objectKey === "string" ? data.objectKey : "",
        kind: typeof data.kind === "string" ? data.kind : null,
        contentType: typeof data.contentType === "string" ? data.contentType : null,
      };
    },

    destinationExists(slug: string): Promise<boolean> {
      return documentExists(COLLECTIONS.destinations, slug);
    },

    packageExists(slug: string): Promise<boolean> {
      return documentExists(COLLECTIONS.packages, slug);
    },

    saleExists(id: string): Promise<boolean> {
      return documentExists(COLLECTIONS.sales, id);
    },

    /** Raw sale amounts used to check payments and deletes against the booking balance. */
    async saleDetails(
      id: string,
    ): Promise<{ saleAmount: number; advanceAmount: number } | null> {
      const snapshot = await db.collection(COLLECTIONS.sales).doc(id).get();
      if (!snapshot.exists) return null;
      const data = snapshot.data() ?? {};
      return {
        saleAmount: numberOrZero(data.saleAmount),
        advanceAmount: numberOrZero(data.advanceAmount),
      };
    },

    async paymentsUsingSale(saleId: string): Promise<string[]> {
      const payments = await readCollection(db, COLLECTIONS.payments);
      return payments
        .filter((entry) => entry.data.saleId === saleId)
        .map((entry) => `payments/${entry.id}`)
        .sort();
    },

    /**
     * Money already recorded against a sale by the `payments` collection. The sale's
     * own advance is counted separately by the caller, and `exceptPaymentId` leaves
     * the payment being edited out of the total.
     */
    async paymentsTotalForSale(saleId: string, exceptPaymentId?: string): Promise<number> {
      const payments = await readCollection(db, COLLECTIONS.payments);
      return payments
        .filter((entry) => entry.data.saleId === saleId && entry.id !== exceptPaymentId)
        .reduce((total, entry) => total + numberOrZero(entry.data.amount), 0);
    },

    departureCityExists(slug: string): Promise<boolean> {
      return documentExists(COLLECTIONS.departureCities, slug);
    },

    async packagesUsingDestination(slug: string): Promise<string[]> {
      const packages = await readCollection(db, COLLECTIONS.packages);
      return packages
        .filter((entry) => entry.data.destination === slug)
        .map((entry) => `packages/${entry.id}`)
        .sort();
    },

    async reviewsUsingDestination(slug: string): Promise<string[]> {
      const reviews = await readCollection(db, COLLECTIONS.reviews);
      return reviews
        .filter((entry) => entry.data.destinationId === slug)
        .map((entry) => `reviews/${entry.id}`)
        .sort();
    },

    async packagesUsingDepartureCity(slug: string): Promise<string[]> {
      const packages = await readCollection(db, COLLECTIONS.packages);
      return packages
        .filter((entry) => {
          const departures = entry.data.departures;
          return Array.isArray(departures) && departures.includes(slug);
        })
        .map((entry) => `packages/${entry.id}`)
        .sort();
    },

    async mediaUsages(key: string): Promise<string[]> {
      const [destinations, packages, cities, reviews, settings] = await Promise.all([
        readCollection(db, COLLECTIONS.destinations),
        readCollection(db, COLLECTIONS.packages),
        readCollection(db, COLLECTIONS.departureCities),
        readCollection(db, COLLECTIONS.reviews),
        readCollection(db, COLLECTIONS.settings),
      ]);
      const usages: string[] = [];
      for (const entry of destinations) {
        if (entry.data.image === key) usages.push(`destinations/${entry.id}`);
        if (entry.data.itineraryPdf === key) {
          usages.push(`destinations/${entry.id} (itinerary PDF)`);
        }
      }
      for (const entry of packages) {
        if (entry.data.image === key) usages.push(`packages/${entry.id} (image)`);
        const gallery = entry.data.gallery;
        if (Array.isArray(gallery) && gallery.includes(key)) {
          usages.push(`packages/${entry.id} (gallery)`);
        }
      }
      for (const entry of cities) {
        if (entry.data.image === key) usages.push(`departureCities/${entry.id}`);
      }
      for (const entry of reviews) {
        const images = entry.data.images;
        if (Array.isArray(images) && images.includes(key)) {
          usages.push(`reviews/${entry.id} (image)`);
        }
      }
      for (const entry of settings) {
        const seo = entry.data.seo;
        if (seo !== null && typeof seo === "object" && (seo as { image?: unknown }).image === key) {
          usages.push(`settings/${entry.id} (SEO image)`);
        }
      }
      return usages.sort();
    },
  };
}

export type ReferenceService = ReturnType<typeof createReferenceService>;
