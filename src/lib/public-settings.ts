import type { ApiPublicSettings } from "@/lib/api/content";

export function publicPhoneNumbers(
  business: ApiPublicSettings["business"] | undefined,
): string[] {
  if (!business) return [];
  return [...new Set([business.phone, ...business.otherPhones.split(",")].map((p) => p.trim()))]
    .filter(Boolean);
}

export function telephoneHref(phone: string): string | undefined {
  const number = phone.replace(/\D/g, "");
  return number ? `tel:${number}` : undefined;
}

export function whatsappHref(phone: string | undefined): string | undefined {
  const number = phone?.replace(/\D/g, "");
  return number ? `https://wa.me/${number}` : undefined;
}

export function publicWebsiteHref(website: string): string | undefined {
  const value = website.trim();
  if (!value) return undefined;
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : undefined;
  } catch {
    return undefined;
  }
}

export function publicLinkHref(link: string): string | undefined {
  const value = link.trim();
  if (!value) return undefined;
  if (value.startsWith("/")) return value.startsWith("//") ? undefined : value;
  return publicWebsiteHref(value);
}
