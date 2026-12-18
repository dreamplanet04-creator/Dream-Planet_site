import type { Firestore } from "firebase-admin/firestore";
import { COLLECTIONS } from "./collections.js";

/**
 * Administrator allowlist: a document at `admins/{uid}` grants admin access to
 * that Firebase Authentication user. Every CRM request checks this on the
 * server, so revoking access only requires deleting the document.
 */
export function createAdminsService(db: Firestore) {
  return {
    async isAdmin(uid: string): Promise<boolean> {
      const snapshot = await db.collection(COLLECTIONS.admins).doc(uid).get();
      return snapshot.exists;
    },
  };
}

export type AdminsService = ReturnType<typeof createAdminsService>;
