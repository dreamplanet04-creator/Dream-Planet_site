import { useCallback, useRef, useState } from "react";
import type { ApiEnquiryType } from "@/lib/api/content";
import { isAuthRequiredError } from "@/lib/api/client";
import { useSubmitEnquiry } from "@/lib/api/queries";
import { AUTH_REQUIRED_MESSAGE } from "@/lib/auth";
import { useAuthGate } from "@/hooks/use-auth-gate";
import {
  buildEnquiry,
  enquiryErrorMessage,
  type EnquiryContext,
  type FormValues,
} from "@/lib/enquiry-forms";
import { fireConfettiFireworks } from "@/lib/confetti";
import { trackEnquirySubmitted } from "@/lib/analytics";

export type EnquirySubmitState = {
  /** Sends the form's answers; a no-op while a send is already in flight or done. */
  submit: (values: FormValues) => Promise<void>;
  submitting: boolean;
  done: boolean;
  /** Visitor-facing reason the enquiry was not accepted; empty otherwise. */
  error: string;
};

/**
 * Shared submit path for every Website enquiry form: one press is one `POST
 * /api/enquiries`, the visitor's answers are kept when it fails, and the success
 * state only appears once the service has stored the enquiry.
 */
export function useEnquirySubmit(
  type: ApiEnquiryType,
  context: EnquiryContext,
  celebrate = false,
): EnquirySubmitState {
  const { mutateAsync } = useSubmitEnquiry();
  const { requireAuth } = useAuthGate();
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  const submitRef = useRef<(values: FormValues) => Promise<void>>(async () => {});

  const submit = useCallback(
    async (values: FormValues) => {
      if (inFlight.current || done) return;
      setError("");
      const { submission, problems } = buildEnquiry(type, values, context);
      if (!submission) {
        const reasons = problems.join(" ");
        setError(
          `${reasons} Please call or WhatsApp us and we'll take the details for you.`.trim(),
        );
        return;
      }
      inFlight.current = true;
      setSubmitting(true);
      try {
        await mutateAsync(submission);
        setDone(true);
        // Counted only once the service has stored the enquiry; never blocks the visitor.
        void trackEnquirySubmitted();
        if (celebrate) fireConfettiFireworks();
      } catch (failure) {
        if (isAuthRequiredError(failure)) {
          // Keep the answers and ask for a fresh sign-in, then continue this send.
          setError(AUTH_REQUIRED_MESSAGE);
          requireAuth({
            message: AUTH_REQUIRED_MESSAGE,
            force: true,
            onAuthenticated: () => {
              void submitRef.current(values);
            },
          });
        } else {
          setError(enquiryErrorMessage(failure));
        }
      } finally {
        inFlight.current = false;
        setSubmitting(false);
      }
    },
    [celebrate, context, done, mutateAsync, requireAuth, type],
  );
  submitRef.current = submit;

  return { submit, submitting, done, error };
}
