import type { Pkg } from "./data";

export type PkgFilter = { q?: string; budget?: string; duration?: string; category?: string; sort?: string; city?: string };

export function filterPackages(list: Pkg[], f: PkgFilter): Pkg[] {
  const q = (f.q ?? "").trim().toLowerCase();
  let out = list.filter((p) => {
    if (q && !`${p.title} ${p.destination}`.toLowerCase().includes(q)) return false;
    if (f.city && f.city !== "all" && !(p.departures ?? []).includes(f.city)) return false;
    if (f.budget === "under-40k" && p.price >= 40000) return false;
    if (f.budget === "40k-1l" && (p.price < 40000 || p.price > 100000)) return false;
    if (f.budget === "above-1l" && p.price <= 100000) return false;
    if (f.duration === "short" && p.nights > 4) return false;
    if (f.duration === "long" && p.nights <= 4) return false;
    if (f.category && f.category !== "all" && p.category !== f.category) return false;
    return true;
  });
  if (f.sort === "price-asc") out = [...out].sort((a, b) => a.price - b.price);
  else if (f.sort === "price-desc") out = [...out].sort((a, b) => b.price - a.price);
  else out = [...out].sort((a, b) => b.popularity - a.popularity);
  return out;
}
