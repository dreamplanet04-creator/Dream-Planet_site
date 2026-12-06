import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronDown, LogIn, LogOut } from "lucide-react";
import { toast } from "sonner";
import { getInitials, signOut } from "@/lib/auth";
import { useAuth } from "@/hooks/use-auth";
import { AuthForm } from "./AuthForm";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/**
 * Header account control: a "Sign in" button that opens the auth dialog, or — once the
 * visitor is signed in — an avatar menu with their details and a sign-out action.
 * `light` matches the transparent header that sits over the dark page hero.
 */
export function AuthButton({ light = false }: { light?: boolean }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const borderCls = light
    ? "border-ink-foreground/45 bg-ink/10 text-ink-foreground backdrop-blur-sm"
    : "border-border text-foreground";
  const hoverCls = light ? "hover:bg-ink/25" : "hover:bg-secondary";

  if (user) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={`Account menu for ${user.name}`}
            className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border p-1 pr-2.5 transition-colors ${borderCls} ${hoverCls}`}
          >
            {user.avatarUrl ? (
              <img src={user.avatarUrl} alt="" className="h-8 w-8 rounded-full object-cover" />
            ) : (
              <span className="grid h-8 w-8 place-items-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground">
                {getInitials(user.name)}
              </span>
            )}
            <span className="hidden max-w-28 truncate text-sm font-medium sm:inline">
              {user.name}
            </span>
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel className="font-normal">
            <span className="block truncate text-sm font-semibold">{user.name}</span>
            <span className="block truncate text-xs font-normal text-muted-foreground">
              {user.email}
            </span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link to="/login">My account</Link>
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => {
              signOut();
              toast.success("Signed out.");
            }}
          >
            <LogOut className="mr-2 h-4 w-4" /> Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Sign in"
        className={`inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-3 py-2 text-sm font-medium transition-colors sm:px-4 ${borderCls} ${hoverCls}`}
      >
        <LogIn className="h-4 w-4 shrink-0" />
        <span className="hidden sm:inline">Sign in</span>
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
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
            <AuthForm onSuccess={() => setOpen(false)} />
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
