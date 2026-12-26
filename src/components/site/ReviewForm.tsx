import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { CheckCircle2, ImagePlus, Loader2, Star, X } from "lucide-react";
import { toast } from "sonner";
import { isAuthRequiredError } from "@/lib/api/client";
import { useDestinations, useSubmitReview, useUploadReviewImage } from "@/lib/api/queries";
import { AUTH_REQUIRED_MESSAGE } from "@/lib/auth";
import { trackReviewSubmitted } from "@/lib/analytics";
import { useAuthGate } from "@/hooks/use-auth-gate";
import { DestinationSelect } from "@/components/site/DestinationSelect";
import { ProtectedForm } from "@/components/site/ProtectedForm";
import {
  MAX_REVIEW_PHOTOS,
  compressReviewPhoto,
  dataUrlToBlob,
  reviewErrorMessage,
  reviewPhotoFilename,
} from "@/lib/reviews";
import { CUSTOM_DESTINATION_MAX_LENGTH, OTHER_DESTINATION_VALUE } from "@/lib/enquiry-forms";

const inp =
  "w-full rounded-xl border border-input bg-card px-4 py-3 text-sm outline-hidden transition focus:border-primary focus:ring-2 focus:ring-primary/30";
const lbl = "mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground";

type ReviewDraft = {
  name: string;
  rating: number;
  title: string;
  text: string;
  destination: string;
  otherSelected: boolean;
  customDestination: string;
};

/**
 * Review submission form. One press is one `POST /api/reviews`, with any photos
 * uploaded to Cloudflare R2 (`POST /api/reviews/images`) first. The visitor's
 * answers stay on screen when a submission fails, and the confirmation only
 * appears once the service has stored the review for moderation.
 */
export function ReviewForm({
  onSaved,
  defaultDestination = "",
}: {
  onSaved: () => void;
  defaultDestination?: string;
}) {
  const destinationsQuery = useDestinations();
  const destinations = destinationsQuery.data ?? [];
  // Only preselect a listed destination; custom-pill search keys ("custom:…") or
  // "all" leave the select empty so the visitor picks or enters a trip.
  const initialDestination =
    defaultDestination &&
    destinations.some((destination) => destination.slug === defaultDestination)
      ? defaultDestination
      : "";
  const uploadImage = useUploadReviewImage();
  const sendReview = useSubmitReview();
  const { requireAuth } = useAuthGate();
  const [rating, setRating] = useState(5);
  const [hover, setHover] = useState(0);
  const [photos, setPhotos] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const inFlight = useRef(false);
  // Media keys of photos already uploaded, so a retry never uploads the same photo twice.
  const uploaded = useRef(new Map<string, string>());
  const retryRef = useRef<((draft: ReviewDraft, form: HTMLFormElement) => Promise<void>) | null>(
    null,
  );
  const shown = hover || rating;

  async function pickPhotos(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    // Reset so choosing the same file twice still fires onChange.
    e.target.value = "";
    if (!files.length) return;
    const room = MAX_REVIEW_PHOTOS - photos.length;
    if (room <= 0) return setError(`You can add up to ${MAX_REVIEW_PHOTOS} photos.`);
    if (files.length > room)
      setError(
        `Only the first ${room} photo${room === 1 ? "" : "s"} were added — ${MAX_REVIEW_PHOTOS} is the limit.`,
      );
    else setError("");

    setBusy(true);
    const next: string[] = [];
    for (const file of files.slice(0, room)) {
      if (file.size > 12 * 1024 * 1024) {
        toast.error(`${file.name} is over 12 MB — please pick a smaller photo.`);
        continue;
      }
      try {
        next.push(await compressReviewPhoto(file));
      } catch {
        toast.error(`Couldn't read ${file.name}.`);
      }
    }
    setPhotos((current) => [...current, ...next].slice(0, MAX_REVIEW_PHOTOS));
    setBusy(false);
  }

  async function submitDraft(draft: ReviewDraft, form: HTMLFormElement) {
    if (inFlight.current || done) return;
    setError("");
    inFlight.current = true;
    setSubmitting(true);
    try {
      const images: string[] = [];
      for (const [index, photo] of photos.entries()) {
        const storedKey = uploaded.current.get(photo);
        if (storedKey) {
          images.push(storedKey);
          continue;
        }
        const blob = dataUrlToBlob(photo);
        const stored = await uploadImage.mutateAsync({
          photo: blob,
          filename: reviewPhotoFilename(blob, index),
        });
        uploaded.current.set(photo, stored.key);
        images.push(stored.key);
      }
      await sendReview.mutateAsync({
        name: draft.name,
        rating: draft.rating,
        title: draft.title,
        text: draft.text,
        ...(draft.otherSelected
          ? { customDestination: draft.customDestination }
          : { destinationId: draft.destination }),
        ...(images.length > 0 ? { images } : {}),
      });
      // Only the service's confirmation clears the form.
      form.reset();
      uploaded.current.clear();
      setPhotos([]);
      setRating(5);
      setHover(0);
      setDone(true);
      // Counted only once the service has stored the review; never blocks the visitor.
      void trackReviewSubmitted();
      toast.success("Thanks! Your review is waiting for approval.");
    } catch (failure) {
      if (isAuthRequiredError(failure)) {
        // Keep every answer and photo; continue the same review after signing in.
        setError(AUTH_REQUIRED_MESSAGE);
        requireAuth({
          message: AUTH_REQUIRED_MESSAGE,
          force: true,
          onAuthenticated: () => {
            void retryRef.current?.(draft, form);
          },
        });
      } else {
        setError(reviewErrorMessage(failure));
      }
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  }
  retryRef.current = submitDraft;

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (inFlight.current || done || busy) return;
    const form = e.currentTarget;
    const f = new FormData(form);
    const name = String(f.get("name") ?? "").trim();
    const destination = String(f.get("destination") ?? "");
    const customDestination = String(f.get("customDestination") ?? "").trim();
    const otherSelected = destination === OTHER_DESTINATION_VALUE;
    const title = String(f.get("title") ?? "").trim();
    const text = String(f.get("text") ?? "").trim();
    if (!name) return setError("Please tell us your name.");
    if (otherSelected) {
      // The visitor picked "Other destination": the manual input is required.
      if (!customDestination) return setError("Please enter your destination.");
      if (customDestination.length > CUSTOM_DESTINATION_MAX_LENGTH) {
        return setError(
          `Destination must be ${CUSTOM_DESTINATION_MAX_LENGTH} characters or fewer.`,
        );
      }
    } else if (!destination) {
      return setError("Which trip are you reviewing?");
    }
    if (text.length < 20)
      return setError("Please write a sentence or two — at least 20 characters.");
    void submitDraft(
      {
        name,
        rating,
        title: title || "My Dream Planet trip",
        text,
        destination,
        otherSelected,
        customDestination,
      },
      form,
    );
  }

  if (done) {
    return (
      <div className="rounded-2xl bg-secondary p-6 text-center" role="status">
        <CheckCircle2 className="mx-auto h-10 w-10 text-primary" />
        <p className="mt-3 font-display text-2xl">Thank you!</p>
        <p className="mt-2 text-sm text-muted-foreground">
          Your review is awaiting admin approval. Our team checks every story before it appears, so
          it will show on the website once a moderator publishes it.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => setDone(false)}
            className="rounded-full border border-input px-5 py-2.5 text-sm font-semibold"
          >
            Write another review
          </button>
          <button
            type="button"
            onClick={onSaved}
            className="rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground"
          >
            Done
          </button>
        </div>
      </div>
    );
  }

  return (
    <ProtectedForm>
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2" noValidate>
        <div className="sm:col-span-2">
          <span className={lbl}>Your rating</span>
          <div
            className="flex items-center gap-1"
            role="radiogroup"
            aria-label="Your rating"
            onMouseLeave={() => setHover(0)}
          >
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={rating === n}
                aria-label={`${n} star${n === 1 ? "" : "s"}`}
                onMouseEnter={() => setHover(n)}
                onFocus={() => setHover(n)}
                onBlur={() => setHover(0)}
                onClick={() => setRating(n)}
                className="rounded-md p-0.5"
              >
                <Star
                  className={`h-8 w-8 transition ${n <= shown ? "fill-gold text-gold" : "fill-transparent text-border"}`}
                />
              </button>
            ))}
            <span className="ml-2 text-sm font-semibold text-muted-foreground">
              {shown.toFixed(1)}
            </span>
          </div>
        </div>

        <label>
          <span className={lbl}>Your name</span>
          <input name="name" required placeholder="Full name" className={inp} />
        </label>
        <DestinationSelect
          query={destinationsQuery}
          label="Which trip?"
          labelTextClassName={lbl}
          selectClassName={inp}
          noticeClassName="mt-2"
          placeholderOption={{ label: "Select a destination", disabled: true }}
          defaultValue={initialDestination}
          valueMode="slug"
          required
        />
        <label className="sm:col-span-2">
          <span className={lbl}>Headline</span>
          <input name="title" placeholder="e.g. Excellent hotels, delicious food" className={inp} />
        </label>
        <label className="sm:col-span-2">
          <span className={lbl}>Your story</span>
          <textarea
            name="text"
            rows={4}
            required
            placeholder="What did you enjoy? Who travelled with you? Anything we should know?"
            className={inp}
          />
        </label>

        <div className="sm:col-span-2">
          <span className={lbl}>
            Photos{" "}
            <span className="font-normal normal-case tracking-normal">
              (optional, up to {MAX_REVIEW_PHOTOS})
            </span>
          </span>
          <div className="flex flex-wrap gap-2">
            {photos.map((p, i) => (
              <div
                key={i}
                className="relative h-20 w-24 overflow-hidden rounded-lg border border-border"
              >
                <img src={p} alt={`Your photo ${i + 1}`} className="h-full w-full object-cover" />
                <button
                  type="button"
                  onClick={() => setPhotos((list) => list.filter((_, idx) => idx !== i))}
                  aria-label={`Remove photo ${i + 1}`}
                  className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-ink/80 text-ink-foreground hover:bg-destructive"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            {photos.length < MAX_REVIEW_PHOTOS && (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={busy}
                className="flex h-20 w-24 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-input text-xs text-muted-foreground transition hover:border-primary hover:text-primary disabled:opacity-60"
              >
                {busy ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <ImagePlus className="h-5 w-5" />
                )}
                {busy ? "Adding…" : "Add photo"}
              </button>
            )}
          </div>
          <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={pickPhotos} />
        </div>

        {error && (
          <p className="text-sm text-destructive sm:col-span-2" role="alert">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={busy || submitting}
          className="inline-flex items-center justify-center gap-2 rounded-full bg-primary px-6 py-3.5 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/30 transition-transform hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0 sm:col-span-2"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          {submitting ? "Sending…" : "Submit review"}
        </button>
        <p className="text-xs text-muted-foreground sm:col-span-2">
          Your review is sent to our team for approval. It will appear on the website once a
          moderator publishes it, and your photos are uploaded to our media library.
        </p>
      </form>
    </ProtectedForm>
  );
}
