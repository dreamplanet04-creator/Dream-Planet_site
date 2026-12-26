import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthForm } from "@/components/site/AuthForm";
import { getSession, signOut } from "@/lib/auth";

interface FakeFirebaseUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  metadata: { creationTime: string };
  providerData?: { providerId: string }[];
}

const firebase = vi.hoisted(() => ({
  auth: { currentUser: null } as unknown,
  signInWithPopup: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
  createUserWithEmailAndPassword: vi.fn(),
  updateProfile: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock("firebase/auth", () => ({
  GoogleAuthProvider: class {
    setCustomParameters() {
      return this;
    }
  },
  onAuthStateChanged: () => () => {},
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

function googleUser(): FakeFirebaseUser {
  return {
    uid: "google-uid-1",
    email: "asha@gmail.com",
    displayName: "Asha Google",
    photoURL: PHOTO,
    metadata: { creationTime: "2026-01-02T09:00:00.000Z" },
    providerData: [{ providerId: "google.com" }],
  };
}

function emailUser(): FakeFirebaseUser {
  return {
    uid: "email-uid-1",
    email: "asha@example.com",
    displayName: "Asha Mhatre",
    photoURL: null,
    metadata: { creationTime: "2026-01-05T09:00:00.000Z" },
    providerData: [{ providerId: "password" }],
  };
}

const success = vi.fn();

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

beforeEach(() => {
  localStorage.clear();
  void signOut();
  success.mockClear();
  firebase.auth = { currentUser: null };
  firebase.signInWithPopup.mockReset();
  firebase.signInWithEmailAndPassword.mockReset();
  firebase.createUserWithEmailAndPassword.mockReset();
  firebase.updateProfile.mockReset();
  firebase.updateProfile.mockResolvedValue(undefined);
  firebase.signOut.mockReset();
  firebase.signOut.mockResolvedValue(undefined);
});

describe("AuthForm", () => {
  it("shows Google sign-in plus both email modes", () => {
    render(<AuthForm onSuccess={success} />);

    expect(screen.getByRole("button", { name: /continue with google/i })).toBeInTheDocument();
    expect(
      screen.getByRole("group", { name: /sign in or create an account/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /sign in to your account/i })).toBeInTheDocument();
    expect(screen.queryByLabelText("Full name")).not.toBeInTheDocument();
  });

  it("adds the name field when creating an account", () => {
    render(<AuthForm />);

    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    expect(screen.getByLabelText("Full name")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /create my account/i })).toBeInTheDocument();
  });

  it("creates an account and reports success", async () => {
    firebase.createUserWithEmailAndPassword.mockResolvedValue({ user: emailUser() });
    render(<AuthForm onSuccess={success} />);

    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Asha Mhatre" } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "asha@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "supersecret" },
    });
    fireEvent.click(screen.getByRole("button", { name: /create my account/i }));

    await waitFor(() => expect(success).toHaveBeenCalledTimes(1));
    expect(firebase.createUserWithEmailAndPassword).toHaveBeenCalledTimes(1);
    expect(getSession()?.user.email).toBe("asha@example.com");
    expect(getSession()?.user.provider).toBe("password");
  });

  it("signs in with email and password and reports success", async () => {
    firebase.signInWithEmailAndPassword.mockResolvedValue({ user: emailUser() });
    render(<AuthForm onSuccess={success} />);

    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "asha@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "supersecret" } });
    fireEvent.click(screen.getByRole("button", { name: /sign in to your account/i }));

    await waitFor(() => expect(success).toHaveBeenCalledTimes(1));
    expect(firebase.signInWithEmailAndPassword).toHaveBeenCalledTimes(1);
    expect(getSession()?.user.email).toBe("asha@example.com");
  });

  it("shows an error for a rejected sign-in and keeps the form open", async () => {
    firebase.signInWithEmailAndPassword.mockRejectedValue(
      Object.assign(new Error("bad"), { code: "auth/invalid-credential" }),
    );
    render(<AuthForm onSuccess={success} />);

    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "asha@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "supersecret" } });
    fireEvent.click(screen.getByRole("button", { name: /sign in to your account/i }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/Email or password is incorrect/i);
    expect(success).not.toHaveBeenCalled();
  });

  it("signs in with the Google popup and reports success", async () => {
    firebase.signInWithPopup.mockResolvedValue({ user: googleUser() });
    render(<AuthForm onSuccess={success} />);

    fireEvent.click(screen.getByRole("button", { name: /continue with google/i }));

    await waitFor(() => expect(success).toHaveBeenCalledTimes(1));
    expect(firebase.signInWithPopup).toHaveBeenCalledTimes(1);
    expect(getSession()?.user.email).toBe("asha@gmail.com");
    expect(getSession()?.user.provider).toBe("google");
    expect(getSession()?.user.avatarUrl).toBe(PHOTO);
  });

  it("shows an error when the Google popup is cancelled and keeps the form open", async () => {
    firebase.signInWithPopup.mockRejectedValue(
      Object.assign(new Error("popup closed"), { code: "auth/popup-closed-by-user" }),
    );
    render(<AuthForm onSuccess={success} />);

    fireEvent.click(screen.getByRole("button", { name: /continue with google/i }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Google sign-in was cancelled.");
    expect(success).not.toHaveBeenCalled();
    expect(getSession()).toBeNull();
  });
});
