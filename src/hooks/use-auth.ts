import { useSyncExternalStore } from "react";
import { getSession, subscribe } from "@/lib/auth";

/**
 * Reads the locally stored session. Returns null during SSR / first hydration so the markup
 * matches on both sides, then re-renders with the signed-in user on the client.
 */
export function useAuth() {
  const session = useSyncExternalStore(subscribe, getSession, () => null);
  return {
    session,
    user: session?.user ?? null,
    isSignedIn: session !== null,
  };
}
