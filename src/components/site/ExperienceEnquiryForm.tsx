import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { CheckCircle2 } from "lucide-react";
import type { ApiEnquiryType } from "@/lib/api/content";
import { useEnquiryFormSetting } from "@/lib/api/queries";
import { ProtectedForm } from "@/components/site/ProtectedForm";
import { useEnquirySubmit } from "@/hooks/useEnquirySubmit";
import {
  configuredCopy,
  customDestinationProblem,
  readFormValues,
  type EnquiryContext,
} from "@/lib/enquiry-forms";

export const experienceFieldClass =
  "mt-1.5 w-full rounded-xl border border-input bg-card px-4 py-3 text-sm text-foreground outline-hidden transition placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/25";
export const experienceLabelClass =
  "block text-xs font-semibold uppercase tracking-wider text-muted-foreground";

const SUBMIT_FALLBACK = "Send enquiry";
const SUCCESS_FALLBACK = "Thank you! Our team will get back to you shortly.";

/**
 * Shell for the experience enquiry forms: validates the browser's own rules,
 * sends the answers to the enquiry service and shows the stored success wording.
 */
export function ExperienceEnquiryForm({
  type,
  context,
  children,
}: {
  /** Enquiry type the service receives; also selects the stored form configuration. */
  type: ApiEnquiryType;
  /** Published destinations, cities and packages the form's selects offer. */
  context: Omit<EnquiryContext, "form">;
  children: ReactNode;
}) {
  const formQuery = useEnquiryFormSetting(type);
  const form = formQuery.data ?? null;
  const { destinations, departureCities, packages, packageId, destinationId } = context;
  const enquiryContext = useMemo(
    () => ({ form, destinations, departureCities, packages, packageId, destinationId }),
    [form, destinations, departureCities, packages, packageId, destinationId],
  );
  const { submit: send, submitting, done, error } = useEnquirySubmit(type, enquiryContext);
  const [validationError, setValidationError] = useState("");
  const label = configuredCopy(form?.submitLabel, SUBMIT_FALLBACK);
  const success = configuredCopy(form?.successMessage, SUCCESS_FALLBACK);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    if (!element.reportValidity()) return;
    const values = readFormValues(element);
    // Whitespace-only manual destinations pass the browser's `required` check.
    const destinationProblem = customDestinationProblem(values);
    if (destinationProblem) {
      setValidationError(destinationProblem);
      return;
    }
    setValidationError("");
    void send(values);
  }

  if (done) {
    return (
      <div role="status" className="rounded-2xl bg-secondary p-6 text-center sm:col-span-2">
        <CheckCircle2 className="mx-auto h-10 w-10 text-primary" />
        <p className="mt-3 font-display text-2xl">Thank you!</p>
        <p className="mt-2 text-sm text-muted-foreground">{success}</p>
      </div>
    );
  }

  return (
    <ProtectedForm>
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        {children}
        {(validationError || error) && (
          <p role="alert" className="text-sm text-destructive sm:col-span-2">
            {validationError || error}
          </p>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="rounded-full bg-primary px-6 py-3.5 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition-transform hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-70 disabled:hover:translate-y-0 sm:col-span-2"
        >
          {submitting ? "Sending…" : label}
        </button>
      </form>
    </ProtectedForm>
  );
}
