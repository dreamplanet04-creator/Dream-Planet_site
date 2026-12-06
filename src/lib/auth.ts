// Local-only authentication (Phase 1), mirroring the local data layer in ./store.ts.
// Accounts and the active session live in localStorage so the UI works without a backend.
// Swap these functions for real API / Supabase / Firebase calls later — components only
// import the functions and types from this file.
//
// Passwords are never stored in plain text: each account keeps a random salt plus a SHA-256
// hash of `salt:password`. This is still a browser-only demo — real authentication has to be
// validated on a server, so treat everything here as replaceable plumbing.

export type AuthProvider = "password" | "google";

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

export type GoogleProfile = {
  sub: string;
  email: string;
  name?: string;
  picture?: string;
};

type Account = AuthUser & { salt: string; passwordHash: string };

type GoogleTokenResponse = {
  access_token?: string;
  error?: string;
  error_description?: string;
};

type GoogleTokenClient = {
  requestAccessToken: (overrides?: { prompt?: string }) => void;
};

type GoogleOAuth2 = {
  initTokenClient: (config: {
    client_id: string;
    scope: string;
    callback: (response: GoogleTokenResponse) => void;
    error_callback?: (error: { type?: string; message?: string }) => void;
  }) => GoogleTokenClient;
};

declare global {
  interface Window {
    google?: { accounts?: { oauth2?: GoogleOAuth2 } };
  }
}

const ACCOUNTS_KEY = "dp_auth_accounts";
const SESSION_KEY = "dp_auth_session";
const GOOGLE_SCRIPT = "https://accounts.google.com/gsi/client";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Public OAuth client id. Empty until the key is added to `.env` (see `.env.example`). */
export const GOOGLE_CLIENT_ID: string = import.meta.env["VITE_GOOGLE_CLIENT_ID"] ?? "";

/** True once a Google OAuth client id exists — until then Google sign-in runs locally. */
export const isGoogleConfigured = GOOGLE_CLIENT_ID.trim().length > 0;

/** Account used by the local Google demo (no OAuth keys required). */
export const GOOGLE_DEMO_PROFILE = {
  name: "Google Demo Traveller",
  email: "google.demo@dreamplanet.local",
} as const;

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

// useSyncExternalStore needs getSession() to return the same object until the stored
// session actually changes, so the parsed session is memoised against the raw value.
let cachedRaw: string | null | undefined;
let cachedSession: AuthSession | null = null;
const listeners = new Set<() => void>();
let storageBound = false;

export function getSession(): AuthSession | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(SESSION_KEY);
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedSession = parseSession(raw);
  }
  return cachedSession;
}

/** Subscribes to session changes, including ones made in another browser tab. */
export function subscribe(listener: () => void): () => void {
  if (!storageBound && typeof window !== "undefined") {
    storageBound = true;
    window.addEventListener("storage", (event) => {
      if (event.key === null || event.key === SESSION_KEY) {
        for (const notify of listeners) notify();
      }
    });
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function saveSession(session: AuthSession | null) {
  if (typeof window === "undefined") return;
  if (session) {
    const raw = JSON.stringify(session);
    localStorage.setItem(SESSION_KEY, raw);
    cachedRaw = raw;
    cachedSession = session;
  } else {
    localStorage.removeItem(SESSION_KEY);
    cachedRaw = null;
    cachedSession = null;
  }
  for (const notify of listeners) notify();
}

/** Creates a local account (email + password) and signs the visitor in. */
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
  saveSession({ user: toUser(account), issuedAt: new Date().toISOString() });
  return toUser(account);
}

/** Signs in with the email + password saved on this device. */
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

  const account = readAccounts().find(
    (candidate) => candidate.email === cleanEmail && candidate.provider === "password",
  );
  if (!account) {
    throw new AuthError("We couldn't find an account with that email. Create one instead?");
  }
  if ((await hashPassword(password, account.salt)) !== account.passwordHash) {
    throw new AuthError("That password doesn't match. Please try again.");
  }

  saveSession({ user: toUser(account), issuedAt: new Date().toISOString() });
  return toUser(account);
}

/** Clears the local session. Accounts stay on the device so the visitor can sign back in. */
export function signOut(): void {
  saveSession(null);
}

function loadGoogleScript(src = GOOGLE_SCRIPT): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof document === "undefined") {
      reject(new AuthError("Google sign-in only works in the browser."));
      return;
    }
    if (window.google?.accounts?.oauth2) {
      resolve();
      return;
    }
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${src}"]`);
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener(
        "error",
        () => reject(new AuthError("Couldn't load Google sign-in. Check your connection.")),
        { once: true },
      );
      return;
    }
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () =>
      reject(new AuthError("Couldn't load Google sign-in. Check your connection."));
    document.head.appendChild(script);
  });
}

/** Opens Google's popup and reads the basic profile from the returned access token. */
async function requestGoogleProfile(clientId: string): Promise<GoogleProfile> {
  await loadGoogleScript();
  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) throw new AuthError("Google sign-in is unavailable right now.");

  const accessToken = await new Promise<string>((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: "openid email profile",
      callback: (response) => {
        if (response.access_token) {
          resolve(response.access_token);
          return;
        }
        reject(
          new AuthError(
            response.error === "access_denied"
              ? "Google sign-in was cancelled."
              : "Google didn't return a session. Please try again.",
          ),
        );
      },
      error_callback: () =>
        reject(new AuthError("Google sign-in was cancelled or blocked. Please try again.")),
    });
    client.requestAccessToken({ prompt: "select_account" });
  });

  const response = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) throw new AuthError("Couldn't read your Google profile. Please try again.");

  const data = (await response.json()) as Partial<GoogleProfile>;
  if (!data.email) throw new AuthError("Google didn't share an email address for this account.");
  return {
    sub: data.sub ?? data.email,
    email: data.email,
    ...(data.name ? { name: data.name } : {}),
    ...(data.picture ? { picture: data.picture } : {}),
  };
}

function upsertGoogleAccount(profile: GoogleProfile): AuthUser {
  const cleanEmail = normaliseEmail(profile.email);
  assertEmail(cleanEmail);
  const accounts = readAccounts();
  const existing = accounts.find((account) => account.email === cleanEmail);
  const fallbackName = cleanEmail.split("@")[0] ?? "Traveller";

  const account: Account = {
    id: existing?.id ?? (profile.sub ? `usr_google_${profile.sub}` : id()),
    name: profile.name?.trim() || existing?.name || fallbackName,
    email: cleanEmail,
    provider: "google",
    createdAt: existing?.createdAt ?? new Date().toISOString(),
    salt: existing?.salt ?? "",
    passwordHash: existing?.passwordHash ?? "",
    ...(profile.picture
      ? { avatarUrl: profile.picture }
      : existing?.avatarUrl
        ? { avatarUrl: existing.avatarUrl }
        : {}),
  };

  writeAccounts(
    existing
      ? accounts.map((candidate) => (candidate.email === cleanEmail ? account : candidate))
      : [...accounts, account],
  );
  saveSession({ user: toUser(account), issuedAt: new Date().toISOString() });
  return toUser(account);
}

/**
 * Sign in with Google.
 *
 * - With `VITE_GOOGLE_CLIENT_ID` set, the real Google Identity Services popup runs and the
 *   returned profile is saved locally (tokens stay in memory; only the profile is persisted).
 * - Without keys, a local demo Google account is used so the flow can be tested end to end.
 */
export async function signInWithGoogle(): Promise<AuthUser> {
  if (!isGoogleConfigured)
    return upsertGoogleAccount({ sub: "demo_google", ...GOOGLE_DEMO_PROFILE });
  return upsertGoogleAccount(await requestGoogleProfile(GOOGLE_CLIENT_ID.trim()));
}
