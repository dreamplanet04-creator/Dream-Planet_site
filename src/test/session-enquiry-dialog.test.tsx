import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSessionEnquiryDialog } from "@/hooks/useSessionEnquiryDialog";

describe("useSessionEnquiryDialog", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.sessionStorage.clear();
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

  it("cleans up the pending timer when unmounted", () => {
    const { result, unmount } = renderHook(() => useSessionEnquiryDialog("test:unmount"));

    unmount();
    act(() => {
      vi.advanceTimersByTime(3000);
    });

    expect(result.current.open).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });
});
