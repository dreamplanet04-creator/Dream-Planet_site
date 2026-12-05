import "@testing-library/jest-dom/vitest";

// jsdom in this setup exposes no Storage implementation, so give localStorage a Map-backed
// shim before any test touches it (@/lib/store reads and writes it directly).
if (typeof globalThis.localStorage === "undefined") {
  const data = new Map<string, string>();
  const storage = {
    get length() {
      return data.size;
    },
    key: (index: number) => Array.from(data.keys())[index] ?? null,
    getItem: (key: string) => (data.has(key) ? data.get(key)! : null),
    setItem: (key: string, value: string) => {
      data.set(key, String(value));
    },
    removeItem: (key: string) => {
      data.delete(key);
    },
    clear: () => {
      data.clear();
    },
  } as unknown as Storage;
  Object.defineProperty(globalThis, "localStorage", {
    writable: true,
    configurable: true,
    value: storage,
  });
  Object.defineProperty(window, "localStorage", {
    writable: true,
    configurable: true,
    value: storage,
  });
}

Object.defineProperty(window, "scrollTo", {
  writable: true,
  value: () => {},
});

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => {},
  }),
});
