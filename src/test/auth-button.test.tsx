import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

interface FakeFirebaseUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  metadata: { creationTime: string };
  providerData?: { providerId: string }[];
}

const mocks = vi.hoisted(() => ({
  auth: { currentUser: null } as unknown,
  listeners: [] as Array<(user: FakeFirebaseUser | null) => void>,
  signOut: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("firebase/auth", () => ({
  GoogleAuthProvider: class {
    setCustomParameters() {
      return this;
    }
  },
  onAuthStateChanged: (_auth: unknown, listener: (user: FakeFirebaseUser | null) => void) => {
    mocks.listeners.push(listener);
    return () => {};
  },
  signInWithPopup: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
  createUserWithEmailAndPassword: vi.fn(),
  updateProfile: vi.fn(),
  signOut: mocks.signOut,
}));

vi.mock("@/lib/firebase", () => ({
  isFirebaseConfigured: () => true,
  getFirebaseAuth: () => mocks.auth,
  readFirebaseWebConfig: () => ({
    apiKey: "test-key",
    authDomain: "test.firebaseapp.com",
    projectId: "test",
    appId: "1:1:web:1",
  }),
}));

// The account menu links to /login; render the label without a full router in this unit test.
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children?: ReactNode }) => children ?? null,
}));

// Render the Radix dropdown parts inline: portal/focus management needs browser APIs
// jsdom lacks, while this test only checks the profile details and sign-out wiring.
vi.mock("@/components/ui/dropdown-menu", () => ({
  DropdownMenu: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  DropdownMenuTrigger: ({ children }: { children?: ReactNode }) => <>{children}</>,
  DropdownMenuContent: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  DropdownMenuLabel: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  DropdownMenuSeparator: () => <hr />,
  DropdownMenuItem: ({ children, onClick }: { children?: ReactNode; onClick?: () => void }) => (
    <button type="button" role="menuitem" onClick={onClick}>
      {children}
    </button>
  ),
}));

vi.mock("sonner", () => ({
  toast: { success: mocks.toastSuccess, error: mocks.toastError },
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

if (!Element.prototype.hasPointerCapture) {
  Element.prototype.hasPointerCapture = () => false;
}
if (!Element.prototype.releasePointerCapture) {
  Element.prototype.releasePointerCapture = () => {};
}
if (!Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = () => {};
}

beforeEach(() => {
  vi.resetModules();
  localStorage.clear();
  mocks.auth = { currentUser: null };
  mocks.listeners.length = 0;
  mocks.signOut.mockReset();
  mocks.signOut.mockResolvedValue(undefined);
  mocks.toastSuccess.mockReset();
  mocks.toastError.mockReset();
});

async function renderHeaderAccount() {
  const { AuthButton } = await import("@/components/site/AuthButton");
  render(<AuthButton />);
}

function restoreGoogleSession(): void {
  expect(mocks.listeners).toHaveLength(1);
  act(() => {
    mocks.listeners[0]!(googleUser());
  });
}

describe("Header account menu", () => {
  it("shows the Google profile photo, name and email after sign-in", async () => {
    await renderHeaderAccount();
    expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument();

    restoreGoogleSession();

    const trigger = await screen.findByRole("button", {
      name: "Account menu for Asha Google",
    });
    expect(within(trigger).getByText("Asha Google")).toBeInTheDocument();
    expect(trigger.querySelector("img")).toHaveAttribute("src", PHOTO);

    expect(await screen.findByText("asha@gmail.com")).toBeInTheDocument();
    expect(await screen.findByText("My account")).toBeInTheDocument();
  });

  it("keeps the session after a Firebase auth-state refresh and clears it on Firebase sign-out", async () => {
    await renderHeaderAccount();
    restoreGoogleSession();
    expect(
      await screen.findByRole("button", { name: "Account menu for Asha Google" }),
    ).toBeInTheDocument();

    act(() => {
      mocks.listeners[0]!(googleUser());
    });
    expect(
      screen.getByRole("button", { name: "Account menu for Asha Google" }),
    ).toBeInTheDocument();

    act(() => {
      mocks.listeners[0]!(null);
    });
    expect(await screen.findByRole("button", { name: "Sign in" })).toBeInTheDocument();
  });

  it("signs out from the account menu", async () => {
    await renderHeaderAccount();
    restoreGoogleSession();
    await screen.findByRole("button", { name: "Account menu for Asha Google" });

    fireEvent.click(screen.getByRole("menuitem", { name: /sign out/i }));

    await waitFor(() => expect(mocks.signOut).toHaveBeenCalledTimes(1));
    expect(await screen.findByRole("button", { name: "Sign in" })).toBeInTheDocument();
    expect(mocks.toastSuccess).toHaveBeenCalledWith("Signed out.");
    expect((await import("@/lib/auth")).getSession()).toBeNull();
  });
});
