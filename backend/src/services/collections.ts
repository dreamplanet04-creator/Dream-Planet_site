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
  reviews: "reviews",
  sales: "sales",
  payments: "payments",
  confirmedClients: "confirmedClients",
  formSettings: "formSettings",
  settings: "settings",
  admins: "admins",
  visitorEvents: "visitorEvents",
  visitorUsers: "visitorUsers",
} as const;

export type CollectionName = (typeof COLLECTIONS)[keyof typeof COLLECTIONS];
