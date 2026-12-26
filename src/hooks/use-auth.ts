import { useSyncExternalStore } from "react";
import { getAuthReady, getSession, subscribe } from "@/lib/auth";

/**
 * Reads the live authentication session. Returns null during SSR / first hydration so the
 * markup matches on both sides, then re-renders with the signed-in user on the client.
 * `ready` turns true once Firebase has reported its initial auth state (or no session exists).
 */
export function useAuth() {
  const session = useSyncExternalStore(subscribe, getSession, () => null);
  const ready = useSyncExternalStore(subscribe, getAuthReady, () => false);
  return {
    session,
    user: session?.user ?? null,
    isSignedIn: session !== null,
    ready,
  };
}
