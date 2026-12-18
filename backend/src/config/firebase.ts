
import "dotenv/config";

import {
  cert,
  getApp,
  getApps,
  initializeApp,
  type Credential,
  type ServiceAccount,
} from "firebase-admin/app";

import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

const projectId = process.env.FIREBASE_PROJECT_ID;
const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
const isProduction =
  process.env.NODE_ENV === "production" ||
  process.env.RENDER === "true" ||
  Boolean(process.env.RENDER_SERVICE_ID);
const credentialPath = isProduction
  ? undefined
  : process.env.FIREBASE_SERVICE_ACCOUNT_PATH?.trim() ||
    process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim();

if (!projectId) {
  throw new Error("FIREBASE_PROJECT_ID is missing");
}

let credential: Credential;

if (serviceAccountJson) {
  let parsedServiceAccount: unknown;

  try {
    parsedServiceAccount = JSON.parse(serviceAccountJson);
  } catch {
    throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON must contain valid JSON");
  }

  if (
    typeof parsedServiceAccount !== "object" ||
    parsedServiceAccount === null ||
    Array.isArray(parsedServiceAccount) ||
    typeof (parsedServiceAccount as Record<string, unknown>).private_key !==
      "string"
  ) {
    throw new Error(
      "FIREBASE_SERVICE_ACCOUNT_JSON must contain a service account with a string private_key",
    );
  }

  const serviceAccount = parsedServiceAccount as ServiceAccount & {
    private_key: string;
  };
  serviceAccount.private_key = serviceAccount.private_key.replace(/\\n/g, "\n");
  credential = cert(serviceAccount);
} else if (credentialPath) {
  credential = cert(credentialPath);
} else {
  throw new Error(
    isProduction
      ? "Firebase credentials are missing. Set FIREBASE_SERVICE_ACCOUNT_JSON for production; FIREBASE_SERVICE_ACCOUNT_PATH or GOOGLE_APPLICATION_CREDENTIALS are only supported for local development."
      : "Firebase credentials are missing. Set FIREBASE_SERVICE_ACCOUNT_JSON, FIREBASE_SERVICE_ACCOUNT_PATH, or GOOGLE_APPLICATION_CREDENTIALS.",
  );
}

const firebaseApp =
  getApps().length > 0
    ? getApp()
    : initializeApp({
        credential,
        projectId,
      });

export const db = getFirestore(firebaseApp);

// Firebase Authentication shares the already-initialised app above.
export const auth = getAuth(firebaseApp);
