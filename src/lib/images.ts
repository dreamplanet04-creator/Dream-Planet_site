import hero from "@/assets/img/hero.jpg";
import kashmir from "@/assets/img/kashmir.jpg";
import maldives from "@/assets/img/maldives.jpg";
import bali from "@/assets/img/bali.jpg";
import switzerland from "@/assets/img/switzerland.jpg";
import dubai from "@/assets/img/dubai.jpg";
import thailand from "@/assets/img/thailand.jpg";
import andaman from "@/assets/img/andaman.jpg";
import rajasthan from "@/assets/img/rajasthan.jpg";
import kerala from "@/assets/img/kerala.jpg";
import honeymoon from "@/assets/img/honeymoon.jpg";
import adventure from "@/assets/img/adventure.jpg";
import group from "@/assets/img/group.jpg";
import logo from "@/assets/img/dream-planet-logo.webp";

// Departure-city artworks for the "Start your journey closer to home" section.
// Pastel landmark illustrations, 200×150 (4:3) — one per city in `departureCities`.
import ahmedabad from "@/assets/img/ahmedabad.webp";
import bengaluru from "@/assets/img/banglore_1788156842754.webp";
import chennai from "@/assets/img/chennai.webp";
import delhi from "@/assets/img/delhi.webp";
import guwahati from "@/assets/img/guwahati.webp";
import hyderabad from "@/assets/img/hyderabad.webp";
import jaipur from "@/assets/img/jaipur.webp";
import kochi from "@/assets/img/kochi.webp";
import kolkata from "@/assets/img/kolkata.webp";
import mumbai from "@/assets/img/mumbai_1788156867565.webp";
import pune from "@/assets/img/pune.webp";

export const img = {
  hero,
  kashmir,
  maldives,
  bali,
  switzerland,
  dubai,
  thailand,
  andaman,
  rajasthan,
  kerala,
  honeymoon,
  adventure,
  group,
  logo,

  // Departure cities
  ahmedabad,
  bengaluru,
  chennai,
  delhi,
  guwahati,
  hyderabad,
  jaipur,
  kochi,
  kolkata,
  mumbai,
  pune,
};
export type ImgKey = keyof typeof img;

export const r2ObjectKeys = {
  hero: "media/site/hero/hero.jpg",
  kashmir: "media/site/kashmir/kashmir.jpg",
  maldives: "media/site/maldives/maldives.jpg",
  bali: "media/site/bali/bali.jpg",
  switzerland: "media/site/switzerland/switzerland.jpg",
  dubai: "media/site/dubai/dubai.jpg",
  thailand: "media/site/thailand/thailand.jpg",
  andaman: "media/site/andaman/andaman.jpg",
  rajasthan: "media/site/rajasthan/rajasthan.jpg",
  kerala: "media/site/kerala/kerala.jpg",
  honeymoon: "media/site/honeymoon/honeymoon.jpg",
  adventure: "media/site/adventure/adventure.jpg",
  group: "media/site/group/group.jpg",
  logo: "media/site/logo/dream-planet-logo.webp",
  ahmedabad: "media/site/ahmedabad/ahmedabad.webp",
  bengaluru: "media/site/bengaluru/banglore_1788156842754.webp",
  chennai: "media/site/chennai/chennai.webp",
  delhi: "media/site/delhi/delhi.webp",
  guwahati: "media/site/guwahati/guwahati.webp",
  hyderabad: "media/site/hyderabad/hyderabad.webp",
  jaipur: "media/site/jaipur/jaipur.webp",
  kochi: "media/site/kochi/kochi.webp",
  kolkata: "media/site/kolkata/kolkata.webp",
  mumbai: "media/site/mumbai/mumbai_1788156867565.webp",
  pune: "media/site/pune/pune.webp",
} satisfies Record<ImgKey, string>;

const imageKeyByLocalUrl = new Map<string, ImgKey>(
  (Object.keys(img) as ImgKey[]).map((key) => [img[key], key]),
);
const r2PublicBaseUrl = import.meta.env["VITE_R2_PUBLIC_BASE_URL"]?.trim().replace(/\/+$/, "");

export function getImageKey(source: string): ImgKey | undefined {
  if (Object.hasOwn(img, source)) return source as ImgKey;
  return imageKeyByLocalUrl.get(source);
}

export function getLocalImage(key: string): string | undefined {
  return Object.hasOwn(img, key) ? img[key as ImgKey] : undefined;
}

export function getImageSource(localUrl: string): string {
  const imageKey = getImageKey(localUrl);
  if (!r2PublicBaseUrl || !imageKey) return localUrl;

  return `${r2PublicBaseUrl}/${r2ObjectKeys[imageKey]}`;
}
