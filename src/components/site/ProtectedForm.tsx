import { useEffect, useState, type ReactNode } from "react";
import { LogIn } from "lucide-react";
import { AUTH_REQUIRED_MESSAGE } from "@/lib/auth";
import { useAuth } from "@/hooks/use-auth";
import { useAuthGate } from "@/hooks/use-auth-gate";

function GateCard({ dark, onSignIn }: { dark: boolean; onSignIn: () => void }) {
  return (
    <div
      role="group"
      aria-label="Sign in required"
      className={
        dark
          ? "rounded-2xl border border-ink-foreground/20 bg-ink-foreground/5 p-6 text-center text-ink-foreground"
          : "rounded-2xl border border-dashed border-border bg-secondary/60 p-6 text-center"
      }
    >
      <p className="font-display text-2xl">Sign in to continue</p>
      <p className={`mt-2 text-sm ${dark ? "text-ink-foreground/70" : "text-muted-foreground"}`}>
        {AUTH_REQUIRED_MESSAGE} Create an account or sign in with Google or email to open this form.
      </p>
      <button
        type="button"
        onClick={onSignIn}
        className="mt-4 inline-flex items-center justify-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/30 transition-transform hover:-translate-y-0.5"
      >
        <LogIn className="h-4 w-4" /> Sign in to continue
      </button>
    </div>
  );
}

/**
 * Blocks access to a Website form until the visitor is signed in. If the
 * session ends while the form is open, the gate returns but the form stays
 * mounted (hidden) so every entered value survives the next sign-in.
 */
export function ProtectedForm({
  children,
  tone = "light",
  className = "",
  contentClassName = "",
}: {
  children: ReactNode;
  tone?: "light" | "dark";
  className?: string;
  contentClassName?: string;
}) {
  const { isSignedIn, ready } = useAuth();
  const { requireAuth } = useAuthGate();
  const [everUnlocked, setEverUnlocked] = useState(isSignedIn);
  const dark = tone === "dark";

  useEffect(() => {
    if (isSignedIn) setEverUnlocked(true);
  }, [isSignedIn]);

  const openAuth = () => requireAuth({ message: AUTH_REQUIRED_MESSAGE });

  if (!ready && !everUnlocked) {
    return (
      <div
        role="status"
        className={`rounded-2xl p-6 text-center text-sm ${
          dark ? "bg-ink-foreground/5 text-ink-foreground/70" : "bg-secondary text-muted-foreground"
        }`}
      >
        Checking sign-in…
      </div>
    );
  }

  if (!isSignedIn && !everUnlocked) {
    return <GateCard dark={dark} onSignIn={openAuth} />;
  }

  return (
    <div className={className}>
      {!isSignedIn && <GateCard dark={dark} onSignIn={openAuth} />}
      <div hidden={!isSignedIn} aria-hidden={!isSignedIn} className={contentClassName}>
        {children}
      </div>
    </div>
  );
}
