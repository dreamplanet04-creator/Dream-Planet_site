import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const authMock = vi.hoisted(() => ({
  requestIdToken: vi.fn().mockResolvedValue("visitor-token"),
}));

const analyticsMock = vi.hoisted(() => ({
  trackReviewSubmitted: vi.fn(),
  trackEnquirySubmitted: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  AUTH_REQUIRED_MESSAGE: "Please sign in to continue.",
  requestIdToken: authMock.requestIdToken,
  getSession: () => null,
  getAuthReady: () => true,
  subscribe: () => () => {},
}));

// Spy on the visitor analytics so the review can be checked for counting the submission
// without the test having to read analytics requests out of the fetch stub.
vi.mock("@/lib/analytics", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/analytics")>();
  return { ...actual, ...analyticsMock };
});

vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({
    session: { user: { id: "visitor-1", name: "Asha" } },
    user: { id: "visitor-1", name: "Asha" },
    isSignedIn: true,
    ready: true,
  }),
}));

import { ReviewCard } from "@/components/site/ReviewCard";
import { ReviewForm } from "@/components/site/ReviewForm";
import { destinations } from "@/lib/data";
import { seedReviews } from "@/lib/reviews";
import { listReviews } from "@/lib/store";
import { OTHER_DESTINATION_VALUE } from "@/lib/enquiry-forms";

// The toasts need a <Toaster> to render into; stub them so the form can be driven directly.
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const review = seedReviews[0]!;

function renderWithQueries(ui: ReactNode) {
  const queryClient = new QueryClient();
  queryClient.setQueryData(["media"], []);
  queryClient.setQueryData(["destinations"], destinations);
  const tree = (content: ReactNode) => (
    <QueryClientProvider client={queryClient}>{content}</QueryClientProvider>
  );
  const result = render(tree(ui));
  return {
    ...result,
    rerenderWithQueries: (content: ReactNode) => result.rerender(tree(content)),
  };
}

describe("ReviewCard", () => {
  it("shows the headline, stars, traveller and date", () => {
    renderWithQueries(<ReviewCard review={review} />);
    expect(screen.getByText(review.title)).toBeInTheDocument();
    expect(screen.getByText(review.name)).toBeInTheDocument();
    expect(screen.getByLabelText(`${review.rating} out of 5 stars`)).toBeInTheDocument();
    expect(screen.getByText(/15 Nov 2026/)).toBeInTheDocument();
  });

  it("expands and collapses a long story", () => {
    renderWithQueries(<ReviewCard review={review} />);
    fireEvent.click(screen.getByRole("button", { name: "Show more" }));
    expect(screen.getByRole("button", { name: "Show less" })).toBeInTheDocument();
  });

  it("switches between the photos of a multi-photo review", () => {
    renderWithQueries(<ReviewCard review={review} />);
    const thumbs = screen.getAllByRole("button", { name: /Show photo/ });
    expect(thumbs).toHaveLength(review.images.length);
    fireEvent.click(thumbs[1]!);
    expect(thumbs[1]).toHaveAttribute("aria-pressed", "true");
  });

  it("offers a delete action only when one is passed in", () => {
    const { rerenderWithQueries } = renderWithQueries(<ReviewCard review={review} />);
    expect(screen.queryByRole("button", { name: /Remove from this device/ })).toBeNull();
    rerenderWithQueries(<ReviewCard review={review} onDelete={() => {}} />);
    expect(screen.getByRole("button", { name: /Remove from this device/ })).toBeInTheDocument();
  });
});

describe("ReviewForm", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
    authMock.requestIdToken.mockResolvedValue("visitor-token");
    analyticsMock.trackReviewSubmitted.mockClear();
    analyticsMock.trackEnquirySubmitted.mockClear();
  });

  const receipt = { id: "rev-1", status: "pending", createdAt: "2026-12-26T10:00:00.000Z" };

  function ok(data: unknown, status = 200): Response {
    return new Response(JSON.stringify({ success: true, data }), { status });
  }

  function failed(code: string, message: string, status: number, details?: unknown): Response {
    return new Response(
      JSON.stringify({ success: false, error: { code, message, ...(details ? { details } : {}) } }),
      { status },
    );
  }

  function stubFetch(handler: (url: string, init?: RequestInit) => Response) {
    const fetchMock = vi.fn((input: unknown, init?: RequestInit) =>
      Promise.resolve(handler(String(input), init)),
    );
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }

  function postBodies(fetchMock: ReturnType<typeof vi.fn>): unknown[] {
    return fetchMock.mock.calls
      .filter(([, init]) => (init as RequestInit | undefined)?.method === "POST")
      .map(([, init]) => {
        const body = (init as RequestInit).body;
        return typeof body === "string" ? (JSON.parse(body) as unknown) : body;
      });
  }

  function fillValidForm(destination = "kerala") {
    fireEvent.click(screen.getByRole("radio", { name: "4 stars" }));
    fireEvent.change(screen.getByPlaceholderText("Full name"), {
      target: { value: "Asha Mhatre" },
    });
    fireEvent.change(screen.getByLabelText(/Which trip/), { target: { value: destination } });
    fireEvent.change(screen.getByPlaceholderText("e.g. Excellent hotels, delicious food"), {
      target: { value: "Kerala in the monsoon" },
    });
    fireEvent.change(screen.getByPlaceholderText(/What did you enjoy/), {
      target: { value: "Kerala was calm and green, and the houseboat night was the best part." },
    });
  }

  it("asks for a name before sending anything", () => {
    const fetchMock = stubFetch(() => ok(receipt, 201));
    renderWithQueries(<ReviewForm onSaved={() => {}} />);
    fireEvent.submit(screen.getByRole("button", { name: "Submit review" }).closest("form")!);
    expect(screen.getByRole("alert")).toHaveTextContent("Please tell us your name.");
    expect(postBodies(fetchMock)).toEqual([]);
  });

  it("submits the review to the API and confirms only after it is stored", async () => {
    const fetchMock = stubFetch((url) =>
      url.endsWith("/api/reviews") ? ok(receipt, 201) : ok([]),
    );
    const onSaved = vi.fn();
    renderWithQueries(<ReviewForm defaultDestination="kerala" onSaved={onSaved} />);
    fillValidForm();

    fireEvent.click(screen.getByRole("button", { name: "Submit review" }));

    expect(await screen.findByText(/Your review is awaiting admin approval/)).toBeInTheDocument();
    expect(postBodies(fetchMock)).toEqual([
      {
        name: "Asha Mhatre",
        rating: 4,
        title: "Kerala in the monsoon",
        text: "Kerala was calm and green, and the houseboat night was the best part.",
        destinationId: "kerala",
      },
    ]);
    // The confirmation replaces the form; nothing is stored on this device.
    expect(screen.queryByRole("button", { name: "Submit review" })).toBeNull();
    expect(listReviews()).toHaveLength(0);
    // One stored review is one counted `review_submitted` event.
    expect(analyticsMock.trackReviewSubmitted).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(onSaved).toHaveBeenCalledTimes(1);
  });

  it("submits a manually entered destination when Other destination is selected", async () => {
    const fetchMock = stubFetch((url) =>
      url.endsWith("/api/reviews") ? ok(receipt, 201) : ok([]),
    );
    renderWithQueries(<ReviewForm onSaved={() => {}} />);
    fillValidForm(OTHER_DESTINATION_VALUE);
    fireEvent.change(screen.getByLabelText("Enter your destination"), {
      target: { value: "  Japan  " },
    });

    fireEvent.click(screen.getByRole("button", { name: "Submit review" }));

    expect(await screen.findByText(/Your review is awaiting admin approval/)).toBeInTheDocument();
    expect(postBodies(fetchMock)).toEqual([
      {
        name: "Asha Mhatre",
        rating: 4,
        title: "Kerala in the monsoon",
        text: "Kerala was calm and green, and the houseboat night was the best part.",
        customDestination: "Japan",
      },
    ]);
  });

  it("requires a trimmed custom destination and preserves it when the API fails", async () => {
    stubFetch(() => failed("SERVICE_UNAVAILABLE", "Down", 503));
    renderWithQueries(<ReviewForm onSaved={() => {}} />);
    fillValidForm(OTHER_DESTINATION_VALUE);
    const custom = screen.getByLabelText("Enter your destination");

    fireEvent.click(screen.getByRole("button", { name: "Submit review" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Please enter your destination.");

    fireEvent.change(custom, { target: { value: "   " } });
    fireEvent.click(screen.getByRole("button", { name: "Submit review" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Please enter your destination.");

    fireEvent.change(custom, { target: { value: "Vietnam" } });
    fireEvent.click(screen.getByRole("button", { name: "Submit review" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/briefly unavailable/);
    expect(screen.getByLabelText("Enter your destination")).toHaveValue("Vietnam");

    // Switching back to a listed destination clears the manual destination.
    fireEvent.change(screen.getByLabelText(/Which trip/), { target: { value: "kerala" } });
    expect(screen.queryByLabelText("Enter your destination")).toBeNull();
    fireEvent.change(screen.getByLabelText(/Which trip/), {
      target: { value: OTHER_DESTINATION_VALUE },
    });
    expect(screen.getByLabelText("Enter your destination")).toHaveValue("");
  });

  it("keeps the visitor's answers and shows the reason when the API rejects it", async () => {
    stubFetch(() =>
      failed("VALIDATION_ERROR", "Body validation failed.", 400, [
        { path: "text", message: "Review text must be 4000 characters or fewer." },
      ]),
    );
    renderWithQueries(<ReviewForm defaultDestination="kerala" onSaved={() => {}} />);
    fillValidForm();

    fireEvent.click(screen.getByRole("button", { name: "Submit review" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Review text must be 4000 characters or fewer.",
    );
    // No fake success, and the form still holds what the visitor typed.
    expect(screen.queryByText(/awaiting admin approval/)).toBeNull();
    expect(screen.getByPlaceholderText("Full name")).toHaveValue("Asha Mhatre");
    expect(screen.getByPlaceholderText(/What did you enjoy/)).toHaveValue(
      "Kerala was calm and green, and the houseboat night was the best part.",
    );
    // A rejected review is not a submitted review.
    expect(analyticsMock.trackReviewSubmitted).not.toHaveBeenCalled();
  });

  it("reports a network failure without claiming success", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    renderWithQueries(<ReviewForm defaultDestination="kerala" onSaved={() => {}} />);
    fillValidForm();

    fireEvent.click(screen.getByRole("button", { name: "Submit review" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/We couldn't reach our server/);
    expect(screen.queryByText(/awaiting admin approval/)).toBeNull();
    expect(screen.getByRole("button", { name: "Submit review" })).toBeEnabled();
  });

  it("sends one submission while a submission is in flight", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const fetchMock = vi.fn(async () => {
      await gate;
      return ok(receipt, 201);
    });
    vi.stubGlobal("fetch", fetchMock);
    renderWithQueries(<ReviewForm defaultDestination="kerala" onSaved={() => {}} />);
    fillValidForm();

    const form = screen.getByRole("button", { name: "Submit review" }).closest("form")!;
    fireEvent.submit(form);
    fireEvent.submit(form);
    expect(await screen.findByRole("button", { name: "Sending…" })).toBeDisabled();
    release();

    expect(await screen.findByText(/Your review is awaiting admin approval/)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("offers a photo picker", () => {
    renderWithQueries(<ReviewForm onSaved={() => {}} />);
    expect(screen.getByRole("button", { name: /Add photo/ })).toBeInTheDocument();
  });
});
