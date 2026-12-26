import { Link, useNavigate } from "@tanstack/react-router";
import type { ComponentProps } from "react";
import { AUTH_REQUIRED_MESSAGE } from "@/lib/auth";
import { useAuthGate } from "@/hooks/use-auth-gate";

type PlanTripLinkProps = Omit<ComponentProps<typeof Link>, "to" | "onClick"> & {
  onClick?: () => void;
};

/**
 * Link to the `/plan` trip form. Signed-out visitors see the auth modal first;
 * after signing in the original navigation continues to the form.
 */
export function PlanTripLink({ onClick, ...props }: PlanTripLinkProps) {
  const navigate = useNavigate();
  const { requireAuth } = useAuthGate();

  return (
    <Link
      {...props}
      to="/plan"
      onClick={(event) => {
        if (
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey ||
          event.button !== 0
        ) {
          return;
        }
        event.preventDefault();
        onClick?.();
        requireAuth({
          message: AUTH_REQUIRED_MESSAGE,
          onAuthenticated: () => {
            void navigate({ to: "/plan" });
          },
        });
      }}
    />
  );
}
