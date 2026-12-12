import { useCallback, useEffect, useRef, useState } from "react";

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

export function useSessionEnquiryDialog(sessionKey: string, delayMs = 3000) {
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelTimer = useCallback(() => {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  const markSessionOpened = useCallback(() => markOpenedInSession(sessionKey), [sessionKey]);

  useEffect(() => {
    if (wasOpenedInSession(sessionKey)) return;

    timer.current = setTimeout(() => {
      timer.current = null;
      markSessionOpened();
      setOpen(true);
    }, delayMs);

    return cancelTimer;
  }, [cancelTimer, delayMs, markSessionOpened, sessionKey]);

  const openManually = useCallback(() => {
    cancelTimer();
    markSessionOpened();
    setOpen(true);
  }, [cancelTimer, markSessionOpened]);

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
