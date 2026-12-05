import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ReviewCard } from "@/components/site/ReviewCard";
import { ReviewForm } from "@/components/site/ReviewForm";
import { seedReviews } from "@/lib/reviews";
import { listReviews } from "@/lib/store";

// The toasts need a <Toaster> to render into; stub them so the form can be driven directly.
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const review = seedReviews[0]!;

describe("ReviewCard", () => {
  it("shows the headline, stars, traveller and date", () => {
    render(<ReviewCard review={review} />);
    expect(screen.getByText(review.title)).toBeInTheDocument();
    expect(screen.getByText(review.name)).toBeInTheDocument();
    expect(screen.getByLabelText(`${review.rating} out of 5 stars`)).toBeInTheDocument();
    expect(screen.getByText(/15 Nov 2026/)).toBeInTheDocument();
  });

  it("expands and collapses a long story", () => {
    render(<ReviewCard review={review} />);
    fireEvent.click(screen.getByRole("button", { name: "Show more" }));
    expect(screen.getByRole("button", { name: "Show less" })).toBeInTheDocument();
  });

  it("switches between the photos of a multi-photo review", () => {
    render(<ReviewCard review={review} />);
    const thumbs = screen.getAllByRole("button", { name: /Show photo/ });
    expect(thumbs).toHaveLength(review.images.length);
    fireEvent.click(thumbs[1]!);
    expect(thumbs[1]).toHaveAttribute("aria-pressed", "true");
  });

  it("offers a delete action only when one is passed in", () => {
    const { rerender } = render(<ReviewCard review={review} />);
    expect(screen.queryByRole("button", { name: /Remove from this device/ })).toBeNull();
    rerender(<ReviewCard review={review} onDelete={() => {}} />);
    expect(screen.getByRole("button", { name: /Remove from this device/ })).toBeInTheDocument();
  });
});

describe("ReviewForm", () => {
  beforeEach(() => localStorage.clear());

  it("asks for a name before saving", () => {
    render(<ReviewForm onSaved={() => {}} />);
    fireEvent.submit(screen.getByRole("button", { name: "Publish my review" }).closest("form")!);
    expect(screen.getByRole("alert")).toHaveTextContent("Please tell us your name.");
    expect(listReviews()).toHaveLength(0);
  });

  it("saves the review with the chosen star rating and destination", () => {
    const onSaved = vi.fn();
    render(<ReviewForm defaultDestination="kerala" onSaved={onSaved} />);
    fireEvent.click(screen.getByRole("radio", { name: "4 stars" }));
    fireEvent.change(screen.getByPlaceholderText("Full name"), {
      target: { value: "Asha Mhatre" },
    });
    fireEvent.change(screen.getByPlaceholderText(/What did you enjoy/), {
      target: { value: "Kerala was calm and green, and the houseboat night was the best part." },
    });
    fireEvent.submit(screen.getByRole("button", { name: "Publish my review" }).closest("form")!);

    const stored = listReviews();
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      name: "Asha Mhatre",
      rating: 4,
      destination: "kerala",
      status: "pending",
    });
    expect(onSaved).toHaveBeenCalledTimes(1);
  });

  it("offers a photo picker", () => {
    render(<ReviewForm onSaved={() => {}} />);
    expect(screen.getByRole("button", { name: /Add photo/ })).toBeInTheDocument();
  });
});
