import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { ImagePlus, Loader2, Star, X } from "lucide-react";
import { toast } from "sonner";
import { destinations } from "@/lib/data";
import { MAX_REVIEW_PHOTOS, compressReviewPhoto } from "@/lib/reviews";
import { saveReview } from "@/lib/store";

const inp =
  "w-full rounded-xl border border-input bg-card px-4 py-3 text-sm outline-hidden transition focus:border-primary focus:ring-2 focus:ring-primary/30";
const lbl = "mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground";

/**
 * Write-a-review form. Ratings are a keyboard-reachable radio group; photos are shrunk in
 * the browser before they are saved, because the whole review lives in localStorage until
 * the review backend exists.
 */
export function ReviewForm({
  onSaved,
  defaultDestination = "",
}: {
  onSaved: () => void;
  defaultDestination?: string;
}) {
  const [rating, setRating] = useState(5);
  const [hover, setHover] = useState(0);
  const [photos, setPhotos] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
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

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const f = new FormData(e.currentTarget);
    const name = String(f.get("name") ?? "").trim();
    const destination = String(f.get("destination") ?? "");
    const title = String(f.get("title") ?? "").trim();
    const text = String(f.get("text") ?? "").trim();
    if (!name) return setError("Please tell us your name.");
    if (!destination) return setError("Which trip are you reviewing?");
    if (text.length < 20)
      return setError("Please write a sentence or two — at least 20 characters.");
    setError("");
    try {
      saveReview({
        name,
        rating,
        title: title || "My Dream Planet trip",
        text,
        destination,
        images: photos,
      });
    } catch {
      setError(
        "This device is out of space for reviews. Remove a photo or delete an older review and try again.",
      );
      return;
    }
    toast.success("Thank you! Your story is saved on this device.");
    onSaved();
  }

  return (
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
      <label>
        <span className={lbl}>Which trip?</span>
        <select
          name="destination"
          required
          defaultValue={defaultDestination === "all" ? "" : defaultDestination}
          className={inp}
        >
          <option value="" disabled>
            Select a destination
          </option>
          {destinations.map((d) => (
            <option key={d.slug} value={d.slug}>
              {d.name}
            </option>
          ))}
        </select>
      </label>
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
        disabled={busy}
        className="rounded-full bg-primary px-6 py-3.5 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/30 transition-transform hover:-translate-y-0.5 disabled:opacity-60 sm:col-span-2"
      >
        Publish my review
      </button>
      <p className="text-xs text-muted-foreground sm:col-span-2">
        Saved on this device only — nothing is sent to our team yet, so your story is marked
        “awaiting approval”.
      </p>
    </form>
  );
}
