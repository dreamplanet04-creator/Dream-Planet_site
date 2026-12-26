import { beforeEach, describe, expect, it, vi } from "vitest";

interface FakeFirebaseUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  metadata: { creationTime: string };
  providerData?: { providerId: string }[];
  getIdToken?: (forceRefresh?: boolean) => Promise<string>;
}

const firebase = vi.hoisted(() => ({
  auth: { currentUser: null } as unknown,
  listeners: [] as Array<(user: FakeFirebaseUser | null) => void>,
  providerParams: [] as unknown[],
  signInWithPopup: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
  createUserWithEmailAndPassword: vi.fn(),
  updateProfile: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock("firebase/auth", () => ({
  GoogleAuthProvider: class {
    setCustomParameters(params: unknown) {
      firebase.providerParams.push(params);
      return this;
    }
  },
  onAuthStateChanged: (_auth: unknown, listener: (user: FakeFirebaseUser | null) => void) => {
    firebase.listeners.push(listener);
    return () => {};
  },
  signInWithPopup: firebase.signInWithPopup,
  signInWithEmailAndPassword: firebase.signInWithEmailAndPassword,
  createUserWithEmailAndPassword: firebase.createUserWithEmailAndPassword,
  updateProfile: firebase.updateProfile,
  signOut: firebase.signOut,
}));

vi.mock("@/lib/firebase", () => ({
  isFirebaseConfigured: () => firebase.auth !== null,
  getFirebaseAuth: () => firebase.auth,
  readFirebaseWebConfig: () =>
    firebase.auth
      ? {
          apiKey: "test-key",
          authDomain: "test.firebaseapp.com",
          projectId: "test",
          appId: "1:1:web:1",
        }
      : null,
}));

const PHOTO = "https://lh3.googleusercontent.com/a/asha.jpg";
const ACCOUNTS_KEY = "dp_auth_accounts";

function googleUser(overrides: Partial<FakeFirebaseUser> = {}): FakeFirebaseUser {
  return {
    uid: "google-uid-1",
    email: "asha@gmail.com",
    displayName: "Asha Google",
    photoURL: PHOTO,
    metadata: { creationTime: "2026-01-02T09:00:00.000Z" },
    providerData: [{ providerId: "google.com" }],
    ...overrides,
  };
}

function emailUser(overrides: Partial<FakeFirebaseUser> = {}): FakeFirebaseUser {
  return {
    uid: "email-uid-1",
    email: "asha@example.com",
    displayName: "Asha Mhatre",
    photoURL: null,
    metadata: { creationTime: "2026-01-05T09:00:00.000Z" },
    providerData: [{ providerId: "password" }],
    ...overrides,
  };
}

async function loadAuth() {
  return import("@/lib/auth");
}

beforeEach(() => {
  vi.resetModules();
  localStorage.clear();
  firebase.auth = { currentUser: null };
  firebase.listeners.length = 0;
  firebase.providerParams.length = 0;
  firebase.signInWithPopup.mockReset();
  firebase.signInWithEmailAndPassword.mockReset();
  firebase.createUserWithEmailAndPassword.mockReset();
  firebase.updateProfile.mockReset();
  firebase.updateProfile.mockResolvedValue(undefined);
  firebase.signOut.mockReset();
  firebase.signOut.mockResolvedValue(undefined);
});

describe("local email auth fallback", () => {
  beforeEach(() => {
    // Without Firebase config the Website keeps the old browser-local accounts.
    firebase.auth = null;
  });

  it("creates an account, normalises the email and starts a session", async () => {
    const auth = await loadAuth();
    const user = await auth.signUp({
      name: "Asha Mhatre",
      email: "  Asha@Example.COM ",
      password: "supersecret",
    });

    expect(user.email).toBe("asha@example.com");
    expect(user.provider).toBe("password");
    expect(auth.getSession()?.user.id).toBe(user.id);
  });

  it("never stores the raw password", async () => {
    const auth = await loadAuth();
    await auth.signUp({ name: "Asha Mhatre", email: "asha@example.com", password: "supersecret" });

    const raw = localStorage.getItem(ACCOUNTS_KEY) ?? "";
    expect(raw).not.toContain("supersecret");
    expect(raw).toContain("passwordHash");
  });

  it("rejects duplicate emails and short passwords", async () => {
    const auth = await loadAuth();
    await auth.signUp({ name: "Asha Mhatre", email: "asha@example.com", password: "supersecret" });
    await auth.signOut();

    await expect(
      auth.signUp({ name: "Someone Else", email: "ASHA@example.com", password: "anothersecret" }),
    ).rejects.toThrow(/already exists/i);

    await expect(
      auth.signUp({ name: "New Person", email: "new@example.com", password: "short" }),
    ).rejects.toThrow(/8 characters/i);
  });

  it("only signs in with the matching password", async () => {
    const auth = await loadAuth();
    await auth.signUp({ name: "Asha Mhatre", email: "asha@example.com", password: "supersecret" });
    await auth.signOut();
    expect(auth.getSession()).toBeNull();

    await expect(
      auth.signIn({ email: "asha@example.com", password: "wrong-password" }),
    ).rejects.toThrow(/doesn.t match/i);
    expect(auth.getSession()).toBeNull();

    const user = await auth.signIn({ email: "ASHA@example.com", password: "supersecret" });
    expect(user.name).toBe("Asha Mhatre");
    expect(auth.getSession()?.user.id).toBe(user.id);
  });

  it("clears the session on sign out but keeps the account", async () => {
    const auth = await loadAuth();
    await auth.signUp({ name: "Asha Mhatre", email: "asha@example.com", password: "supersecret" });
    await auth.signOut();

    expect(auth.getSession()).toBeNull();
    expect(localStorage.getItem(ACCOUNTS_KEY)).toContain("asha@example.com");
  });

  it("builds initials for the avatar", async () => {
    const auth = await loadAuth();
    expect(auth.getInitials("Asha Mhatre")).toBe("AM");
    expect(auth.getInitials("Dream")).toBe("D");
    expect(auth.getInitials("   ")).toBe("DP");
  });
});

describe("Firebase email auth", () => {
  it("creates an account through Firebase and sets the display name", async () => {
    firebase.createUserWithEmailAndPassword.mockResolvedValue({
      user: emailUser({ displayName: null }),
    });
    const auth = await loadAuth();

    const user = await auth.signUp({
      name: "Asha Mhatre",
      email: "  Asha@Example.COM ",
      password: "supersecret",
    });

    expect(firebase.createUserWithEmailAndPassword).toHaveBeenCalledWith(
      firebase.auth,
      "asha@example.com",
      "supersecret",
    );
    expect(firebase.updateProfile).toHaveBeenCalledWith(expect.anything(), {
      displayName: "Asha Mhatre",
    });
    expect(user).toMatchObject({
      id: "email-uid-1",
      name: "Asha Mhatre",
      email: "asha@example.com",
      provider: "password",
    });
    expect(auth.getSession()?.user.email).toBe("asha@example.com");
    expect(localStorage.getItem("dp_auth_accounts")).toBeNull();
  });

  it("signs in with email and password through Firebase", async () => {
    firebase.signInWithEmailAndPassword.mockResolvedValue({ user: emailUser() });
    const auth = await loadAuth();

    const user = await auth.signIn({
      email: "ASHA@example.com",
      password: "supersecret",
    });

    expect(firebase.signInWithEmailAndPassword).toHaveBeenCalledWith(
      firebase.auth,
      "asha@example.com",
      "supersecret",
    );
    expect(user.provider).toBe("password");
    expect(auth.getSession()?.user.email).toBe("asha@example.com");
  });

  it("maps wrong-credential Firebase errors to a clear message", async () => {
    firebase.signInWithEmailAndPassword.mockRejectedValue(
      Object.assign(new Error("bad"), { code: "auth/invalid-credential" }),
    );
    const auth = await loadAuth();

    await expect(
      auth.signIn({ email: "asha@example.com", password: "wrong-password" }),
    ).rejects.toThrow(/Email or password is incorrect/i);
    expect(auth.getSession()).toBeNull();
  });

  it("migrates a legacy local account into Firebase on first sign-in", async () => {
    firebase.auth = null;
    const auth = await loadAuth();
    await auth.signUp({
      name: "Legacy Traveller",
      email: "legacy@example.com",
      password: "supersecret",
    });

    firebase.auth = { currentUser: null };
    firebase.signInWithEmailAndPassword.mockRejectedValue(
      Object.assign(new Error("not found"), { code: "auth/user-not-found" }),
    );
    firebase.createUserWithEmailAndPassword.mockResolvedValue({
      user: emailUser({ email: "legacy@example.com", displayName: "Legacy Traveller" }),
    });
    vi.resetModules();

    const fresh = await loadAuth();
    const user = await fresh.signIn({
      email: "legacy@example.com",
      password: "supersecret",
    });
    expect(user.email).toBe("legacy@example.com");
    expect(firebase.createUserWithEmailAndPassword).toHaveBeenCalledWith(
      firebase.auth,
      "legacy@example.com",
      "supersecret",
    );
    expect(localStorage.getItem("dp_auth_accounts")).toBe("[]");
  });

  it("returns a fresh ID token only while a Firebase user is signed in", async () => {
    const getIdToken = vi.fn().mockResolvedValue("fresh-id-token");
    firebase.auth = { currentUser: { getIdToken } };
    const auth = await loadAuth();

    await expect(auth.requestIdToken()).resolves.toBe("fresh-id-token");
    expect(getIdToken).toHaveBeenCalledWith(true);

    firebase.auth = { currentUser: null };
    await expect(auth.requestIdToken()).resolves.toBeNull();
  });
});

describe("Google sign-in with Firebase", () => {
  it("signs in through the Firebase Google popup and maps the Google profile", async () => {
    firebase.signInWithPopup.mockResolvedValue({ user: googleUser() });
    const auth = await loadAuth();

    const user = await auth.signInWithGoogle();

    expect(firebase.signInWithPopup).toHaveBeenCalledTimes(1);
    expect(firebase.providerParams).toContainEqual({ prompt: "select_account" });
    expect(user).toEqual({
      id: "google-uid-1",
      name: "Asha Google",
      email: "asha@gmail.com",
      provider: "google",
      createdAt: "2026-01-02T09:00:00.000Z",
      avatarUrl: PHOTO,
    });
    expect(auth.getSession()?.user.email).toBe("asha@gmail.com");
    expect(auth.getSession()?.user.avatarUrl).toBe(PHOTO);
  });

  it("does not invent a fake Google account when Firebase is not configured", async () => {
    firebase.auth = null;
    const auth = await loadAuth();

    await expect(auth.signInWithGoogle()).rejects.toThrow(/isn't configured/i);
    expect(auth.getSession()).toBeNull();
    expect(localStorage.getItem(ACCOUNTS_KEY)).toBeNull();
  });

  it("restores the persisted session through onAuthStateChanged", async () => {
    const auth = await loadAuth();
    const seen: (string | null)[] = [];
    const unsubscribe = auth.subscribe(() => seen.push(auth.getSession()?.user.email ?? null));
    expect(firebase.listeners).toHaveLength(1);

    // Firebase replays the persisted user on page load / refresh.
    firebase.listeners[0]!(googleUser());

    expect(auth.getSession()?.user.name).toBe("Asha Google");
    expect(auth.getSession()?.user.avatarUrl).toBe(PHOTO);
    expect(seen).toEqual(["asha@gmail.com"]);

    // Repeated emissions with the same profile keep the snapshot object stable.
    const snapshot = auth.getSession();
    firebase.listeners[0]!(googleUser());
    expect(auth.getSession()).toBe(snapshot);

    // A Firebase sign-out (e.g. from another tab) clears the Website session.
    firebase.listeners[0]!(null);
    expect(auth.getSession()).toBeNull();
    unsubscribe();
  });

  it("signs out of Firebase and clears the Google session", async () => {
    firebase.signInWithPopup.mockResolvedValue({ user: googleUser() });
    const auth = await loadAuth();
    await auth.signInWithGoogle();
    expect(auth.getSession()?.user.email).toBe("asha@gmail.com");

    await auth.signOut();

    expect(firebase.signOut).toHaveBeenCalledTimes(1);
    expect(auth.getSession()).toBeNull();
  });

  it.each([
    ["auth/popup-closed-by-user", /cancelled/i],
    ["auth/cancelled-popup-request", /cancelled/i],
    ["auth/popup-blocked", /blocked the Google sign-in popup/i],
    ["auth/network-request-failed", /internet connection/i],
    ["auth/operation-not-allowed", /isn't enabled/i],
    ["auth/unauthorized-domain", /domain isn't allowed/i],
    ["auth/something-unexpected", /didn't complete/i],
  ])("maps the Firebase error %s to a helpful message", async (code, message) => {
    firebase.signInWithPopup.mockRejectedValue(Object.assign(new Error("popup failure"), { code }));
    const auth = await loadAuth();

    await expect(auth.signInWithGoogle()).rejects.toThrow(message);
    expect(auth.getSession()).toBeNull();
  });

  it("keeps email/password Firebase accounts working alongside Google sessions", async () => {
    firebase.createUserWithEmailAndPassword.mockResolvedValue({
      user: emailUser({ email: "email@example.com", displayName: "Email Traveller" }),
    });
    const auth = await loadAuth();
    await auth.signUp({
      name: "Email Traveller",
      email: "email@example.com",
      password: "supersecret",
    });
    expect(auth.getSession()?.user.provider).toBe("password");

    firebase.signInWithPopup.mockResolvedValue({ user: googleUser() });
    await auth.signInWithGoogle();
    expect(auth.getSession()?.user.provider).toBe("google");
    expect(localStorage.getItem("dp_auth_session")).toBeNull();

    // Email/password still signs back in through the same Firebase Auth instance.
    firebase.signInWithEmailAndPassword.mockResolvedValue({
      user: emailUser({ email: "email@example.com", displayName: "Email Traveller" }),
    });
    const local = await auth.signIn({ email: "email@example.com", password: "supersecret" });
    expect(local.provider).toBe("password");
    expect(auth.getSession()?.user.email).toBe("email@example.com");
    expect(localStorage.getItem(ACCOUNTS_KEY)).toBeNull();
  });
});
