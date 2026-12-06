import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthForm } from "@/components/site/AuthForm";
import { GOOGLE_DEMO_PROFILE, getSession, signOut } from "@/lib/auth";

const success = vi.fn();

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

beforeEach(() => {
  localStorage.clear();
  signOut();
  success.mockClear();
});

describe("AuthForm", () => {
  it("shows Google sign-in plus both email modes", () => {
    render(<AuthForm onSuccess={success} />);

    expect(screen.getByRole("button", { name: /continue with google/i })).toBeInTheDocument();
    expect(
      screen.getByRole("group", { name: /sign in or create an account/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /sign in to your account/i })).toBeInTheDocument();
    expect(screen.queryByLabelText("Full name")).not.toBeInTheDocument();
  });

  it("adds the name field when creating an account", () => {
    render(<AuthForm />);

    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    expect(screen.getByLabelText("Full name")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /create my account/i })).toBeInTheDocument();
  });

  it("creates an account and reports success", async () => {
    render(<AuthForm onSuccess={success} />);

    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Asha Mhatre" } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "asha@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "supersecret" },
    });
    fireEvent.click(screen.getByRole("button", { name: /create my account/i }));

    await waitFor(() => expect(success).toHaveBeenCalledTimes(1));
    expect(getSession()?.user.email).toBe("asha@example.com");
  });

  it("shows an error for an unknown email and keeps the form open", async () => {
    render(<AuthForm onSuccess={success} />);

    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "asha@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "supersecret" } });
    fireEvent.click(screen.getByRole("button", { name: /sign in to your account/i }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/couldn't find an account/i);
    expect(success).not.toHaveBeenCalled();
  });

  it("signs in with the local Google demo account", async () => {
    render(<AuthForm onSuccess={success} />);

    fireEvent.click(screen.getByRole("button", { name: /continue with google/i }));

    await waitFor(() => expect(success).toHaveBeenCalledTimes(1));
    expect(getSession()?.user.email).toBe(GOOGLE_DEMO_PROFILE.email);
    expect(getSession()?.user.provider).toBe("google");
  });
});
