import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const backendRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

/**
 * Absolute path to the Website project, a sibling of the backend folder. The
 * migration and media scripts read the catalog and image sources from there;
 * `FRONTEND_SOURCE_ROOT` overrides it when the projects live elsewhere.
 */
export const websiteRoot =
  process.env.FRONTEND_SOURCE_ROOT?.trim() || resolve(backendRoot, "../Website");