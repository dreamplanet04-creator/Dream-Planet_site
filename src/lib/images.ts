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
