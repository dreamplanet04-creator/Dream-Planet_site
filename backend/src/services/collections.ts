/**
 * Firestore collection names shared by the API services.
 * Catalog documents use their slug (media: their key) as the document ID.
 */
export const COLLECTIONS = {
  destinations: "destinations",
  packages: "packages",
  departureCities: "departureCities",
  media: "media",
  enquiries: "enquiries",
  formSettings: "formSettings",
  admins: "admins",
} as const;

export type CollectionName = (typeof COLLECTIONS)[keyof typeof COLLECTIONS];
