import { useCallback, useEffect, useRef, useState } from "react";
import { AUTH_REQUIRED_MESSAGE } from "@/lib/auth";
import { useAuth } from "@/hooks/use-auth";
import { useAuthGate } from "@/hooks/use-auth-gate";

const openedSessions = new Set<string>();

function wasOpenedInSession(key: string) {
  if (openedSessions.has(key)) return true;
  try {
    const opened = window.sessionStorage.getItem(key) === "true";
    if (opened) openedSessions.add(key);
    return opened;
  } catch {
    return false;
  }
}

function markOpenedInSession(key: string) {
  openedSessions.add(key);
  try {
    window.sessionStorage.setItem(key, "true");
  } catch {
    // The in-memory set still prevents repeat openings while this tab remains active.
  }
}

export interface SessionEnquiryDialogOptions {
  /** How long a first-time visitor waits before the dialog opens by itself. */
  delayMs?: number;
  /** Set to false when the stored popup is switched off; manual opening still works. */
  enabled?: boolean;
}

export function useSessionEnquiryDialog(
  sessionKey: string,
  { delayMs = 3000, enabled = true }: SessionEnquiryDialogOptions = {},
) {
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { isSignedIn, ready } = useAuth();
  const { requireAuth } = useAuthGate();

  const cancelTimer = useCallback(() => {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  const markSessionOpened = useCallback(() => markOpenedInSession(sessionKey), [sessionKey]);

  useEffect(() => {
    // The popup never auto-opens for signed-out visitors; form access needs sign-in.
    if (!enabled || !ready || !isSignedIn || wasOpenedInSession(sessionKey)) return;

    timer.current = setTimeout(() => {
      timer.current = null;
      markSessionOpened();
      setOpen(true);
    }, delayMs);

    return cancelTimer;
  }, [cancelTimer, delayMs, enabled, isSignedIn, markSessionOpened, ready, sessionKey]);

  const openManually = useCallback(() => {
    cancelTimer();
    markSessionOpened();
    if (isSignedIn) {
      setOpen(true);
      return;
    }
    requireAuth({
      message: AUTH_REQUIRED_MESSAGE,
      onAuthenticated: () => setOpen(true),
    });
  }, [cancelTimer, isSignedIn, markSessionOpened, requireAuth]);

  const onOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen) cancelTimer();
      markSessionOpened();
      setOpen(nextOpen);
    },
    [cancelTimer, markSessionOpened],
  );

  return { open, openManually, onOpenChange };
}
