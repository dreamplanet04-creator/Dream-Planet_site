// Website traveller authentication.
//
// Google sign-in uses Firebase Auth (`GoogleAuthProvider` + `signInWithPopup`) and
// Firebase's own persistence, rehydrated through `onAuthStateChanged`, so the
// visitor stays signed in after a refresh. Email and password registration/sign-in
// stay on the existing local account store in this browser, so both routes keep
// working until a Website accounts API exists.
//
// This module is Website-only: CRM administrator authentication lives in the CRM
// app (`CRM/screenshot-to-reality-main`) and is never shared or imported here.

import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
  type User as FirebaseUser,
} from "firebase/auth";
import { getFirebaseAuth, isFirebaseConfigured } from "@/lib/firebase";
import { trackSignOut } from "@/lib/analytics";

export type AuthProvider = "password" | "google";

/** Shown whenever a protected form needs a signed-in visitor. */
export const AUTH_REQUIRED_MESSAGE = "Please sign in to continue.";

export type AuthUser = {
  id: string;
  name: string;
  email: string;
  provider: AuthProvider;
  createdAt: string;
  avatarUrl?: string;
};

export type AuthSession = {
  user: AuthUser;
  issuedAt: string;
};

type Account = AuthUser & { salt: string; passwordHash: string };

const ACCOUNTS_KEY = "dp_auth_accounts";
const SESSION_KEY = "dp_auth_session";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** True once the public Firebase Web config exists, which enables Google sign-in. */
export const isGoogleConfigured: boolean = isFirebaseConfigured();

/** Error with a message that is safe to show in the form. */
export class AuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuthError";
  }
}

const id = () => "usr_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const normaliseEmail = (email: string) => email.trim().toLowerCase();

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "";
  return (first + last).toUpperCase() || "DP";
}

function readAccounts(): Account[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(ACCOUNTS_KEY) ?? "[]") as unknown;
    if (!Array.isArray(parsed)) return [];
    return (parsed as Partial<Account>[]).filter(
      (a): a is Account =>
        typeof a?.id === "string" &&
        typeof a.name === "string" &&
        typeof a.email === "string" &&
        typeof a.createdAt === "string" &&
        typeof a.salt === "string" &&
        typeof a.passwordHash === "string",
    );
  } catch {
    return [];
  }
}

function writeAccounts(accounts: Account[]) {
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
}

function toUser(account: Account): AuthUser {
  const user: AuthUser = {
    id: account.id,
    name: account.name,
    email: account.email,
    provider: account.provider === "google" ? "google" : "password",
    createdAt: account.createdAt,
  };
  if (account.avatarUrl) user.avatarUrl = account.avatarUrl;
  return user;
}

function randomSalt(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** FNV-1a fallback for environments without Web Crypto (older jsdom, insecure origins). */
function fallbackHash(value: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `fnv1a:${hash.toString(16).padStart(8, "0")}`;
}

async function hashPassword(password: string, salt: string): Promise<string> {
  const value = `${salt}:${password}`;
  const subtle = typeof crypto !== "undefined" ? crypto.subtle : undefined;
  if (!subtle) return fallbackHash(value);
  try {
    const digest = await subtle.digest("SHA-256", new TextEncoder().encode(value));
    return `sha256:${Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("")}`;
  } catch {
    return fallbackHash(value);
  }
}

function assertEmail(email: string) {
  if (!EMAIL_RE.test(email)) throw new AuthError("Please enter a valid email address.");
}

function parseSession(raw: string | null): AuthSession | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<AuthSession>;
    const user = value.user;
    if (!user || typeof user.id !== "string" || typeof user.email !== "string") return null;
    const parsedUser: AuthUser = {
      id: user.id,
      name: typeof user.name === "string" && user.name.trim() ? user.name : user.email,
      email: user.email,
      provider: user.provider === "google" ? "google" : "password",
      createdAt: typeof user.createdAt === "string" ? user.createdAt : new Date().toISOString(),
    };
    if (typeof user.avatarUrl === "string" && user.avatarUrl) parsedUser.avatarUrl = user.avatarUrl;
    return {
      user: parsedUser,
      issuedAt: typeof value.issuedAt === "string" ? value.issuedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

// useSyncExternalStore needs getSession() to return the same object until the session
// actually changes, so the local session is memoised against its stored raw value and
// the Firebase session is replaced only when its signed-in user changes.
let cachedRaw: string | null | undefined;
let cachedSession: AuthSession | null = null;
let firebaseSession: AuthSession | null = null;
let firebaseStarted = false;
let firebaseReady = false;
const listeners = new Set<() => void>();
let storageBound = false;

function emit(): void {
  for (const notify of listeners) notify();
}

function readLocalSession(): AuthSession | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(SESSION_KEY);
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedSession = parseSession(raw);
  }
  return cachedSession;
}

function clearLocalSessionStorage(): void {
  if (typeof window !== "undefined") localStorage.removeItem(SESSION_KEY);
  cachedRaw = null;
  cachedSession = null;
}

function sameUser(a: AuthUser, b: AuthUser): boolean {
  return (
    a.id === b.id &&
    a.name === b.name &&
    a.email === b.email &&
    a.provider === b.provider &&
    a.createdAt === b.createdAt &&
    (a.avatarUrl ?? "") === (b.avatarUrl ?? "")
  );
}

function firebaseUserToAuthUser(user: FirebaseUser): AuthUser {
  const email = (user.email ?? "").trim();
  const displayName = (user.displayName ?? "").trim();
  const name = displayName || email.split("@")[0] || "Traveller";
  const creationTime = user.metadata?.creationTime;
  const createdAt =
    creationTime && !Number.isNaN(new Date(creationTime).getTime())
      ? new Date(creationTime).toISOString()
      : new Date().toISOString();
  const providerIds = (user.providerData ?? []).map((entry) => entry.providerId);
  const provider: AuthProvider = providerIds.includes("google.com") ? "google" : "password";
  const mapped: AuthUser = { id: user.uid, name, email, provider, createdAt };
  if (user.photoURL) mapped.avatarUrl = user.photoURL;
  return mapped;
}

/** Stores a freshly authenticated Firebase profile and notifies subscribers. */
function setFirebaseSession(user: AuthUser): void {
  firebaseReady = true;
  if (!firebaseSession || !sameUser(firebaseSession.user, user)) {
    firebaseSession = { user, issuedAt: new Date().toISOString() };
  }
  clearLocalSessionStorage();
  emit();
}

/** Applies an `onAuthStateChanged` emission to the reactive session. */
function applyFirebaseUser(user: FirebaseUser | null): void {
  firebaseReady = true;
  if (!user) {
    if (firebaseSession) firebaseSession = null;
    emit();
    return;
  }
  const nextUser = firebaseUserToAuthUser(user);
  if (firebaseSession && sameUser(firebaseSession.user, nextUser)) {
    emit();
    return;
  }
  firebaseSession = { user: nextUser, issuedAt: new Date().toISOString() };
  // A Firebase session replaces any local email/password session on this device.
  clearLocalSessionStorage();
  emit();
}

/** Starts the single Firebase auth listener that restores the persisted session. */
function ensureFirebaseStarted(): void {
  if (firebaseStarted || typeof window === "undefined") return;
  firebaseStarted = true;
  const auth = getFirebaseAuth();
  if (!auth) {
    firebaseReady = true;
    return;
  }
  onAuthStateChanged(auth, applyFirebaseUser);
}

export function getSession(): AuthSession | null {
  if (typeof window === "undefined") return null;
  if (isFirebaseConfigured()) return firebaseSession;
  return readLocalSession() ?? firebaseSession;
}

/**
 * True once the session is known: either a session exists, Firebase is not
 * configured, or Firebase has emitted its initial auth state.
 */
export function getAuthReady(): boolean {
  if (typeof window === "undefined") return false;
  if (getSession()) return true;
  if (!isFirebaseConfigured()) return true;
  return firebaseReady;
}

/**
 * Subscribes to session changes: Firebase's restored/signed-out state and local
 * email sessions changed in another browser tab.
 */
export function subscribe(listener: () => void): () => void {
  if (!storageBound && typeof window !== "undefined") {
    storageBound = true;
    window.addEventListener("storage", (event) => {
      if (event.key === null || event.key === SESSION_KEY) emit();
    });
  }
  ensureFirebaseStarted();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function saveLocalSession(session: AuthSession | null) {
  if (typeof window === "undefined") return;
  if (session) {
    const raw = JSON.stringify(session);
    localStorage.setItem(SESSION_KEY, raw);
    cachedRaw = raw;
    cachedSession = session;
  } else {
    clearLocalSessionStorage();
  }
  emit();
}

/** Creates a local account (email + password) when Firebase is not configured. */
async function localSignUp(
  cleanName: string,
  cleanEmail: string,
  password: string,
): Promise<AuthUser> {
  const accounts = readAccounts();
  if (accounts.some((account) => account.email === cleanEmail)) {
    throw new AuthError("An account with this email already exists. Try signing in instead.");
  }

  const salt = randomSalt();
  const account: Account = {
    id: id(),
    name: cleanName,
    email: cleanEmail,
    provider: "password",
    createdAt: new Date().toISOString(),
    salt,
    passwordHash: await hashPassword(password, salt),
  };
  writeAccounts([...accounts, account]);
  saveLocalSession({ user: toUser(account), issuedAt: new Date().toISOString() });
  return toUser(account);
}

/** Signs in with the email + password saved on this device when Firebase is off. */
async function localSignIn(cleanEmail: string, password: string): Promise<AuthUser> {
  const account = readAccounts().find(
    (candidate) => candidate.email === cleanEmail && candidate.provider === "password",
  );
  if (!account) {
    throw new AuthError("We couldn't find an account with that email. Create one instead?");
  }
  if ((await hashPassword(password, account.salt)) !== account.passwordHash) {
    throw new AuthError("That password doesn't match. Please try again.");
  }
  saveLocalSession({ user: toUser(account), issuedAt: new Date().toISOString() });
  return toUser(account);
}

type FirebaseAuthClient = NonNullable<ReturnType<typeof getFirebaseAuth>>;

/**
 * Moves an account created by the old browser-local store into Firebase Auth on
 * its first sign-in, so existing email/password accounts keep working.
 */
async function migrateLocalAccount(
  auth: FirebaseAuthClient,
  cleanEmail: string,
  password: string,
): Promise<AuthUser | null> {
  const account = readAccounts().find(
    (candidate) => candidate.email === cleanEmail && candidate.provider === "password",
  );
  if (!account) return null;
  if ((await hashPassword(password, account.salt)) !== account.passwordHash) return null;

  try {
    const credential = await createUserWithEmailAndPassword(auth, cleanEmail, password);
    try {
      await updateProfile(credential.user, { displayName: account.name });
    } catch {
      // The display name is cosmetic; the migrated account is still usable.
    }
    writeAccounts(readAccounts().filter((candidate) => candidate.email !== cleanEmail));
    const mapped = firebaseUserToAuthUser(credential.user);
    const user = mapped.name === account.name ? mapped : { ...mapped, name: account.name };
    setFirebaseSession(user);
    return user;
  } catch {
    return null;
  }
}

/** Creates an email + password account and signs the visitor in. */
export async function signUp({
  name,
  email,
  password,
}: {
  name: string;
  email: string;
  password: string;
}): Promise<AuthUser> {
  const cleanName = name.trim();
  const cleanEmail = normaliseEmail(email);
  if (cleanName.length < 2) throw new AuthError("Please tell us your name.");
  assertEmail(cleanEmail);
  if (password.length < 8) throw new AuthError("Use at least 8 characters for your password.");

  const auth = getFirebaseAuth();
  if (!auth) return localSignUp(cleanName, cleanEmail, password);
  ensureFirebaseStarted();

  try {
    const credential = await createUserWithEmailAndPassword(auth, cleanEmail, password);
    try {
      await updateProfile(credential.user, { displayName: cleanName });
    } catch {
      // The display name is cosmetic; the account is already authenticated.
    }
    const mapped = firebaseUserToAuthUser(credential.user);
    const user = mapped.name === cleanName ? mapped : { ...mapped, name: cleanName };
    setFirebaseSession(user);
    return user;
  } catch (error) {
    throw new AuthError(emailAuthErrorMessage(error));
  }
}

/** Signs in with an email + password Firebase account. */
export async function signIn({
  email,
  password,
}: {
  email: string;
  password: string;
}): Promise<AuthUser> {
  const cleanEmail = normaliseEmail(email);
  assertEmail(cleanEmail);
  if (!password) throw new AuthError("Please enter your password.");

  const auth = getFirebaseAuth();
  if (!auth) return localSignIn(cleanEmail, password);
  ensureFirebaseStarted();

  try {
    const credential = await signInWithEmailAndPassword(auth, cleanEmail, password);
    const user = firebaseUserToAuthUser(credential.user);
    setFirebaseSession(user);
    return user;
  } catch (error) {
    const migrated = await migrateLocalAccount(auth, cleanEmail, password);
    if (migrated) return migrated;
    throw new AuthError(emailAuthErrorMessage(error));
  }
}

/**
 * Signs the visitor out of Firebase and clears any local fallback session.
 * Local fallback accounts stay on the device so the visitor can sign back in.
 */
export async function signOut(): Promise<void> {
  // Read the ID token before the session disappears so the sign-out can still be
  // reported to the analytics collector; `requestIdToken` grabs the user synchronously,
  // so awaiting it later is safe even though Firebase clears `currentUser` below.
  const analyticsToken = requestIdToken(false).catch(() => null);
  // Clear the visible session first so the header reacts immediately.
  clearLocalSessionStorage();
  firebaseSession = null;
  emit();
  // Local-only (non-Firebase) sessions have no token, so this sends nothing for them.
  void trackSignOut(analyticsToken);
  const auth = getFirebaseAuth();
  if (!auth) return;
  try {
    await firebaseSignOut(auth);
  } catch {
    throw new AuthError("Couldn't sign out. Please try again.");
  }
}

function readFirebaseErrorCode(error: unknown): string {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === "string") return code;
  }
  return "";
}

/** Visitor-facing wording for Firebase Google popup failures. */
export const GOOGLE_AUTH_MESSAGES: Record<string, string> = {
  "auth/popup-closed-by-user": "Google sign-in was cancelled.",
  "auth/cancelled-popup-request": "Google sign-in was cancelled.",
  "auth/popup-blocked":
    "Your browser blocked the Google sign-in popup. Allow popups for this site and try again.",
  "auth/account-exists-with-different-credential":
    "An account already exists with this email using another sign-in method. Try signing in with email instead.",
  "auth/operation-not-allowed": "Google sign-in isn't enabled for this Firebase project yet.",
  "auth/unauthorized-domain":
    "This domain isn't allowed for Google sign-in. Add it in the Firebase console.",
  "auth/network-request-failed":
    "Can't reach Google to sign in. Check your internet connection and try again.",
  "auth/too-many-requests": "Too many sign-in attempts. Please wait a few minutes and try again.",
  "auth/user-disabled": "This account has been disabled. Please contact Dream Planet.",
  "auth/web-storage-unsupported":
    "This browser is blocking storage, so Google sign-in can't keep you signed in. Enable site data and try again.",
  "auth/invalid-api-key":
    "The Firebase settings for this website are invalid. Check the VITE_FIREBASE_* values.",
  "auth/api-key-not-valid.-please-pass-a-valid-api-key.":
    "The Firebase settings for this website are invalid. Check the VITE_FIREBASE_* values.",
};

export function googleAuthErrorMessage(error: unknown): string {
  if (error instanceof AuthError) return error.message;
  const code = readFirebaseErrorCode(error);
  return GOOGLE_AUTH_MESSAGES[code] ?? "Google sign-in didn't complete. Please try again.";
}

/** Visitor-facing wording for Firebase email/password failures. */
export const EMAIL_AUTH_MESSAGES: Record<string, string> = {
  "auth/invalid-credential":
    "Email or password is incorrect. Please try again or create an account.",
  "auth/wrong-password": "That password doesn't match. Please try again.",
  "auth/user-not-found": "We couldn't find an account with that email. Create one instead?",
  "auth/invalid-email": "Please enter a valid email address.",
  "auth/missing-password": "Please enter your password.",
  "auth/email-already-in-use": "An account with this email already exists. Try signing in instead.",
  "auth/weak-password": "Use at least 8 characters for your password.",
  "auth/operation-not-allowed":
    "Email and password sign-in isn't enabled for this Firebase project yet.",
  "auth/unauthorized-domain":
    "This domain isn't allowed for Firebase sign-in. Add it in the Firebase console.",
  "auth/network-request-failed":
    "Can't reach Firebase to sign in. Check your internet connection and try again.",
  "auth/too-many-requests": "Too many sign-in attempts. Please wait a few minutes and try again.",
  "auth/user-disabled": "This account has been disabled. Please contact Dream Planet.",
  "auth/invalid-api-key":
    "The Firebase settings for this website are invalid. Check the VITE_FIREBASE_* values.",
  "auth/api-key-not-valid.-please-pass-a-valid-api-key.":
    "The Firebase settings for this website are invalid. Check the VITE_FIREBASE_* values.",
};

export function emailAuthErrorMessage(error: unknown): string {
  if (error instanceof AuthError) return error.message;
  const code = readFirebaseErrorCode(error);
  return EMAIL_AUTH_MESSAGES[code] ?? "We couldn't sign you in. Please try again.";
}

/**
 * Returns a freshly minted Firebase ID token for the signed-in visitor, or `null`
 * when nobody is signed in. Protected form writes call this right before sending.
 */
export async function requestIdToken(forceRefresh = true): Promise<string | null> {
  if (typeof window === "undefined") return null;
  const auth = getFirebaseAuth();
  const user = auth?.currentUser;
  if (!user) return null;
  const token = await user.getIdToken(forceRefresh);
  return typeof token === "string" && token.trim().length > 0 ? token : null;
}

/**
 * Signs in with Google using Firebase Auth's popup flow (`GoogleAuthProvider` +
 * `signInWithPopup`). Firebase persists the session, and `onAuthStateChanged`
 * restores it after a refresh so the visitor stays signed in.
 */
export async function signInWithGoogle(): Promise<AuthUser> {
  if (typeof window === "undefined") {
    throw new AuthError("Google sign-in only works in the browser.");
  }
  const auth = getFirebaseAuth();
  if (!auth) throw new AuthError("Google sign-in isn't configured on this website yet.");
  ensureFirebaseStarted();

  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  try {
    const credential = await signInWithPopup(auth, provider);
    const user = firebaseUserToAuthUser(credential.user);
    setFirebaseSession(user);
    return user;
  } catch (error) {
    throw new AuthError(googleAuthErrorMessage(error));
  }
}
