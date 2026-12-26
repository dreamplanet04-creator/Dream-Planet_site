import { createFileRoute, Link } from "@tanstack/react-router";
import { CheckCircle2, Compass, LogOut, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { img } from "@/lib/images";
import { R2Image } from "@/components/site/R2Image";
import { getInitials, signOut, type AuthUser } from "@/lib/auth";
import { useAuth } from "@/hooks/use-auth";
import { AuthForm } from "@/components/site/AuthForm";
import { PlanTripLink } from "@/components/site/PlanTripLink";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "Sign in — Dream Planet" },
      {
        name: "description",
        content:
          "Sign in or create your Dream Planet account to keep enquiries, wishlists and holiday plans together.",
      },
      { property: "og:title", content: "Sign in — Dream Planet" },
      {
        property: "og:description",
        content: "Your journeys, remembered — sign in to Dream Planet.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: LoginPage,
});

function AccountPanel({ user }: { user: AuthUser }) {
  const memberSince = new Date(user.createdAt).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });

  return (
    <div>
      <div className="flex items-center gap-4">
        {user.avatarUrl ? (
          <img src={user.avatarUrl} alt="" className="h-14 w-14 rounded-full object-cover" />
        ) : (
          <span className="grid h-14 w-14 place-items-center rounded-full bg-primary font-display text-xl font-semibold text-primary-foreground">
            {getInitials(user.name)}
          </span>
        )}
        <div className="min-w-0">
          <p className="truncate font-display text-2xl">{user.name}</p>
          <p className="truncate text-sm text-muted-foreground">{user.email}</p>
        </div>
      </div>

      <p className="mt-4 inline-flex rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-muted-foreground">
        {user.provider === "google" ? "Signed in with Google" : "Signed in with email"}
      </p>

      <div className="mt-6 space-y-2 text-sm text-muted-foreground">
        <p className="flex gap-2">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          Your enquiries and reviews stay linked to your signed-in account.
        </p>
        <p className="flex gap-2">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          Google and email/password sign-in are powered by Firebase Authentication.
        </p>
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        <PlanTripLink className="rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/30 transition-transform hover:-translate-y-0.5">
          Plan a trip
        </PlanTripLink>
        <Link
          to="/packages"
          className="rounded-full border border-border px-5 py-2.5 text-sm font-medium transition-colors hover:bg-secondary"
        >
          Browse packages
        </Link>
      </div>

      <button
        type="button"
        onClick={() => {
          void signOut()
            .then(() => toast.success("Signed out."))
            .catch((error) => {
              toast.error(error instanceof Error ? error.message : "Couldn't sign out.");
            });
        }}
        className="mt-5 inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-destructive"
      >
        <LogOut className="h-4 w-4" /> Sign out
      </button>

      <p className="mt-6 border-t border-border pt-4 text-xs text-muted-foreground">
        Member since {memberSince}
      </p>
    </div>
  );
}

function LoginPage() {
  const { user } = useAuth();

  return (
    <section className="relative overflow-hidden bg-ink pb-24 pt-32 text-ink-foreground lg:pt-36">
      <R2Image
        src={img.honeymoon}
        alt=""
        className="absolute inset-0 h-full w-full object-cover opacity-25"
        fetchPriority="high"
      />
      <div className="absolute inset-0 bg-linear-to-b from-ink/70 via-ink/85 to-ink" />

      <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-5 lg:grid-cols-[1.05fr_0.95fr] lg:px-8">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.32em] text-gold">
            Traveller account
          </p>
          <h1 className="mt-5 text-5xl font-light leading-[1.02] md:text-6xl">
            Your journeys, remembered.
          </h1>
          <p className="mt-5 max-w-xl text-lg text-ink-foreground/75">
            Sign in to keep every enquiry, wishlist and itinerary in one place. Continue with Google
            or use your email and password — both are secured by Firebase Authentication.
          </p>
          <ul className="mt-8 space-y-4 text-sm text-ink-foreground/80">
            <li className="flex gap-3">
              <Compass className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
              Pick up planning exactly where you left off.
            </li>
            <li className="flex gap-3">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
              Keep enquiries and traveller stories together.
            </li>
            <li className="flex gap-3">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
              One-tap Google sign-in, or email and password — your choice.
            </li>
          </ul>
        </div>

        <div className="rounded-[2rem] bg-card p-6 text-foreground shadow-(--shadow-float) ring-1 ring-border/60 sm:p-8">
          <div className="mb-6">
            <h2 className="font-display text-3xl">
              {user ? "Welcome back" : "Sign in to Dream Planet"}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {user
                ? user.provider === "google"
                  ? "Signed in with your Google account."
                  : "Your account, saved on this device."
                : "Save your enquiries and pick up your plans where you left off."}
            </p>
          </div>
          {user ? <AccountPanel user={user} /> : <AuthForm />}
        </div>
      </div>
    </section>
  );
}
