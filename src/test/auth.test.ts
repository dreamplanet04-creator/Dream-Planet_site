import { beforeEach, describe, expect, it } from "vitest";
import {
  GOOGLE_DEMO_PROFILE,
  getInitials,
  getSession,
  isGoogleConfigured,
  signIn,
  signInWithGoogle,
  signOut,
  signUp,
} from "@/lib/auth";

const ACCOUNTS_KEY = "dp_auth_accounts";

beforeEach(() => {
  localStorage.clear();
  signOut();
});

describe("local auth", () => {
  it("creates an account, normalises the email and starts a session", async () => {
    const user = await signUp({
      name: "Asha Mhatre",
      email: "  Asha@Example.COM ",
      password: "supersecret",
    });

    expect(user.email).toBe("asha@example.com");
    expect(user.provider).toBe("password");
    expect(getSession()?.user.id).toBe(user.id);
  });

  it("never stores the raw password", async () => {
    await signUp({ name: "Asha Mhatre", email: "asha@example.com", password: "supersecret" });

    const raw = localStorage.getItem(ACCOUNTS_KEY) ?? "";
    expect(raw).not.toContain("supersecret");
    expect(raw).toContain("passwordHash");
  });

  it("rejects duplicate emails and short passwords", async () => {
    await signUp({ name: "Asha Mhatre", email: "asha@example.com", password: "supersecret" });
    signOut();

    await expect(
      signUp({ name: "Someone Else", email: "ASHA@example.com", password: "anothersecret" }),
    ).rejects.toThrow(/already exists/i);

    await expect(
      signUp({ name: "New Person", email: "new@example.com", password: "short" }),
    ).rejects.toThrow(/8 characters/i);
  });

  it("only signs in with the matching password", async () => {
    await signUp({ name: "Asha Mhatre", email: "asha@example.com", password: "supersecret" });
    signOut();
    expect(getSession()).toBeNull();

    await expect(signIn({ email: "asha@example.com", password: "wrong-password" })).rejects.toThrow(
      /doesn.t match/i,
    );
    expect(getSession()).toBeNull();

    const user = await signIn({ email: "ASHA@example.com", password: "supersecret" });
    expect(user.name).toBe("Asha Mhatre");
    expect(getSession()?.user.id).toBe(user.id);
  });

  it("clears the session on sign out but keeps the account", async () => {
    await signUp({ name: "Asha Mhatre", email: "asha@example.com", password: "supersecret" });
    signOut();

    expect(getSession()).toBeNull();
    expect(localStorage.getItem(ACCOUNTS_KEY)).toContain("asha@example.com");
  });

  it.skipIf(isGoogleConfigured)("reuses one local Google account across sign-ins", async () => {
    const first = await signInWithGoogle();
    expect(first.provider).toBe("google");
    expect(first.email).toBe(GOOGLE_DEMO_PROFILE.email);

    signOut();
    const second = await signInWithGoogle();

    expect(second.id).toBe(first.id);
    const stored = JSON.parse(localStorage.getItem(ACCOUNTS_KEY) ?? "[]") as unknown[];
    expect(stored).toHaveLength(1);
  });

  it("builds initials for the avatar", () => {
    expect(getInitials("Asha Mhatre")).toBe("AM");
    expect(getInitials("Dream")).toBe("D");
    expect(getInitials("   ")).toBe("DP");
  });
});
