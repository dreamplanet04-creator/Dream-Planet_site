import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AuthGateProvider } from "@/components/site/AuthGateProvider";
import { EnquiryDialog } from "@/components/site/EnquiryDialog";
import { EnquiryForm } from "@/components/site/EnquiryForm";
import { ProtectedForm } from "@/components/site/ProtectedForm";
import { ReviewForm } from "@/components/site/ReviewForm";
import { useSessionEnquiryDialog } from "@/hooks/useSessionEnquiryDialog";
import { destinations } from "@/lib/data";
import { OTHER_DESTINATION_VALUE } from "@/lib/enquiry-forms";

type TestUser = {
  id: string;
  name: string;
  email: string;
  provider: "google" | "password";
  createdAt: string;
};

const auth = vi.hoisted(() => {
  const listeners = new Set<() => void>();
  const state = {
    session: null as null | { user: TestUser; issuedAt: string },
    ready: true,
    emit() {
      for (const listener of listeners) listener();
    },
  };
  return {
    state,
    listeners,
    requestIdToken: vi.fn(),
    signInWithGoogle: vi.fn(),
    signIn: vi.fn(),
    signUp: vi.fn(),
    signOut: vi.fn(),
    signedIn(user: TestUser) {
      state.session = { user, issuedAt: new Date().toISOString() };
      state.ready = true;
      state.emit();
    },
    signedOut() {
      state.session = null;
      state.ready = true;
      state.emit();
    },
  };
});

vi.mock("@/lib/auth", () => ({
  AUTH_REQUIRED_MESSAGE: "Please sign in to continue.",
  getSession: () => auth.state.session,
  getAuthReady: () => auth.state.ready,
  subscribe: (listener: () => void) => {
    auth.listeners.add(listener);
    return () => auth.listeners.delete(listener);
  },
  requestIdToken: auth.requestIdToken,
  signInWithGoogle: auth.signInWithGoogle,
  signIn: auth.signIn,
  signUp: auth.signUp,
  signOut: auth.signOut,
  isGoogleConfigured: true,
  getInitials: () => "A",
}));

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/confetti", () => ({ fireConfettiFireworks: vi.fn() }));
vi.mock("@/lib/reviews", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/reviews")>();
  return {
    ...actual,
    compressReviewPhoto: vi.fn(async () => "data:image/jpeg;base64,/9j/4AAQ"),
  };
});

// Radix dialogs need portal/pointer APIs jsdom lacks; this keeps the flow identical.
vi.mock("@/components/ui/dialog", () => ({
  Dialog: ({
    open,
    onOpenChange,
    children,
  }: {
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
    children?: ReactNode;
  }) =>
    open ? (
      <div role="dialog">
        <button type="button" onClick={() => onOpenChange?.(false)}>
          Close dialog
        </button>
        {children}
      </div>
    ) : null,
  DialogContent: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  DialogHeader: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  DialogTitle: ({ children }: { children?: ReactNode }) => <h2>{children}</h2>,
  DialogDescription: ({ children }: { children?: ReactNode }) => <p>{children}</p>,
}));

const GOOGLE_USER: TestUser = {
  id: "google-uid-1",
  name: "Asha Google",
  email: "asha@gmail.com",
  provider: "google",
  createdAt: "2026-01-02T09:00:00.000Z",
};

const EMAIL_USER: TestUser = {
  id: "email-uid-1",
  name: "Asha Mhatre",
  email: "asha@example.com",
  provider: "password",
  createdAt: "2026-01-05T09:00:00.000Z",
};

function envelope(data: unknown, status = 200): Response {
  return new Response(JSON.stringify({ success: true, data }), { status });
}

function renderGated(ui: ReactNode) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(["destinations"], destinations);
  queryClient.setQueryData(["form-settings"], []);
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthGateProvider>{ui}</AuthGateProvider>
    </QueryClientProvider>,
  );
}

function postBodies(fetchMock: ReturnType<typeof vi.fn>): Record<string, unknown>[] {
  return fetchMock.mock.calls
    .filter(
      ([, init]) =>
        (init as RequestInit | undefined)?.method === "POST" &&
        typeof (init as RequestInit).body === "string",
    )
    .map(([, init]) => JSON.parse(String((init as RequestInit).body)) as Record<string, unknown>);
}

beforeEach(() => {
  auth.state.session = null;
  auth.state.ready = true;
  auth.listeners.clear();
  auth.requestIdToken.mockReset();
  auth.requestIdToken.mockResolvedValue("fresh-token");
  auth.signInWithGoogle.mockReset();
  auth.signIn.mockReset();
  auth.signUp.mockReset();
  auth.signOut.mockReset();
  auth.signOut.mockImplementation(async () => {
    auth.signedOut();
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Website form authentication gate", () => {
  it("keeps protected forms hidden, opens the existing modal and opens the form after Google sign-in", async () => {
    auth.signInWithGoogle.mockImplementation(async () => {
      auth.signedIn(GOOGLE_USER);
      return GOOGLE_USER;
    });
    renderGated(<EnquiryForm kind="contact" fields={["name", "phone", "message"]} />);

    // The form is not rendered for a signed-out visitor; only the sign-in gate is.
    expect(screen.getByRole("group", { name: "Sign in required" })).toBeInTheDocument();
    expect(screen.queryByPlaceholderText("Your full name")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Sign in to continue/i }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Your travel account")).toBeInTheDocument();
    expect(screen.getAllByText("Please sign in to continue.").length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: /Continue with Google/i })).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toBeInTheDocument();
    expect(screen.getByLabelText("Password")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Continue with Google/i }));

    expect(await screen.findByPlaceholderText("Your full name")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("group", { name: "Sign in required" })).toBeNull();
  });

  it("opens the intended experience form after email/password sign-in and drops it when auth is cancelled", async () => {
    function ExperienceHarness() {
      const { open, openManually, onOpenChange } = useSessionEnquiryDialog("test:experience", {
        enabled: false,
      });
      return (
        <>
          <button type="button" onClick={openManually}>
            Enquire now
          </button>
          <EnquiryDialog
            open={open}
            onOpenChange={onOpenChange}
            title="Experience enquiry"
            description="Tell us about your trip"
          >
            <form aria-label="Intended experience form">
              <input placeholder="Full name" />
            </form>
          </EnquiryDialog>
        </>
      );
    }

    auth.signIn.mockImplementation(async ({ email }: { email: string }) => {
      const user = { ...EMAIL_USER, email };
      auth.signedIn(user);
      return user;
    });
    renderGated(<ExperienceHarness />);

    fireEvent.click(screen.getByRole("button", { name: "Enquire now" }));
    // The auth modal opens instead of the protected dialog.
    expect(screen.getByText("Your travel account")).toBeInTheDocument();
    expect(screen.queryByText("Experience enquiry")).toBeNull();

    // Cancelling returns to the page without opening the protected form.
    fireEvent.click(screen.getByRole("button", { name: "Close dialog" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByText("Experience enquiry")).toBeNull();

    // Signing in with email/password continues the original CTA and opens the form.
    fireEvent.click(screen.getByRole("button", { name: "Enquire now" }));
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "asha@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "supersecret" } });
    fireEvent.click(screen.getByRole("button", { name: /Sign in to your account/i }));

    expect(await screen.findByText("Experience enquiry")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Full name")).toBeInTheDocument();
    expect(screen.queryByText("Your travel account")).toBeNull();
  });

  it("preserves every form value and continues the send after sign-in is required", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(envelope({ id: "enq-1", submittedAt: "2026-12-26T10:00:00.000Z" }, 201));
    vi.stubGlobal("fetch", fetchMock);
    auth.signedIn(GOOGLE_USER);
    // First submission has no usable token; after sign-in it succeeds.
    auth.requestIdToken.mockResolvedValueOnce(null).mockResolvedValue("fresh-token");
    auth.signIn.mockImplementation(async ({ email }: { email: string }) => {
      const user = { ...EMAIL_USER, email };
      auth.signedIn(user);
      return user;
    });
    renderGated(
      <EnquiryForm
        kind="custom"
        fields={["name", "phone", "destination", "dates", "travellers", "message"]}
      />,
    );

    fireEvent.change(screen.getByPlaceholderText("Your full name"), {
      target: { value: "Asha Mhatre" },
    });
    fireEvent.change(screen.getByPlaceholderText("Mobile number"), {
      target: { value: "9833000000" },
    });
    fireEvent.change(screen.getAllByRole("combobox")[0]!, {
      target: { value: OTHER_DESTINATION_VALUE },
    });
    fireEvent.change(screen.getByLabelText("Enter your destination"), {
      target: { value: "Japan" },
    });
    fireEvent.change(screen.getByLabelText("Preferred dates"), { target: { value: "2026-12" } });
    fireEvent.change(screen.getByLabelText("Travellers"), { target: { value: "3" } });
    fireEvent.change(screen.getByPlaceholderText(/Hotels, special occasions/), {
      target: { value: "Travelling with family." },
    });

    fireEvent.click(screen.getByRole("button", { name: "Send enquiry" }));

    // No backend success was claimed and the auth modal asks for sign-in again.
    await waitFor(() => expect(screen.getByText("Your travel account")).toBeInTheDocument());
    expect(screen.queryByText("Thank you!")).toBeNull();
    expect(postBodies(fetchMock)).toHaveLength(0);
    // Every entered value is still in the form while the auth modal is open.
    expect(screen.getByPlaceholderText("Your full name")).toHaveValue("Asha Mhatre");
    expect(screen.getByLabelText("Enter your destination")).toHaveValue("Japan");
    expect(screen.getByLabelText("Preferred dates")).toHaveValue("2026-12");
    expect(screen.getByLabelText("Travellers")).toHaveValue(3);
    expect(screen.getByPlaceholderText(/Hotels, special occasions/)).toHaveValue(
      "Travelling with family.",
    );

    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "asha@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "supersecret" } });
    fireEvent.click(screen.getByRole("button", { name: /Sign in to your account/i }));

    expect(await screen.findByText("Thank you!")).toBeInTheDocument();
    const bodies = postBodies(fetchMock);
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toMatchObject({
      type: "Custom trip",
      name: "Asha Mhatre",
      phone: "9833000000",
      customDestination: "Japan",
      message: "Travelling with family.\nPreferred dates: December 2026\nTravellers: 3",
    });
    const postInit = fetchMock.mock.calls.find(
      ([, init]) => (init as RequestInit | undefined)?.method === "POST",
    )?.[1] as RequestInit;
    expect(postInit.headers).toEqual(
      expect.objectContaining({ Authorization: "Bearer fresh-token" }),
    );
  });

  it("locks an open form again after logout without losing what was entered", () => {
    auth.signedIn(GOOGLE_USER);
    renderGated(
      <ProtectedForm>
        <form>
          <input placeholder="Saved value" defaultValue="Kerala" />
        </form>
      </ProtectedForm>,
    );
    expect(screen.queryByRole("group", { name: "Sign in required" })).toBeNull();
    expect(screen.getByPlaceholderText("Saved value")).toBeVisible();

    act(() => {
      auth.signedOut();
    });

    expect(screen.getByRole("group", { name: "Sign in required" })).toBeInTheDocument();
    // The mounted form is hidden (not accessible) but keeps its value for the next sign-in.
    expect(screen.getByPlaceholderText("Saved value")).toHaveValue("Kerala");
    expect(screen.getByPlaceholderText("Saved value")).not.toBeVisible();
  });

  it("gates review submission behind the same auth modal", async () => {
    auth.signInWithGoogle.mockImplementation(async () => {
      auth.signedIn(GOOGLE_USER);
      return GOOGLE_USER;
    });
    renderGated(<ReviewForm onSaved={() => {}} />);

    expect(screen.getByRole("group", { name: "Sign in required" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Submit review" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Sign in to continue/i }));
    expect(screen.getByText("Your travel account")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Continue with Google/i }));

    expect(await screen.findByRole("button", { name: "Submit review" })).toBeInTheDocument();
  });

  it("keeps review photos and answers when auth interrupts a review submission", async () => {
    const photoKey = "reviews-beach-day-1a2b3c4d";
    const fetchMock = vi.fn(async (input: unknown, _init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/api/reviews/images")) {
        return envelope({ key: photoKey, url: null }, 201);
      }
      return envelope(
        { id: "rev-1", status: "pending", createdAt: "2026-12-26T10:00:00.000Z" },
        201,
      );
    });
    vi.stubGlobal("fetch", fetchMock);
    auth.signedIn(GOOGLE_USER);
    auth.requestIdToken.mockResolvedValueOnce(null).mockResolvedValue("fresh-token");
    auth.signIn.mockImplementation(async ({ email }: { email: string }) => {
      const user = { ...EMAIL_USER, email };
      auth.signedIn(user);
      return user;
    });
    const { container } = renderGated(
      <ReviewForm defaultDestination="kerala" onSaved={() => {}} />,
    );

    fireEvent.click(screen.getByRole("radio", { name: "4 stars" }));
    fireEvent.change(screen.getByPlaceholderText("Full name"), {
      target: { value: "Asha Mhatre" },
    });
    fireEvent.change(screen.getByLabelText(/Which trip/), { target: { value: "kerala" } });
    fireEvent.change(screen.getByPlaceholderText("e.g. Excellent hotels, delicious food"), {
      target: { value: "Kerala in the monsoon" },
    });
    fireEvent.change(screen.getByPlaceholderText(/What did you enjoy/), {
      target: { value: "Kerala was calm and green, and the houseboat night was the best part." },
    });
    const fileInput = container.querySelector('input[type="file"]')!;
    fireEvent.change(fileInput, {
      target: { files: [new File(["photo"], "beach.jpg", { type: "image/jpeg" })] },
    });
    expect(await screen.findByAltText("Your photo 1")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Submit review" }));

    await waitFor(() => expect(screen.getByText("Your travel account")).toBeInTheDocument());
    expect(screen.queryByText(/awaiting admin approval/)).toBeNull();
    // The photo preview and every answer stay in the mounted form during re-auth.
    expect(screen.getByAltText("Your photo 1")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Full name")).toHaveValue("Asha Mhatre");
    expect(screen.getByRole("radio", { name: "4 stars", hidden: true })).toHaveAttribute(
      "aria-checked",
      "true",
    );

    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "asha@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "supersecret" } });
    fireEvent.click(screen.getByRole("button", { name: /Sign in to your account/i }));

    expect(await screen.findByText(/Your review is awaiting admin approval/)).toBeInTheDocument();
    const reviewPost = fetchMock.mock.calls.find(
      ([input, init]) =>
        String(input).endsWith("/api/reviews") &&
        (init as RequestInit | undefined)?.method === "POST",
    )?.[1] as RequestInit | undefined;
    const bodies = postBodies(fetchMock);
    expect(bodies).toContainEqual(
      expect.objectContaining({
        name: "Asha Mhatre",
        rating: 4,
        destinationId: "kerala",
        images: [photoKey],
      }),
    );
    expect(reviewPost?.headers).toEqual(
      expect.objectContaining({ Authorization: "Bearer fresh-token" }),
    );
  });
});
