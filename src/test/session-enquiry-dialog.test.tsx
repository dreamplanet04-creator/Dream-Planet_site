import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const authState = vi.hoisted(() => ({ isSignedIn: true, ready: true }));

vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({
    session: authState.isSignedIn ? { user: { id: "visitor-1", name: "Asha" } } : null,
    user: authState.isSignedIn ? { id: "visitor-1", name: "Asha" } : null,
    isSignedIn: authState.isSignedIn,
    ready: authState.ready,
  }),
}));

import { useSessionEnquiryDialog } from "@/hooks/useSessionEnquiryDialog";

describe("useSessionEnquiryDialog", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.sessionStorage.clear();
    authState.isSignedIn = true;
    authState.ready = true;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each(["corporate", "honeymoon"])(
    "opens the %s enquiry after exactly three seconds",
    (category) => {
      const { result } = renderHook(() => useSessionEnquiryDialog(`test:${category}`));

      act(() => {
        vi.advanceTimersByTime(2999);
      });
      expect(result.current.open).toBe(false);

      act(() => {
        vi.advanceTimersByTime(1);
      });
      expect(result.current.open).toBe(true);
    },
  );

  it("does not automatically reopen after manual open and close", () => {
    const key = "test:manual-open";
    const { result, unmount } = renderHook(() => useSessionEnquiryDialog(key));

    act(() => {
      result.current.openManually();
      result.current.onOpenChange(false);
    });
    expect(result.current.open).toBe(false);

    unmount();
    const reopened = renderHook(() => useSessionEnquiryDialog(key));
    act(() => {
      vi.advanceTimersByTime(3000);
    });

    expect(reopened.result.current.open).toBe(false);
  });

  it("does not reopen automatically after the same page key was opened this session", () => {
    const key = "test:automatic-session";
    const first = renderHook(() => useSessionEnquiryDialog(key));
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(first.result.current.open).toBe(true);
    first.unmount();

    const second = renderHook(() => useSessionEnquiryDialog(key));
    act(() => {
      vi.advanceTimersByTime(3000);
    });

    expect(second.result.current.open).toBe(false);
  });

  it("stays closed when the stored popup is switched off but still opens on request", () => {
    const { result } = renderHook(() =>
      useSessionEnquiryDialog("test:disabled", { enabled: false }),
    );

    act(() => {
      vi.advanceTimersByTime(10000);
    });
    expect(result.current.open).toBe(false);
    expect(vi.getTimerCount()).toBe(0);

    act(() => {
      result.current.openManually();
    });
    expect(result.current.open).toBe(true);
  });

  it("waits for the stored delay and starts once the stored popup is known to be on", () => {
    const key = "test:settings-arrive";
    const { result, rerender } = renderHook(
      ({ enabled }: { enabled: boolean }) =>
        useSessionEnquiryDialog(key, { delayMs: 5000, enabled }),
      { initialProps: { enabled: false } },
    );

    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(result.current.open).toBe(false);

    rerender({ enabled: true });
    act(() => {
      vi.advanceTimersByTime(4999);
    });
    expect(result.current.open).toBe(false);

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current.open).toBe(true);
  });

  it("cleans up the pending timer when unmounted", () => {
    const { result, unmount } = renderHook(() => useSessionEnquiryDialog("test:unmount"));

    unmount();
    act(() => {
      vi.advanceTimersByTime(3000);
    });

    expect(result.current.open).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("never auto-opens or opens manually for a signed-out visitor", () => {
    authState.isSignedIn = false;
    const { result } = renderHook(() => useSessionEnquiryDialog("test:signed-out"));

    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(result.current.open).toBe(false);

    act(() => {
      result.current.openManually();
    });
    // Without an AuthGateProvider there is no modal to show, but the form stays closed.
    expect(result.current.open).toBe(false);
  });
});
