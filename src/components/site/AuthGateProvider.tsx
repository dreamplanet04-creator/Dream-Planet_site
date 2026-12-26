import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AUTH_REQUIRED_MESSAGE, signOut } from "@/lib/auth";
import { useAuth } from "@/hooks/use-auth";
import { AuthGateContext, type RequireAuthOptions } from "@/hooks/use-auth-gate";
import { AuthDialog } from "./AuthDialog";

type PendingAction = { message?: string | undefined; action?: (() => void) | undefined };

/**
 * Hosts the single shared sign-in modal and the `requireAuth` gate. An
 * unauthenticated action is held until the visitor signs in, then continued;
 * closing the modal drops it so no protected form opens.
 */
export function AuthGateProvider({ children }: { children: ReactNode }) {
  const { isSignedIn, ready } = useAuth();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState<string | undefined>(undefined);
  const pendingRef = useRef<PendingAction | null>(null);
  const waitingRef = useRef<PendingAction | null>(null);

  const showDialog = useCallback((pending: PendingAction) => {
    pendingRef.current = pending;
    setMessage(pending.message ?? AUTH_REQUIRED_MESSAGE);
    setOpen(true);
  }, []);

  const requireAuth = useCallback(
    (options: RequireAuthOptions = {}) => {
      const pending: PendingAction = {
        message: options.message ?? AUTH_REQUIRED_MESSAGE,
        action: options.onAuthenticated,
      };
      if (!ready) {
        waitingRef.current = pending;
        return;
      }
      if (isSignedIn && !options.force) {
        options.onAuthenticated?.();
        return;
      }
      if (isSignedIn && options.force) {
        // The stored Firebase token was rejected; drop the stale session before
        // asking the visitor to sign in again.
        void signOut().catch(() => undefined);
      }
      showDialog(pending);
    },
    [isSignedIn, ready, showDialog],
  );

  // Resolve an action requested before Firebase finished restoring the session.
  useEffect(() => {
    if (!ready) return;
    const waiting = waitingRef.current;
    if (!waiting) return;
    waitingRef.current = null;
    if (isSignedIn) {
      waiting.action?.();
      return;
    }
    showDialog(waiting);
  }, [isSignedIn, ready, showDialog]);

  const openSignIn = useCallback(() => {
    pendingRef.current = null;
    setMessage(undefined);
    setOpen(true);
  }, []);

  const handleOpenChange = useCallback((nextOpen: boolean) => {
    if (!nextOpen) {
      pendingRef.current = null;
      setMessage(undefined);
    }
    setOpen(nextOpen);
  }, []);

  const handleSuccess = useCallback(() => {
    const pending = pendingRef.current;
    pendingRef.current = null;
    setOpen(false);
    setMessage(undefined);
    if (pending?.action) {
      const action = pending.action;
      // Let the auth state update render before continuing the original action.
      setTimeout(action, 0);
    }
  }, []);

  const gate = useMemo(() => ({ requireAuth, openSignIn }), [openSignIn, requireAuth]);

  return (
    <AuthGateContext.Provider value={gate}>
      {children}
      <AuthDialog
        open={open}
        onOpenChange={handleOpenChange}
        onSuccess={handleSuccess}
        message={message}
      />
    </AuthGateContext.Provider>
  );
}
