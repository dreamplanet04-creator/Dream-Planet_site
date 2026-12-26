import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const authMock = vi.hoisted(() => ({
  requestIdToken: vi.fn().mockResolvedValue("visitor-token"),
}));

vi.mock("@/lib/auth", () => ({
  AUTH_REQUIRED_MESSAGE: "Please sign in to continue.",
  requestIdToken: authMock.requestIdToken,
}));

import {
  getDepartureCities,
  getDepartureCity,
  getFormSettings,
  getPackage,
  getPackages,
  getPublicSettings,
  getReviews,
  submitEnquiry,
  submitReview,
  uploadReviewImage,
} from "@/lib/api/content";

beforeEach(() => {
  authMock.requestIdToken.mockReset();
  authMock.requestIdToken.mockResolvedValue("visitor-token");
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("public package and departure-city APIs", () => {
  it("requests packages with supported destination and category filters", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ success: true, data: [] }), { status: 200 }),
      );
    vi.stubGlobal("fetch", fetchMock);

    await getPackages({ destination: "bali", category: "Honeymoon" });

    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:5000/api/packages?destination=bali&category=Honeymoon",
      expect.any(Object),
    );
  });

  it("loads package and departure city details by encoded slug", async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation(
        () => new Response(JSON.stringify({ success: true, data: {} }), { status: 200 }),
      );
    vi.stubGlobal("fetch", fetchMock);

    await getPackage("bali escape");
    await getDepartureCity("new city");

    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      "http://localhost:5000/api/packages/bali%20escape",
      "http://localhost:5000/api/departure-cities/new%20city",
    ]);
  });

  it("loads only the public departure city list", async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation(
        () => new Response(JSON.stringify({ success: true, data: [] }), { status: 200 }),
      );
    vi.stubGlobal("fetch", fetchMock);

    await getDepartureCities();

    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:5000/api/departure-cities",
      expect.any(Object),
    );
  });

  it("requests and validates the backend's public settings projection", async () => {
    const settings = {
      business: {
        name: "Travel Company",
        tagline: "",
        phone: "1234567890",
        otherPhones: "",
        email: "hello@example.com",
        address: "",
        whatsapp: "",
        website: "",
      },
      social: { instagram: "", facebook: "", youtube: "", other: [] },
      seo: { title: "", description: "", image: "" },
      website: {
        headerCtaLabel: "Plan",
        headerCtaLink: "/plan",
        headerPhone: "",
        footerDescription: "",
        footerCopyright: "",
        services: [],
        popupEnabled: false,
        popupDelaySeconds: 0,
        popupHeading: "",
        popupDescription: "",
      },
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ success: true, data: settings }), { status: 200 }),
      );
    vi.stubGlobal("fetch", fetchMock);

    await expect(getPublicSettings()).resolves.toEqual(settings);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:5000/api/settings",
      expect.any(Object),
    );
  });

  it("rejects an empty public settings response instead of returning demo values", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ success: true, data: null }), { status: 200 }),
      );
    vi.stubGlobal("fetch", fetchMock);

    await expect(getPublicSettings()).rejects.toMatchObject({
      code: "INVALID_RESPONSE",
    });
  });

  it("requests reviews from the public endpoint and excludes non-published records", async () => {
    const published = {
      id: "rev-public",
      name: "Riya Shah",
      rating: 5,
      title: "A thoughtful trip",
      text: "The itinerary was well planned and every transfer was easy.",
      destinationId: "kerala",
      images: [],
      status: "published",
      featured: true,
      createdAt: "2026-12-01T10:00:00.000Z",
    };
    const pending = { ...published, id: "rev-pending", status: "pending" };
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ success: true, data: [published, pending] }), {
        status: 200,
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(getReviews()).resolves.toEqual([published]);
    expect(fetchMock).toHaveBeenCalledWith("http://localhost:5000/api/reviews", expect.any(Object));
  });

  it("keeps the custom destination of a published review", async () => {
    const custom = {
      id: "rev-custom",
      name: "Riya Shah",
      rating: 5,
      title: "Japan at our own pace",
      text: "A long enough story about our custom trip to Japan with the family.",
      destinationId: "",
      customDestination: "Japan",
      images: [],
      status: "published",
      featured: false,
      createdAt: "2026-12-02T10:00:00.000Z",
    };
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ success: true, data: [custom] }), { status: 200 }),
        ),
    );

    await expect(getReviews()).resolves.toEqual([custom]);
  });
});

describe("enquiry form settings and submissions", () => {
  const storedForm = {
    id: "corporate",
    name: "Corporate enquiry",
    usedOn: "Corporate",
    heading: "Plan your offsite",
    description: "Tell us about the team.",
    fields: [
      {
        key: "company",
        label: "Company name",
        kind: "input",
        placeholder: "Registered company name",
        help: "",
        required: true,
        options: [],
      },
      {
        key: "eventType",
        label: "Event type",
        kind: "select",
        placeholder: "",
        help: "",
        required: true,
        options: ["Conference", "Incentive travel"],
      },
    ],
    submitLabel: "Send enquiry",
    successMessage: "Thank you. Your enquiry has been noted.",
    popupEnabled: false,
    popupHeading: "Corporate offsites",
    popupDescription: "Share the brief and we'll plan the rest.",
  };

  it("loads the configured forms in the order the service returns them", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ success: true, data: [storedForm] }), { status: 200 }),
      );
    vi.stubGlobal("fetch", fetchMock);

    await expect(getFormSettings()).resolves.toEqual([storedForm]);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:5000/api/form-settings",
      expect.any(Object),
    );
  });

  it("treats a missing popup switch as on and missing wording as empty", async () => {
    const sparse = {
      id: "general",
      name: "General enquiry",
      fields: [{ key: "name", label: "Your name", kind: "input" }],
    };
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ success: true, data: [sparse] }), { status: 200 }),
        ),
    );

    await expect(getFormSettings()).resolves.toEqual([
      {
        id: "general",
        name: "General enquiry",
        usedOn: "",
        heading: "",
        description: "",
        fields: [
          {
            key: "name",
            label: "Your name",
            kind: "input",
            placeholder: "",
            help: "",
            required: false,
            options: [],
          },
        ],
        submitLabel: "",
        successMessage: "",
        popupEnabled: true,
        popupHeading: "",
        popupDescription: "",
      },
    ]);
  });

  it("rejects form settings the Website cannot render", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            success: true,
            data: [{ id: "general", name: "General", fields: [{ key: "name", kind: "slider" }] }],
          }),
          { status: 200 },
        ),
      ),
    );

    await expect(getFormSettings()).rejects.toMatchObject({ code: "INVALID_RESPONSE" });

    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ success: true, data: { forms: [] } }), { status: 200 }),
        ),
    );
    await expect(getFormSettings()).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
  });

  it("submits an enquiry once and returns its receipt", async () => {
    const receipt = { id: "enq-1", submittedAt: "2026-12-26T10:00:00.000Z" };
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ success: true, data: receipt }), { status: 201 }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const submission = {
      type: "Corporate" as const,
      name: "Asha Mhatre",
      phone: "9833000000",
      email: "asha@example.com",
      fields: [{ label: "Company name", value: "Sample Company Pvt Ltd" }],
    };

    await expect(submitEnquiry(submission)).resolves.toEqual(receipt);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(authMock.requestIdToken).toHaveBeenCalledWith(true);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:5000/api/enquiries",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({ Authorization: "Bearer visitor-token" }),
        body: JSON.stringify(submission),
      }),
    );
  });

  it("blocks an enquiry without a Firebase token and never calls fetch", async () => {
    authMock.requestIdToken.mockResolvedValue(null);
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      submitEnquiry({ type: "Contact", name: "Asha", phone: "9833000000" }),
    ).rejects.toMatchObject({ status: 401, code: "UNAUTHENTICATED" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects an enquiry receipt that carries no usable reference", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ success: true, data: { id: "enq-1" } }), { status: 201 }),
        ),
    );

    await expect(
      submitEnquiry({ type: "Contact", name: "Asha", phone: "9833000000" }),
    ).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
  });
});

describe("public review submission APIs", () => {
  it("submits a review once and returns the pending receipt", async () => {
    const receipt = { id: "rev-1", status: "pending", createdAt: "2026-12-26T10:00:00.000Z" };
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ success: true, data: receipt }), { status: 201 }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const submission = {
      name: "Asha Mhatre",
      rating: 4,
      title: "Kerala in the monsoon",
      text: "Kerala was calm and green, and the houseboat night was the best part.",
      destinationId: "kerala",
      images: ["reviews-beach-day-1a2b3c4d"],
    };

    await expect(submitReview(submission)).resolves.toEqual(receipt);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:5000/api/reviews",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({ Authorization: "Bearer visitor-token" }),
        body: JSON.stringify(submission),
      }),
    );
  });

  it("blocks a review submission without a Firebase token", async () => {
    authMock.requestIdToken.mockResolvedValue(null);
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      submitReview({
        name: "Asha",
        rating: 5,
        title: "Great trip",
        text: "A long enough review body for the service to accept.",
        destinationId: "kerala",
      }),
    ).rejects.toMatchObject({ status: 401, code: "UNAUTHENTICATED" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses a review receipt that is not pending", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            success: true,
            data: { id: "rev-1", status: "published", createdAt: "2026-12-26T10:00:00.000Z" },
          }),
          { status: 201 },
        ),
      ),
    );

    await expect(
      submitReview({
        name: "Asha",
        rating: 5,
        title: "Great trip",
        text: "A long enough review body for the service to accept.",
        destinationId: "kerala",
      }),
    ).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
  });

  it("uploads a review photo as raw bytes under the reviews folder", async () => {
    const receipt = { key: "reviews-beach-day-1a2b3c4d", url: "https://media.example/x.jpg" };
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ success: true, data: receipt }), { status: 201 }),
      );
    vi.stubGlobal("fetch", fetchMock);
    const photo = new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: "image/jpeg" });

    await expect(uploadReviewImage(photo, "review-photo-1.jpg")).resolves.toEqual(receipt);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:5000/api/reviews/images?filename=review-photo-1.jpg",
      expect.objectContaining({
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "image/jpeg",
          Authorization: "Bearer visitor-token",
        },
        body: photo,
      }),
    );
  });

  it("refuses a photo receipt without a usable media key", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ success: true, data: { key: "Not A Key", url: null } }), {
          status: 201,
        }),
      ),
    );

    await expect(
      uploadReviewImage(new Blob(["x"], { type: "image/png" }), "review-photo-1.png"),
    ).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
  });
});
