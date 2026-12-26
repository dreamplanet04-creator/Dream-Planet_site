import { useId, useState, type FormEvent } from "react";
import { Eye, EyeOff, Loader2, LogIn, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { isGoogleConfigured, signIn, signInWithGoogle, signUp } from "@/lib/auth";

export type AuthMode = "signin" | "signup";

const inp =
  "w-full rounded-xl border border-input bg-card px-4 py-3 text-sm outline-hidden transition focus:border-primary focus:ring-2 focus:ring-primary/30";
const lbl = "mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground";

const MODES: ReadonlyArray<readonly [AuthMode, string]> = [
  ["signin", "Sign in"],
  ["signup", "Create account"],
];

function GoogleGlyph({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className={className}>
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

/**
 * Sign in / create account form. Google sign-in runs through Firebase Auth; email
 * and password registration/sign-in use the local account store in `@/lib/auth`
 * until a Website accounts API exists.
 */
export function AuthForm({
  onSuccess,
  defaultMode = "signin",
}: {
  onSuccess?: () => void;
  defaultMode?: AuthMode;
}) {
  const [mode, setMode] = useState<AuthMode>(defaultMode);
  const [busy, setBusy] = useState<null | "password" | "google">(null);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const ids = { name: useId(), email: useId(), password: useId() };

  function switchMode(next: AuthMode) {
    setMode(next);
    setError("");
    setShowPassword(false);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") ?? "");
    const email = String(data.get("email") ?? "");
    const password = String(data.get("password") ?? "");

    setBusy("password");
    setError("");
    try {
      if (mode === "signup") {
        await signUp({ name, email, password });
        toast.success("Account created — welcome aboard!");
      } else {
        const user = await signIn({ email, password });
        toast.success(`Welcome back, ${user.name.split(" ")[0] ?? "traveller"}!`);
      }
      onSuccess?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  async function handleGoogle() {
    if (busy) return;
    setBusy("google");
    setError("");
    try {
      const user = await signInWithGoogle();
      toast.success(`Signed in as ${user.email}`);
      onSuccess?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Google sign-in didn't complete.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={handleGoogle}
        disabled={busy !== null}
        className="flex w-full items-center justify-center gap-3 rounded-xl border border-input bg-card px-4 py-3 text-sm font-semibold text-foreground shadow-sm transition hover:bg-secondary disabled:opacity-60"
      >
        {busy === "google" ? <Loader2 className="h-4 w-4 animate-spin" /> : <GoogleGlyph />}
        Continue with Google
      </button>
      {!isGoogleConfigured && (
        <p className="mt-2 text-center text-[11px] text-muted-foreground">
          Google sign-in needs the Firebase web settings (
          <code className="font-mono">VITE_FIREBASE_*</code>).
        </p>
      )}

      <div className="my-5 flex items-center gap-3 text-[11px] uppercase tracking-[0.25em] text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        or use email
        <span className="h-px flex-1 bg-border" />
      </div>

      <div
        role="group"
        aria-label="Sign in or create an account"
        className="mb-5 grid grid-cols-2 gap-1 rounded-full bg-secondary p-1"
      >
        {MODES.map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={mode === value}
            onClick={() => switchMode(value)}
            className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
              mode === value
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <form onSubmit={submit} className="space-y-4" noValidate>
        {mode === "signup" && (
          <div>
            <label htmlFor={ids.name} className={lbl}>
              Full name
            </label>
            <input
              id={ids.name}
              name="name"
              autoComplete="name"
              placeholder="Your full name"
              className={inp}
            />
          </div>
        )}

        <div>
          <label htmlFor={ids.email} className={lbl}>
            Email
          </label>
          <input
            id={ids.email}
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="you@email.com"
            className={inp}
          />
        </div>

        <div>
          <label htmlFor={ids.password} className={lbl}>
            Password
          </label>
          <div className="relative">
            <input
              id={ids.password}
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              placeholder={mode === "signup" ? "At least 8 characters" : "Your password"}
              className={`${inp} pr-12`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute inset-y-0 right-3 flex items-center text-muted-foreground transition hover:text-foreground"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={busy !== null}
          className="flex w-full items-center justify-center gap-2 rounded-full bg-primary px-6 py-3.5 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/30 transition-transform hover:-translate-y-0.5 disabled:translate-y-0 disabled:opacity-60"
        >
          {busy === "password" ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : mode === "signup" ? (
            <UserPlus className="h-4 w-4" />
          ) : (
            <LogIn className="h-4 w-4" />
          )}
          {mode === "signup" ? "Create my account" : "Sign in to your account"}
        </button>
      </form>

      <p className="mt-4 text-center text-xs text-muted-foreground">
        {isGoogleConfigured
          ? "Google and email accounts are secured by Firebase Authentication."
          : "Email accounts are saved in this browser only until Firebase is configured."}
      </p>
    </div>
  );
}
