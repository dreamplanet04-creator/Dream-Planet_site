
import "dotenv/config";

import {
  cert,
  getApp,
  getApps,
  initializeApp,
} from "firebase-admin/app";

import { getFirestore } from "firebase-admin/firestore";

const projectId = process.env.FIREBASE_PROJECT_ID;
const credentialPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;

if (!projectId) {
  throw new Error("FIREBASE_PROJECT_ID is missing");
}

if (!credentialPath) {
  throw new Error("GOOGLE_APPLICATION_CREDENTIALS is missing");
}

const firebaseApp =
  getApps().length > 0
    ? getApp()
    : initializeApp({
        credential: cert(credentialPath),
        projectId,
      });

export const db = getFirestore(firebaseApp);
