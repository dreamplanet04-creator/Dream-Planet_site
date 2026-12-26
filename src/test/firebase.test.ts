import { afterEach, describe, expect, it, vi } from "vitest";
import { isFirebaseConfigured, readFirebaseWebConfig } from "@/lib/firebase";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Website Firebase config", () => {
  it("reads the public Firebase web config from VITE_FIREBASE_* variables", () => {
    vi.stubEnv("VITE_FIREBASE_API_KEY", " api-key ");
    vi.stubEnv("VITE_FIREBASE_AUTH_DOMAIN", "dream-planet.firebaseapp.com");
    vi.stubEnv("VITE_FIREBASE_PROJECT_ID", "dream-planet");
    vi.stubEnv("VITE_FIREBASE_APP_ID", "1:123:web:abc");
    vi.stubEnv("VITE_FIREBASE_STORAGE_BUCKET", "dream-planet.firebasestorage.app");
    vi.stubEnv("VITE_FIREBASE_MESSAGING_SENDER_ID", "123");

    expect(readFirebaseWebConfig()).toEqual({
      apiKey: "api-key",
      authDomain: "dream-planet.firebaseapp.com",
      projectId: "dream-planet",
      appId: "1:123:web:abc",
      storageBucket: "dream-planet.firebasestorage.app",
      messagingSenderId: "123",
    });
    expect(isFirebaseConfigured()).toBe(true);
  });

  it("treats incomplete Firebase settings as not configured", () => {
    vi.stubEnv("VITE_FIREBASE_API_KEY", "api-key");
    vi.stubEnv("VITE_FIREBASE_AUTH_DOMAIN", "");
    vi.stubEnv("VITE_FIREBASE_PROJECT_ID", "");
    vi.stubEnv("VITE_FIREBASE_APP_ID", "");

    expect(readFirebaseWebConfig()).toBeNull();
    expect(isFirebaseConfigured()).toBe(false);
  });
});
