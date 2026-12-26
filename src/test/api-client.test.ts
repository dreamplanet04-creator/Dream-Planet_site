import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const authMock = vi.hoisted(() => ({
  requestIdToken: vi.fn().mockResolvedValue("visitor-token"),
}));

vi.mock("@/lib/auth", () => ({
  AUTH_REQUIRED_MESSAGE: "Please sign in to continue.",
  requestIdToken: authMock.requestIdToken,
}));

import { apiGet, apiPost, apiPostAuthenticated, ApiError } from "@/lib/api/client";
import type { ApiMedia } from "@/lib/api/content";

beforeEach(() => {
  authMock.requestIdToken.mockReset();
  authMock.requestIdToken.mockResolvedValue("visitor-token");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("API client", () => {
  it("unwraps success envelopes and forwards abort signals", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ success: true, data: [{ slug: "bali" }] }), { status: 200 }),
      );
    vi.stubGlobal("fetch", fetchMock);
    const signal = new AbortController().signal;

    await expect(apiGet<{ slug: string }[]>("/destinations", signal)).resolves.toEqual([
      { slug: "bali" },
    ]);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:5000/api/destinations",
      expect.objectContaining({ signal }),
    );
  });

  it("preserves API errors and HTTP status, including rate limits", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            success: false,
            error: { code: "RATE_LIMITED", message: "Slow down", details: { retryAfter: 30 } },
          }),
          { status: 429 },
        ),
      ),
    );

    await expect(apiGet("/media")).rejects.toMatchObject({
      name: "ApiError",
      status: 429,
      code: "RATE_LIMITED",
      message: "Slow down",
      details: { retryAfter: 30 },
    });
  });

  it("reports invalid JSON and network failures as typed API errors", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("not-json", { status: 200 })));
    await expect(apiGet("/destinations")).rejects.toMatchObject({
      status: 200,
      code: "INVALID_RESPONSE",
    });

    const fetchMock = vi.fn().mockRejectedValue(new TypeError("offline"));
    vi.stubGlobal("fetch", fetchMock);
    await expect(apiGet("/destinations")).rejects.toMatchObject({
      status: 0,
      code: "NETWORK_ERROR",
    });
  });

  it("posts a JSON body once and unwraps the receipt", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ success: true, data: { id: "enq-1" } }), { status: 201 }),
      );
    vi.stubGlobal("fetch", fetchMock);

    await expect(apiPost<{ id: string }>("/enquiries", { name: "Asha" })).resolves.toEqual({
      id: "enq-1",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:5000/api/enquiries",
      expect.objectContaining({
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Asha" }),
      }),
    );
  });

  it("surfaces the service's validation details for a rejected POST", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            success: false,
            error: {
              code: "VALIDATION_ERROR",
              message: "Validation failed",
              details: [{ path: "fields.budget", message: "Budget range is required." }],
            },
          }),
          { status: 400 },
        ),
      ),
    );

    await expect(apiPost("/enquiries", {})).rejects.toMatchObject({
      status: 400,
      code: "VALIDATION_ERROR",
      details: [{ path: "fields.budget", message: "Budget range is required." }],
    });
  });

  it("sends protected writes with a fresh bearer token", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ success: true, data: { id: "enq-1" } }), { status: 201 }),
      );
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      apiPostAuthenticated<{ id: string }>("/enquiries", { name: "Asha" }),
    ).resolves.toEqual({ id: "enq-1" });
    expect(authMock.requestIdToken).toHaveBeenCalledWith(true);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:5000/api/enquiries",
      expect.objectContaining({
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: "Bearer visitor-token",
        },
      }),
    );
  });

  it("refreshes the token once when a protected write returns 401", async () => {
    authMock.requestIdToken
      .mockResolvedValueOnce("stale-token")
      .mockResolvedValueOnce("fresh-token");
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: false,
            error: { code: "UNAUTHENTICATED", message: "Authentication token has expired." },
          }),
          { status: 401 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true, data: { id: "enq-1" } }), { status: 201 }),
      );
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      apiPostAuthenticated<{ id: string }>("/enquiries", { name: "Asha" }),
    ).resolves.toEqual({ id: "enq-1" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1]?.[1]).toEqual(
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: "Bearer fresh-token" }),
      }),
    );
  });

  it("blocks a protected write when no ID token is available", async () => {
    authMock.requestIdToken.mockResolvedValue(null);
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(apiPostAuthenticated("/enquiries", { name: "Asha" })).rejects.toMatchObject({
      status: 401,
      code: "UNAUTHENTICATED",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("resolves media keys from the shared media map", async () => {
    vi.stubEnv("VITE_R2_PUBLIC_BASE_URL", "https://assets.example/");
    const { resolveMediaSource, resolveMediaUrl } = await import("@/lib/api/media-resolver");
    const media: ApiMedia = {
      key: "bali",
      objectKey: "media/site/bali/bali.jpg",
      url: "https://resolved.example/bali.jpg",
    };

    expect(
      resolveMediaSource("bali", {
        bali: { ...media, resolvedUrl: resolveMediaUrl(media) },
      }),
    ).toBe("https://resolved.example/bali.jpg");
    expect(resolveMediaUrl({ ...media, url: null })).toBe(
      "https://assets.example/media/site/bali/bali.jpg",
    );
  });
});
