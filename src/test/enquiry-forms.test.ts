import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/client";
import type { ApiFormField, ApiFormSetting } from "@/lib/api/content";
import { departureCities, destinations, packages } from "@/lib/data";
import {
  OTHER_DESTINATION_VALUE,
  buildEnquiry,
  configuredCopy,
  customDestinationProblem,
  enquiryErrorMessage,
  formIdForEnquiryType,
  formatMonth,
  readFormValues,
  resolveFormSetting,
} from "@/lib/enquiry-forms";

function field(
  key: string,
  label: string,
  kind: ApiFormField["kind"] = "input",
  required = false,
  options: string[] = [],
): ApiFormField {
  return { key, label, kind, placeholder: "", help: "", required, options };
}

function form(id: string, fields: ApiFormField[]): ApiFormSetting {
  return {
    id,
    name: `${id} enquiry`,
    usedOn: "",
    heading: "",
    description: "",
    fields,
    submitLabel: "Send enquiry",
    successMessage: "",
    popupEnabled: true,
    popupHeading: "",
    popupDescription: "",
  };
}

const corporateForm = form("corporate", [
  field("name", "Contact person name", "input", true),
  field("company", "Company name", "input", true),
  field("email", "Work email", "input", true),
  field("phone", "Mobile number"),
  field("eventType", "Event type", "select", true, [
    "Meeting",
    "Conference",
    "Incentive travel",
    "Exhibition",
    "Corporate retreat",
    "Team building",
    "Educational tour",
  ]),
  field("destination", "Destination", "select", true, ["Dubai", "Thailand"]),
  field("travelMonth", "Travel month", "input", true),
  field("delegates", "Number of delegates", "input", true),
  field("duration", "Duration (days)", "input", true),
  field("budget", "Budget range", "select", true, [
    "Under ₹5 lakh",
    "₹5–15 lakh",
    "₹15–30 lakh",
    "Above ₹30 lakh",
    "To be discussed",
  ]),
  field("logistics", "Venue / logistics requirements", "textarea"),
  field("message", "Additional message", "textarea"),
]);

describe("stored form lookup", () => {
  it("maps enquiry types onto stored form ids and rejects unusable ones", () => {
    expect(formIdForEnquiryType("Custom trip")).toBe("custom-trip");
    expect(formIdForEnquiryType("Package enquiry")).toBe("package-enquiry");
    expect(formIdForEnquiryType("  Group ")).toBe("group");
    expect(formIdForEnquiryType("///")).toBeNull();
  });

  it("falls back to the general form for types without a dedicated one", () => {
    const general = form("general", [field("name", "Name", "input", true)]);
    const forms = [general, corporateForm];

    expect(resolveFormSetting(forms, "Corporate")).toBe(corporateForm);
    expect(resolveFormSetting(forms, "Custom trip")).toBe(general);
    expect(resolveFormSetting(forms, "Contact")).toBe(general);
    expect(resolveFormSetting([corporateForm], "Callback")).toBeNull();
  });
});

describe("formatMonth", () => {
  it("turns month inputs into planner-friendly text", () => {
    expect(formatMonth("2027-01")).toBe("January 2027");
    expect(formatMonth("2026-12")).toBe("December 2026");
    expect(formatMonth("2027-13")).toBe("2027-13");
    expect(formatMonth("Spring 2027")).toBe("Spring 2027");
  });
});

describe("buildEnquiry", () => {
  it("sends every answer under the label of its stored question", () => {
    const { submission, problems } = buildEnquiry(
      "Corporate",
      {
        name: ["Asha Mhatre"],
        company: ["Sample Company Pvt Ltd"],
        email: ["asha@example.com"],
        phone: ["+91 98330 00000"],
        eventType: ["Incentive travel"],
        destination: ["Thailand"],
        travelMonth: ["2027-03"],
        delegates: ["40"],
        duration: ["4"],
        budget: ["₹15–30 lakh"],
        logistics: ["Coach transfers from Bangkok"],
      },
      { form: corporateForm, destinations },
    );

    expect(problems).toEqual([]);
    expect(submission).toEqual({
      type: "Corporate",
      name: "Asha Mhatre",
      phone: "+91 98330 00000",
      email: "asha@example.com",
      destinationId: "thailand",
      fields: [
        { label: "Company name", value: "Sample Company Pvt Ltd" },
        { label: "Event type", value: "Incentive travel" },
        { label: "Destination", value: "Thailand" },
        { label: "Travel month", value: "March 2027" },
        { label: "Number of delegates", value: "40" },
        { label: "Duration (days)", value: "4" },
        { label: "Budget range", value: "₹15–30 lakh" },
        { label: "Venue / logistics requirements", value: "Coach transfers from Bangkok" },
      ],
    });
  });

  it("blocks a submission when a stored question is required and unanswered", () => {
    const { submission, problems } = buildEnquiry(
      "Corporate",
      {
        name: ["Asha Mhatre"],
        company: ["Sample Company Pvt Ltd"],
        email: ["asha@example.com"],
        phone: ["9833000000"],
        eventType: ["Conference"],
        destination: ["Dubai"],
        travelMonth: ["2027-03"],
        delegates: ["4"],
        duration: ["2"],
      },
      { form: corporateForm, destinations },
    );

    expect(submission).toBeNull();
    expect(problems).toEqual(["Budget range is required."]);
  });

  it("blocks an answer the stored select cannot take and has no open option for", () => {
    const { submission, problems } = buildEnquiry(
      "Corporate",
      {
        name: ["Asha Mhatre"],
        phone: ["9833000000"],
        email: ["asha@example.com"],
        company: ["Sample Company Pvt Ltd"],
        eventType: ["Wedding"],
        destination: ["Dubai"],
        travelMonth: ["2027-03"],
        delegates: ["4"],
        duration: ["2"],
        budget: ["To be discussed"],
      },
      { form: corporateForm, destinations },
    );

    expect(submission).toBeNull();
    expect(problems).toEqual([
      "Event type only accepts Meeting, Conference, Incentive travel, Exhibition, Corporate retreat, Team building, Educational tour on our form.",
    ]);
  });

  it("keeps an answer the stored select only allows as an open option in the message", () => {
    const honeymoonForm = form("honeymoon", [
      field("name", "Name", "input", true),
      field("phone", "Phone number"),
      field("email", "Email", "input", true),
      field("destination", "Preferred destination", "select", true, ["Open to recommendations"]),
      field("travellers", "Number of travellers", "input", true),
    ]);

    const { submission, problems } = buildEnquiry(
      "Honeymoon",
      {
        name: ["Riya Shah"],
        phone: ["9833000000"],
        email: ["riya@example.com"],
        destination: ["Maldives"],
        travellers: ["2"],
      },
      { form: honeymoonForm, destinations },
    );

    expect(problems).toEqual([]);
    expect(submission?.destinationId).toBe("maldives");
    expect(submission?.fields).toEqual([
      { label: "Preferred destination", value: "Open to recommendations" },
      { label: "Number of travellers", value: "2" },
    ]);
    expect(submission?.message).toBe("Preferred destination: Maldives");
  });

  it("relays an optional select the stored form does not offer and still records the city", () => {
    const familyForm = form("family", [
      field("name", "Full name", "input", true),
      field("phone", "Phone"),
      field("email", "Email", "input", true),
      field("destination", "Destination", "select", true, ["Kerala"]),
      field("adults", "Number of adults", "input", true),
      field("children", "Number of children", "input", true),
      field("departureCity", "Departure city", "select", false, ["Not decided"]),
    ]);

    const { submission, problems } = buildEnquiry(
      "Family",
      {
        name: ["Ravi Patil"],
        phone: ["9833000000"],
        email: ["ravi@example.com"],
        destination: ["Kerala"],
        adults: ["2"],
        children: ["1"],
        departureCity: ["Pune"],
      },
      { form: familyForm, destinations, departureCities },
    );

    expect(problems).toEqual([]);
    expect(submission?.departureCityId).toBe("pune");
    expect(submission?.fields).toEqual([
      { label: "Destination", value: "Kerala" },
      { label: "Number of adults", value: "2" },
      { label: "Number of children", value: "1" },
    ]);
    expect(submission?.message).toBe("Departure city: Pune");
  });

  it("splits the group package-or-destination select into a label and a reference", () => {
    const groupForm = form("group", [
      field("name", "Full name", "input", true),
      field("phone", "Phone"),
      field("email", "Email", "input", true),
      field("packageOrDestination", "Selected package / destination", "select", true, [
        "Dubai",
        "Kerala",
      ]),
      field("groupType", "Group type", "select", true, [
        "Friends",
        "Family",
        "Community",
        "Shared interests",
        "Other group",
      ]),
      field("travellers", "Number of travellers", "input", true),
    ]);
    const answers = {
      name: ["Meera Joshi"],
      phone: ["9833000000"],
      email: ["meera@example.com"],
      groupType: ["Friends"],
      travellers: ["6"],
    };
    const context = { form: groupForm, destinations, departureCities, packages };

    const fromPackage = buildEnquiry(
      "Group",
      { ...answers, packageOrDestination: ["package:dubai-abu-dhabi-group-tour"] },
      context,
    );
    expect(fromPackage.problems).toEqual([]);
    expect(fromPackage.submission?.packageId).toBe("dubai-abu-dhabi-group-tour");
    expect(fromPackage.submission?.fields?.[0]).toEqual({
      label: "Selected package / destination",
      value: "Dubai",
    });
    expect(fromPackage.submission?.message).toBe("Selected package: Dubai with Abu Dhabi");

    const fromDestination = buildEnquiry(
      "Group",
      { ...answers, packageOrDestination: ["destination:kerala"] },
      context,
    );
    expect(fromDestination.problems).toEqual([]);
    expect(fromDestination.submission?.destinationId).toBe("kerala");
    expect(fromDestination.submission?.fields?.[0]).toEqual({
      label: "Selected package / destination",
      value: "Kerala",
    });
    expect(fromDestination.submission?.message).toBe("Selected destination: Kerala");
  });
  it("relays the adventure interests the stored form has no question for", () => {
    const adventureForm = form("adventure", [
      field("name", "Full name", "input", true),
      field("phone", "Phone"),
      field("email", "Email", "input", true),
      field("destination", "Preferred destination", "select", true, ["Andaman"]),
      field("travellers", "Number of travellers", "input", true),
    ]);

    const { submission, problems } = buildEnquiry(
      "Adventure",
      {
        name: ["Kabir Rao"],
        phone: ["9833000000"],
        email: ["kabir@example.com"],
        destination: ["Andaman"],
        travellers: ["3"],
        activities: ["Island and water experiences", "Wildlife and nature"],
      },
      { form: adventureForm, destinations },
    );

    expect(problems).toEqual([]);
    expect(submission?.fields).toEqual([
      { label: "Preferred destination", value: "Andaman" },
      { label: "Number of travellers", value: "3" },
    ]);
    expect(submission?.message).toBe(
      "Adventure activities / interests: Island and water experiences, Wildlife and nature",
    );
  });

  it("keeps every answer in the message when the stored form is unavailable", () => {
    const { submission, problems } = buildEnquiry(
      "Custom trip",
      {
        name: ["Dev Kulkarni"],
        phone: ["9833000000"],
        email: ["dev@example.com"],
        destination: ["Bali"],
        dates: ["2027-02"],
        travellers: ["4"],
        budget: ["Flexible"],
        message: ["Houseboat stay, please."],
      },
      { form: null, destinations },
    );

    expect(problems).toEqual([]);
    expect(submission).toEqual({
      type: "Custom trip",
      name: "Dev Kulkarni",
      phone: "9833000000",
      email: "dev@example.com",
      destinationId: "bali",
      message:
        "Houseboat stay, please.\nDestination: Bali\nPreferred dates: February 2027\nTravellers: 4\nBudget per person: Flexible",
    });
  });

  it("attaches the journey an enquiry was sent from", () => {
    const { submission } = buildEnquiry(
      "Package enquiry",
      { name: ["Dev Kulkarni"], phone: ["9833000000"], travellers: ["2"] },
      { form: null, packageId: "dubai-abu-dhabi-group-tour" },
    );

    expect(submission?.packageId).toBe("dubai-abu-dhabi-group-tour");
  });

  it("sends a manually entered destination as customDestination instead of a destination slug", () => {
    const { submission, problems } = buildEnquiry(
      "Custom trip",
      {
        name: ["Dev Kulkarni"],
        phone: ["9833000000"],
        destination: [OTHER_DESTINATION_VALUE],
        customDestination: ["  Japan  "],
        travellers: ["4"],
      },
      { form: null, destinations },
    );

    expect(problems).toEqual([]);
    expect(submission).toEqual({
      type: "Custom trip",
      name: "Dev Kulkarni",
      phone: "9833000000",
      customDestination: "Japan",
      message: "Travellers: 4",
    });
    expect(submission?.destinationId).toBeUndefined();
  });

  it("keeps a custom destination out of a stored destination select's options", () => {
    const destinationForm = form("contact", [
      field("name", "Name", "input", true),
      field("phone", "Phone"),
      field("destination", "Destination", "select", true, ["Dubai"]),
    ]);

    const { submission, problems } = buildEnquiry(
      "Contact",
      {
        name: ["Ravi Patil"],
        phone: ["9833000000"],
        destination: [OTHER_DESTINATION_VALUE],
        customDestination: ["Vietnam"],
      },
      { form: destinationForm, destinations },
    );

    expect(problems).toEqual([]);
    expect(submission).toEqual({
      type: "Contact",
      name: "Ravi Patil",
      phone: "9833000000",
      customDestination: "Vietnam",
    });
  });

  it("rejects a blank or overlong manual destination", () => {
    const blank = buildEnquiry(
      "Contact",
      {
        name: ["Ravi Patil"],
        phone: ["9833000000"],
        destination: [OTHER_DESTINATION_VALUE],
        customDestination: ["   "],
      },
      { form: null, destinations },
    );
    expect(blank.submission).toBeNull();
    expect(blank.problems).toEqual(["Please enter your destination."]);

    const tooLong = buildEnquiry(
      "Contact",
      {
        name: ["Ravi Patil"],
        phone: ["9833000000"],
        destination: [OTHER_DESTINATION_VALUE],
        customDestination: ["x".repeat(121)],
      },
      { form: null, destinations },
    );
    expect(tooLong.submission).toBeNull();
    expect(tooLong.problems[0]).toContain("120 characters or fewer");
  });

  it("resolves the group form's Other destination option to a custom destination", () => {
    const groupForm = form("group", [
      field("name", "Full name", "input", true),
      field("packageOrDestination", "Selected package / destination", "select", true, []),
      field("groupType", "Group type", "select", true, ["Friends", "Family"]),
      field("travellers", "Number of travellers", "input", true),
    ]);

    const { submission, problems } = buildEnquiry(
      "Group",
      {
        name: ["Meera Joshi"],
        phone: ["9833000000"],
        packageOrDestination: [OTHER_DESTINATION_VALUE],
        customDestination: ["Bhutan"],
        groupType: ["Friends"],
        travellers: ["6"],
      },
      { form: groupForm, destinations, packages },
    );

    expect(problems).toEqual([]);
    expect(submission).toMatchObject({
      type: "Group",
      customDestination: "Bhutan",
      fields: [
        { label: "Group type", value: "Friends" },
        { label: "Number of travellers", value: "6" },
      ],
    });
    expect(submission?.destinationId).toBeUndefined();
    expect(submission?.packageId).toBeUndefined();
  });

  it("does not fall back to a page destination when a custom destination was entered", () => {
    const { submission } = buildEnquiry(
      "Contact",
      {
        name: ["Ravi Patil"],
        phone: ["9833000000"],
        destination: [OTHER_DESTINATION_VALUE],
        customDestination: ["Japan"],
      },
      { form: null, destinations, destinationId: "maldives" },
    );

    expect(submission?.customDestination).toBe("Japan");
    expect(submission?.destinationId).toBeUndefined();
  });
});

describe("customDestinationProblem", () => {
  it("returns nothing unless Other destination is selected", () => {
    expect(customDestinationProblem({ destination: ["Thailand"] })).toBe("");
    expect(
      customDestinationProblem({
        destination: [OTHER_DESTINATION_VALUE],
        customDestination: ["Japan"],
      }),
    ).toBe("");
  });

  it("requires a trimmed destination when Other destination is selected", () => {
    expect(customDestinationProblem({ destination: [OTHER_DESTINATION_VALUE] })).toBe(
      "Please enter your destination.",
    );
    expect(
      customDestinationProblem({
        destination: [OTHER_DESTINATION_VALUE],
        customDestination: ["   "],
      }),
    ).toBe("Please enter your destination.");
    expect(
      customDestinationProblem({
        packageOrDestination: [OTHER_DESTINATION_VALUE],
        customDestination: ["x".repeat(121)],
      }),
    ).toContain("120 characters or fewer");
  });
});

describe("configuredCopy", () => {
  it("uses stored wording only when it reads as live copy", () => {
    expect(configuredCopy("Send enquiry", "Fallback")).toBe("Send enquiry");
    expect(configuredCopy("", "Fallback")).toBe("Fallback");
    expect(configuredCopy(undefined, "Fallback")).toBe("Fallback");
    expect(configuredCopy("   ", "Fallback")).toBe("Fallback");
  });

  it("drops pre-launch preview wording and keeps the live sentences", () => {
    expect(configuredCopy("Preview enquiry", "Send enquiry")).toBe("Send enquiry");
    expect(configuredCopy("This is a demo form and is not sent.", "Thanks!")).toBe("Thanks!");
    expect(
      configuredCopy(
        "Thank you. Your enquiry has been noted. This is a preview enquiry.",
        "Thanks!",
      ),
    ).toBe("Thank you. Your enquiry has been noted.");
  });
});

describe("enquiryErrorMessage", () => {
  it("explains rate limits in minutes", () => {
    const error = new ApiError("Slow down", 429, "RATE_LIMITED", { retryAfterSeconds: 120 });
    expect(enquiryErrorMessage(error)).toBe(
      "You've sent us several enquiries already. Please try again in about 2 minute(s), or call or WhatsApp us.",
    );
  });

  it("reports a lost connection without losing the visitor's answers", () => {
    expect(enquiryErrorMessage(new ApiError("Offline", 0, "NETWORK_ERROR"))).toContain(
      "couldn't reach our server",
    );
  });

  it("shows the service's own validation messages", () => {
    const error = new ApiError("Validation failed", 400, "VALIDATION_ERROR", [
      { path: "fields.budget", message: "Budget range is required." },
    ]);
    expect(enquiryErrorMessage(error)).toBe("Budget range is required.");
  });

  it("asks the visitor to try later when the service is down", () => {
    expect(enquiryErrorMessage(new ApiError("Down", 503, "SERVICE_UNAVAILABLE"))).toContain(
      "briefly unavailable",
    );
    expect(enquiryErrorMessage(new Error("Unexpected"))).toContain("couldn't send your enquiry");
  });

  it("asks for sign-in again when a submission is unauthenticated", () => {
    expect(enquiryErrorMessage(new ApiError("Expired", 401, "UNAUTHENTICATED"))).toBe(
      "Please sign in to continue.",
    );
  });
});

describe("readFormValues", () => {
  it("trims every value and keeps repeated names such as the interest checkboxes", () => {
    const element = document.createElement("form");
    const add = (name: string, value: string, type = "text") => {
      const input = document.createElement("input");
      input.type = type;
      input.name = name;
      input.value = value;
      element.append(input);
      return input;
    };
    add("name", "  Asha Mhatre  ");
    add("message", "   ");
    add("activities", "Wildlife and nature", "checkbox").checked = true;
    add("activities", "Scenic walks and viewpoints", "checkbox").checked = true;
    add("activities", "Other active experiences", "checkbox");

    expect(readFormValues(element)).toEqual({
      name: ["Asha Mhatre"],
      message: [""],
      activities: ["Wildlife and nature", "Scenic walks and viewpoints"],
    });
  });
});
