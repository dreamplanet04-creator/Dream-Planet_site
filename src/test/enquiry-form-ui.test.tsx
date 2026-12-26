import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

const authMock = vi.hoisted(() => ({
  requestIdToken: vi.fn().mockResolvedValue("visitor-token"),
}));

const analyticsMock = vi.hoisted(() => ({
  trackEnquirySubmitted: vi.fn(),
  trackReviewSubmitted: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  AUTH_REQUIRED_MESSAGE: "Please sign in to continue.",
  requestIdToken: authMock.requestIdToken,
  getSession: () => null,
  getAuthReady: () => true,
  subscribe: () => () => {},
}));

// Spy on the visitor analytics so the enquiry can be checked for counting the submission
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

import { AdventureEnquiryForm } from "@/components/site/AdventureEnquiryForm";
import { EnquiryForm } from "@/components/site/EnquiryForm";
import { ExperienceEnquiryForm } from "@/components/site/ExperienceEnquiryForm";
import type { ApiFormField, ApiFormSetting } from "@/lib/api/content";
import { destinations } from "@/lib/data";
import { OTHER_DESTINATION_VALUE } from "@/lib/enquiry-forms";

afterEach(() => {
  vi.unstubAllGlobals();
  authMock.requestIdToken.mockResolvedValue("visitor-token");
  analyticsMock.trackEnquirySubmitted.mockClear();
  analyticsMock.trackReviewSubmitted.mockClear();
});

function field(
  key: string,
  label: string,
  kind: ApiFormField["kind"] = "input",
  required = false,
  options: string[] = [],
): ApiFormField {
  return { key, label, kind, placeholder: "", help: "", required, options };
}

function formSetting(
  id: string,
  name: string,
  fields: ApiFormField[],
  text: Partial<ApiFormSetting> = {},
): ApiFormSetting {
  return {
    id,
    name,
    usedOn: "",
    heading: "",
    description: "",
    fields,
    submitLabel: "Send enquiry",
    successMessage: "",
    popupEnabled: true,
    popupHeading: "",
    popupDescription: "",
    ...text,
  };
}

function envelope(data: unknown, status = 200) {
  return new Response(JSON.stringify({ success: true, data }), { status });
}

function failure(code: string, message: string, status: number) {
  return new Response(JSON.stringify({ success: false, error: { code, message } }), { status });
}

function renderWithForms(ui: ReactNode, forms: ApiFormSetting[]) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(["destinations"], destinations);
  queryClient.setQueryData(["form-settings"], forms);
  return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
}

function postBodies(fetchMock: ReturnType<typeof vi.fn>): unknown[] {
  return fetchMock.mock.calls
    .filter(([, init]) => (init as RequestInit | undefined)?.method === "POST")
    .map(([, init]) => JSON.parse(String((init as RequestInit).body)) as unknown);
}

const generalForm = formSetting("general", "General enquiry", [
  field("name", "Your name", "input", true),
  field("phone", "Phone", "input", true),
  field("message", "Anything else", "textarea"),
]);

const packageEnquiryForm = formSetting(
  "package-enquiry",
  "Package enquiry",
  [
    field("name", "Your name", "input", true),
    field("phone", "Phone", "input", true),
    field("travellers", "Travellers", "input", true),
    field("message", "Anything else", "textarea"),
  ],
  {
    successMessage:
      "Thank you. Your enquiry has been noted. This is a demo form and is not sent or saved.",
  },
);

describe("EnquiryForm", () => {
  it("sends one enquiry for the journey and shows the stored success wording", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(envelope({ id: "enq-1", submittedAt: "2026-12-26T10:00:00.000Z" }, 201));
    vi.stubGlobal("fetch", fetchMock);

    renderWithForms(
      <EnquiryForm
        kind="package"
        fields={["name", "phone", "travellers", "message"]}
        packageId="dubai-abu-dhabi-group-tour"
      />,
      [packageEnquiryForm],
    );

    fireEvent.change(screen.getByPlaceholderText("Your full name"), {
      target: { value: "Asha Mhatre" },
    });
    fireEvent.change(screen.getByPlaceholderText("Mobile number"), {
      target: { value: "9833000000" },
    });
    fireEvent.change(screen.getByPlaceholderText(/Hotels, special occasions/), {
      target: { value: "Travelling with a toddler." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send enquiry" }));

    expect(await screen.findByText("Thank you. Your enquiry has been noted.")).toBeInTheDocument();
    expect(screen.queryByText(/demo form/)).toBeNull();
    expect(postBodies(fetchMock)).toEqual([
      {
        type: "Package enquiry",
        name: "Asha Mhatre",
        phone: "9833000000",
        packageId: "dubai-abu-dhabi-group-tour",
        message: "Travelling with a toddler.",
        fields: [{ label: "Travellers", value: "2" }],
      },
    ]);
    // One stored enquiry is one counted `enquiry_submitted` event.
    expect(analyticsMock.trackEnquirySubmitted).toHaveBeenCalledTimes(1);
  });

  it("keeps the visitor's answers and explains a failed send", async () => {
    const fetchMock = vi.fn().mockResolvedValue(failure("SERVICE_UNAVAILABLE", "Down", 503));
    vi.stubGlobal("fetch", fetchMock);

    renderWithForms(<EnquiryForm kind="contact" fields={["name", "phone", "message"]} />, [
      generalForm,
    ]);

    fireEvent.change(screen.getByPlaceholderText("Your full name"), {
      target: { value: "Asha Mhatre" },
    });
    fireEvent.change(screen.getByPlaceholderText("Mobile number"), {
      target: { value: "9833000000" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send enquiry" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Our enquiry service is briefly unavailable. Please try again in a few minutes, or call or WhatsApp us.",
    );
    expect(screen.getByPlaceholderText("Your full name")).toHaveValue("Asha Mhatre");
    expect(screen.queryByRole("status")).toBeNull();
    expect(postBodies(fetchMock)).toHaveLength(1);
    // An enquiry the service did not store is not a counted `enquiry_submitted` event.
    expect(analyticsMock.trackEnquirySubmitted).not.toHaveBeenCalled();
  });

  it("asks for a name before sending anything", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    renderWithForms(<EnquiryForm kind="callback" fields={["name", "phone"]} />, [generalForm]);
    fireEvent.click(screen.getByRole("button", { name: "Send enquiry" }));

    expect(screen.getByRole("alert")).toHaveTextContent("Please tell us your name.");
    expect(postBodies(fetchMock)).toHaveLength(0);
  });
});

describe("Destination selection", () => {
  it("requires a manual destination when Other destination is selected and submits it trimmed", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(envelope({ id: "enq-3", submittedAt: "2026-12-26T10:10:00.000Z" }, 201));
    vi.stubGlobal("fetch", fetchMock);

    renderWithForms(
      <EnquiryForm kind="contact" fields={["name", "phone", "destination", "message"]} />,
      [generalForm],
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
    const custom = screen.getByLabelText("Enter your destination");
    expect(custom).toHaveAttribute("placeholder", "e.g. Japan, Singapore, Vietnam");

    fireEvent.click(screen.getByRole("button", { name: "Send enquiry" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Please enter your destination.");
    expect(postBodies(fetchMock)).toHaveLength(0);

    fireEvent.change(custom, { target: { value: "   " } });
    fireEvent.click(screen.getByRole("button", { name: "Send enquiry" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Please enter your destination.");
    expect(postBodies(fetchMock)).toHaveLength(0);

    fireEvent.change(custom, { target: { value: "  Japan  " } });
    fireEvent.click(screen.getByRole("button", { name: "Send enquiry" }));

    expect(await screen.findByText("Thank you!")).toBeInTheDocument();
    expect(postBodies(fetchMock)).toEqual([
      {
        type: "Contact",
        name: "Asha Mhatre",
        phone: "9833000000",
        customDestination: "Japan",
      },
    ]);
  });

  it("keeps the manual destination after a failed send and clears it when switching back", async () => {
    const fetchMock = vi.fn().mockResolvedValue(failure("SERVICE_UNAVAILABLE", "Down", 503));
    vi.stubGlobal("fetch", fetchMock);

    renderWithForms(<EnquiryForm kind="contact" fields={["name", "phone", "destination"]} />, [
      generalForm,
    ]);

    fireEvent.change(screen.getByPlaceholderText("Your full name"), {
      target: { value: "Asha Mhatre" },
    });
    fireEvent.change(screen.getByPlaceholderText("Mobile number"), {
      target: { value: "9833000000" },
    });
    const select = screen.getAllByRole("combobox")[0]!;
    fireEvent.change(select, { target: { value: OTHER_DESTINATION_VALUE } });
    fireEvent.change(screen.getByLabelText("Enter your destination"), {
      target: { value: "Vietnam" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send enquiry" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("briefly unavailable");
    expect(screen.getByLabelText("Enter your destination")).toHaveValue("Vietnam");

    fireEvent.change(select, { target: { value: destinations[0]!.name } });
    expect(screen.queryByLabelText("Enter your destination")).toBeNull();

    fireEvent.change(select, { target: { value: OTHER_DESTINATION_VALUE } });
    expect(screen.getByLabelText("Enter your destination")).toHaveValue("");
  });
});

describe("Listed and experience destination selection", () => {
  it("still submits a listed destination as a destinationId without customDestination", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(envelope({ id: "enq-4", submittedAt: "2026-12-26T10:12:00.000Z" }, 201));
    vi.stubGlobal("fetch", fetchMock);

    renderWithForms(<EnquiryForm kind="contact" fields={["name", "phone", "destination"]} />, [
      generalForm,
    ]);

    fireEvent.change(screen.getByPlaceholderText("Your full name"), {
      target: { value: "Asha Mhatre" },
    });
    fireEvent.change(screen.getByPlaceholderText("Mobile number"), {
      target: { value: "9833000000" },
    });
    fireEvent.change(screen.getAllByRole("combobox")[0]!, {
      target: { value: destinations[0]!.name },
    });
    expect(screen.queryByLabelText("Enter your destination")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Send enquiry" }));

    expect(await screen.findByText("Thank you!")).toBeInTheDocument();
    const bodies = postBodies(fetchMock) as Record<string, unknown>[];
    expect(bodies[0]).toMatchObject({
      type: "Contact",
      destinationId: destinations[0]!.slug,
    });
    expect(bodies[0]?.["customDestination"]).toBeUndefined();
  });

  it("submits Other destination from an experience form as a custom destination", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(envelope({ id: "enq-5", submittedAt: "2026-12-26T10:15:00.000Z" }, 201));
    vi.stubGlobal("fetch", fetchMock);

    renderWithForms(<AdventureEnquiryForm />, []);

    fireEvent.change(screen.getByPlaceholderText("Your full name"), {
      target: { value: "Asha Mhatre" },
    });
    fireEvent.change(screen.getByPlaceholderText("+91 00000 00000"), {
      target: { value: "9833000000" },
    });
    fireEvent.change(screen.getByPlaceholderText("you@email.com"), {
      target: { value: "asha@example.com" },
    });
    fireEvent.change(screen.getAllByRole("combobox")[0]!, {
      target: { value: OTHER_DESTINATION_VALUE },
    });
    fireEvent.change(screen.getByLabelText("Enter your destination"), {
      target: { value: "Japan" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send enquiry" }));

    expect(await screen.findByText("Thank you!")).toBeInTheDocument();
    const bodies = postBodies(fetchMock) as Record<string, unknown>[];
    expect(bodies[0]).toMatchObject({
      type: "Adventure",
      name: "Asha Mhatre",
      phone: "9833000000",
      email: "asha@example.com",
      customDestination: "Japan",
    });
    expect(bodies[0]?.["destinationId"]).toBeUndefined();
  });
});

describe("ExperienceEnquiryForm", () => {
  it("uses live wording for the button and sends the experience enquiry", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(envelope({ id: "enq-2", submittedAt: "2026-12-26T10:05:00.000Z" }, 201));
    vi.stubGlobal("fetch", fetchMock);
    const stored = formSetting(
      "corporate",
      "Corporate enquiry",
      [
        field("name", "Contact person name", "input", true),
        field("company", "Company name", "input", true),
        field("message", "Additional message", "textarea"),
      ],
      {
        submitLabel: "Preview enquiry",
        successMessage: "Thank you. Our corporate desk will reply within one working day.",
      },
    );

    renderWithForms(
      <ExperienceEnquiryForm type="Corporate" context={{ destinations }}>
        <label>
          Full name
          <input name="name" required />
        </label>
        <label>
          Mobile number
          <input name="phone" required />
        </label>
        <label>
          Company name
          <input name="company" required />
        </label>
      </ExperienceEnquiryForm>,
      [stored],
    );

    expect(screen.getByRole("button", { name: "Send enquiry" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Preview enquiry" })).toBeNull();

    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Asha Mhatre" } });
    fireEvent.change(screen.getByLabelText("Mobile number"), { target: { value: "9833000000" } });
    fireEvent.change(screen.getByLabelText("Company name"), {
      target: { value: "Sample Company Pvt Ltd" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send enquiry" }));

    expect(
      await screen.findByText("Thank you. Our corporate desk will reply within one working day."),
    ).toBeInTheDocument();
    expect(postBodies(fetchMock)).toEqual([
      {
        type: "Corporate",
        name: "Asha Mhatre",
        phone: "9833000000",
        fields: [{ label: "Company name", value: "Sample Company Pvt Ltd" }],
      },
    ]);
  });
});
