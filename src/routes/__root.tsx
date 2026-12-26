import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
  useRouterState,
} from "@tanstack/react-router";
import { useEffect, useRef, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { Header } from "@/components/site/Header";
import { Footer } from "@/components/site/Footer";
import { Concierge } from "@/components/site/Concierge";
import { AuthGateProvider } from "@/components/site/AuthGateProvider";
import { Toaster } from "@/components/ui/sonner";
import { PublicSettingsStatus } from "@/components/site/PublicSettingsStatus";
import { ApiQueryProvider, useMedia, usePublicSettings } from "@/lib/api/queries";
import { resolveMediaSource } from "@/lib/api/media-resolver";
import { trackPageView, trackSignIn } from "@/lib/analytics";
import { useAuth } from "@/hooks/use-auth";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    // Keep SSR metadata generic; public settings update it client-side after hydration.
    // Each content route still provides its own metadata. Never add og:image or twitter:image
    // here, so pages without a configured preview image do not inherit one.
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Thoughtful travel planning" },
      {
        name: "description",
        content: "Discover thoughtful journeys and holiday ideas, planned around you.",
      },
      { name: "author", content: "Travel planning" },
      { property: "og:title", content: "Thoughtful travel planning" },
      {
        property: "og:description",
        content: "Thoughtful journeys, planned around you.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.png", type: "image/png" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,300..700;1,9..144,300..600&family=Manrope:wght@400;500;600;700&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  return (
    <QueryClientProvider client={queryClient}>
      <ApiQueryProvider>
        <AuthGateProvider>
          <PublicSettingsRuntime />
          <VisitorAnalyticsRuntime />
          {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
          <Header />
          <main>
            <Outlet />
          </main>
          <Footer />
          <Concierge />
          <Toaster />
        </AuthGateProvider>
      </ApiQueryProvider>
    </QueryClientProvider>
  );
}

/**
 * Feeds the website visitor analytics: one `page_view` per pathname and one `sign_in`
 * when a visitor's session appears. Sign-outs are reported from `signOut()` in
 * `@/lib/auth`, where the ID token can still be read. Renders nothing.
 */
function VisitorAnalyticsRuntime() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const { user, ready } = useAuth();
  const signedInUserId = user?.id ?? "";
  const previousUserId = useRef("");

  // Query-string changes (filters, `?focus=`) are the same page, so only the path counts.
  useEffect(() => {
    if (pathname) void trackPageView(pathname);
  }, [pathname]);

  // A session that appears is one sign-in, whether it came from a form or a restored
  // Firebase session; local password accounts have no token, so theirs is not counted.
  useEffect(() => {
    if (!ready) return;
    const previous = previousUserId.current;
    previousUserId.current = signedInUserId;
    if (signedInUserId && signedInUserId !== previous) void trackSignIn();
  }, [ready, signedInUserId]);

  return null;
}

function setMetaContent(attribute: "name" | "property", key: string, value: string) {
  let tag = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`);
  if (!tag) {
    tag = document.createElement("meta");
    tag.setAttribute(attribute, key);
    document.head.append(tag);
  }
  tag.content = value;
}

function PublicSettingsRuntime() {
  const settingsQuery = usePublicSettings();
  const mediaQuery = useMedia();
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  useEffect(() => {
    const settings = settingsQuery.data;
    if (!settings) return;

    const businessName = settings.business.name.trim();
    if (businessName) {
      setMetaContent("name", "author", businessName);
      setMetaContent("property", "og:site_name", businessName);
    }

    if (pathname === "/") {
      const { title, description } = settings.seo;
      if (title.trim()) {
        document.title = title;
        setMetaContent("property", "og:title", title);
        setMetaContent("name", "twitter:title", title);
      }
      if (description.trim()) {
        setMetaContent("name", "description", description);
        setMetaContent("property", "og:description", description);
        setMetaContent("name", "twitter:description", description);
      }
    } else if (businessName && pathname === "/about") {
      document.title = `About — ${businessName}`;
      setMetaContent("property", "og:title", document.title);
    } else if (businessName && pathname === "/contact") {
      document.title = `Contact — ${businessName}`;
      setMetaContent("property", "og:title", document.title);
    }

    const imageKey = settings.seo.image.trim();
    const image = imageKey && mediaQuery.data ? resolveMediaSource(imageKey, mediaQuery.data) : "";
    if (image && /^https?:\/\//i.test(image)) {
      setMetaContent("property", "og:image", image);
      setMetaContent("name", "twitter:image", image);
    }
  }, [mediaQuery.data, pathname, settingsQuery.data]);

  return <PublicSettingsStatus query={settingsQuery} />;
}
