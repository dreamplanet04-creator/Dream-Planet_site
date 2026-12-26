import { getImageKey, getLocalImage, getImageSource } from "@/lib/images";
import type { ApiMedia, MediaMap } from "./content";

const r2BaseUrl = import.meta.env["VITE_R2_PUBLIC_BASE_URL"]?.trim().replace(/\/+$/, "");

function validRemoteUrl(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? value : undefined;
  } catch {
    return undefined;
  }
}

export function resolveMediaUrl(media: ApiMedia, localFallback?: string): string {
  const resolvedUrl = validRemoteUrl(media.url);
  if (resolvedUrl) return resolvedUrl;

  const base = validRemoteUrl(r2BaseUrl);
  if (base && media.objectKey) {
    return `${base.replace(/\/+$/, "")}/${media.objectKey.replace(/^\/+/, "")}`;
  }

  return localFallback ?? "";
}

export function resolveMediaSource(source: string, media?: MediaMap): string {
  const key = getImageKey(source) ?? source;
  const localFallback = getLocalImage(key);
  const record = media?.[key];

  if (record) return record.resolvedUrl || localFallback || source;
  if (localFallback) return getImageSource(localFallback);
  return source;
}
