import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth, type Auth } from "firebase/auth";

/**
 * Firebase web-app settings for the public Website (project `dream-planet-6d8c4`).
 * Only public Web config values belong here — never OAuth client secrets or
 * Firebase Admin credentials. The Firebase Auth SDK keeps the single app instance
 * and its persisted session; this module only wraps that instance.
 */
export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
  storageBucket?: string;
  messagingSenderId?: string;
}

const env = import.meta.env as Record<string, string | undefined>;

function readEnv(key: string): string {
  return (env[key] ?? "").trim();
}

/** Reads the Firebase Web config from `VITE_FIREBASE_*`; null when incomplete. */
export function readFirebaseWebConfig(): FirebaseWebConfig | null {
  const apiKey = readEnv("VITE_FIREBASE_API_KEY");
  const authDomain = readEnv("VITE_FIREBASE_AUTH_DOMAIN");
  const projectId = readEnv("VITE_FIREBASE_PROJECT_ID");
  const appId = readEnv("VITE_FIREBASE_APP_ID");
  if (!apiKey || !authDomain || !projectId || !appId) return null;
  const config: FirebaseWebConfig = { apiKey, authDomain, projectId, appId };
  const storageBucket = readEnv("VITE_FIREBASE_STORAGE_BUCKET");
  const messagingSenderId = readEnv("VITE_FIREBASE_MESSAGING_SENDER_ID");
  if (storageBucket) config.storageBucket = storageBucket;
  if (messagingSenderId) config.messagingSenderId = messagingSenderId;
  return config;
}

/** True when the Firebase Web config is present, which enables Google sign-in. */
export function isFirebaseConfigured(): boolean {
  return readFirebaseWebConfig() !== null;
}

let cachedAuth: Auth | null = null;

/**
 * Lazily initialises the Website's single Firebase app and returns its Auth
 * instance. Reuses an existing app via `getApps()` so hot reloads never create
 * duplicate instances, and returns `null` on the server or when unconfigured.
 */
export function getFirebaseAuth(): Auth | null {
  if (typeof window === "undefined") return null;
  if (cachedAuth) return cachedAuth;
  const config = readFirebaseWebConfig();
  if (!config) return null;
  const app: FirebaseApp = getApps().length > 0 ? getApp() : initializeApp(config);
  cachedAuth = getAuth(app);
  return cachedAuth;
}
