import { createContext, useContext } from "react";
import { getSession } from "@/lib/auth";

export type RequireAuthOptions = {
  /** Message shown in the auth modal; defaults to "Please sign in to continue." */
  message?: string | undefined;
  /** Opens the modal even when a stale session exists (e.g. a rejected token). */
  force?: boolean | undefined;
  /** Runs after a successful sign-in to continue the original action. */
  onAuthenticated?: (() => void) | undefined;
};

export type AuthGate = {
  /** Runs the action now when signed in, otherwise opens the auth modal first. */
  requireAuth: (options?: RequireAuthOptions) => void;
  /** Opens the sign-in dialog without a pending action (header account button). */
  openSignIn: () => void;
};

export const AuthGateContext = createContext<AuthGate | null>(null);

/** Fallback for standalone component tests; the app mounts `AuthGateProvider`. */
const fallbackAuthGate: AuthGate = {
  requireAuth: (options) => {
    if (getSession()) options?.onAuthenticated?.();
  },
  openSignIn: () => {},
};

export function useAuthGate(): AuthGate {
  return useContext(AuthGateContext) ?? fallbackAuthGate;
}

/** Returns `null` when no provider is mounted (used by the header's own fallback dialog). */
export function useOptionalAuthGate(): AuthGate | null {
  return useContext(AuthGateContext);
}
