import { afterEach, describe, expect, it, vi } from "vitest";

describe("backend API base URL", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("defaults to the root backend dev API when VITE_API_BASE_URL is unset", async () => {
    vi.stubEnv("VITE_API_BASE_URL", "");
    const { API_BASE_URL, apiUrl } = await import("@/lib/api");
    expect(API_BASE_URL).toBe("http://localhost:5000/api");
    expect(apiUrl("/packages")).toBe("http://localhost:5000/api/packages");
    expect(apiUrl("destinations")).toBe("http://localhost:5000/api/destinations");
  });

  it("reads VITE_API_BASE_URL and trims trailing slashes", async () => {
    vi.stubEnv("VITE_API_BASE_URL", "https://api.dreamplanet.example/api/");
    const { API_BASE_URL, apiUrl } = await import("@/lib/api");
    expect(API_BASE_URL).toBe("https://api.dreamplanet.example/api");
    expect(apiUrl("/enquiries")).toBe("https://api.dreamplanet.example/api/enquiries");
  });
});
