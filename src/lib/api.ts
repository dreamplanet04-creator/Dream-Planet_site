/**
 * Base URL for the Dream-Planet backend API.
 *
 * - The only backend lives at the repository root (`Dream-Planet/backend`); the
 *   Website never bundles or runs a server of its own.
 * - The URL is configured with `VITE_API_BASE_URL` (see `.env.example`). Vite only
 *   exposes `VITE_*` variables to browser code — never put secrets here.
 * - Falls back to the local root backend dev server when the variable is unset.
 */

const env = import.meta.env as Record<string, string | undefined>;

const configuredBaseUrl = (env["VITE_API_BASE_URL"] ?? "").trim();

export const API_BASE_URL = (configuredBaseUrl || "http://localhost:5000/api").replace(/\/+$/, "");

/** Builds an absolute URL for a backend path, e.g. `apiUrl("/packages")`. */
export function apiUrl(path: string): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${API_BASE_URL}${normalized}`;
}
