import { useState, type FormEvent, type ReactNode } from "react";
import { AlertCircle } from "lucide-react";

export const experienceFieldClass =
  "mt-1.5 w-full rounded-xl border border-input bg-card px-4 py-3 text-sm text-foreground outline-hidden transition placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/25";
export const experienceLabelClass =
  "block text-xs font-semibold uppercase tracking-wider text-muted-foreground";

export function DemoExperienceEnquiryForm({ children }: { children: ReactNode }) {
  const [previewSubmitted, setPreviewSubmitted] = useState(false);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!event.currentTarget.reportValidity()) return;

    setPreviewSubmitted(true);
  }

  return (
    <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
      {children}
      {previewSubmitted && (
        <p
          role="status"
          className="flex gap-2 rounded-xl bg-accent/50 p-4 text-sm text-foreground sm:col-span-2"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          Demo only: this enquiry has not been sent or saved. The enquiry service is not connected
          yet.
        </p>
      )}
      <button
        type="submit"
        className="rounded-full bg-primary px-6 py-3.5 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition-transform hover:-translate-y-0.5 sm:col-span-2"
      >
        Preview enquiry
      </button>
    </form>
  );
}
