import { AuthForm } from "./AuthForm";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

/**
 * The Website's existing sign-in / create-account modal, shared by the header
 * account button and the form authentication gate so there is only one modal.
 */
export function AuthDialog({
  open,
  onOpenChange,
  onSuccess,
  message,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: (() => void) | undefined;
  message?: string | undefined;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md gap-0 rounded-3xl border-border bg-card p-0 sm:rounded-3xl">
        <div className="p-6 sm:p-8">
          <DialogHeader className="mb-6 text-left">
            <DialogTitle className="font-display text-2xl font-normal">
              Your travel account
            </DialogTitle>
            <DialogDescription>
              Sign in to keep your enquiries and plans together.
            </DialogDescription>
          </DialogHeader>
          {message && (
            <p
              role="status"
              className="mb-5 rounded-xl bg-secondary px-4 py-3 text-sm font-medium text-foreground"
            >
              {message}
            </p>
          )}
          <AuthForm onSuccess={() => onSuccess?.()} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
