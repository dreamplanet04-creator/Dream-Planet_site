import { useState } from "react";
import { motion, type HTMLMotionProps } from "framer-motion";
import type { SyntheticEvent } from "react";
import { useMedia } from "@/lib/api/queries";
import { resolveMediaSource } from "@/lib/api/media-resolver";
import { getImageKey, getLocalImage } from "@/lib/images";

type R2ImageProps = Omit<HTMLMotionProps<"img">, "src"> & {
  src: string;
};

export function R2Image({ src, onError, ...props }: R2ImageProps) {
  const { data: media } = useMedia();
  const imageKey = getImageKey(src);
  const localSource = imageKey ? (getLocalImage(imageKey) ?? src) : src;
  const r2Source = resolveMediaSource(src, media);
  const [failedR2Source, setFailedR2Source] = useState<string | null>(null);
  const usingLocalFallback = r2Source !== localSource && failedR2Source === r2Source;

  const handleError = (event: SyntheticEvent<HTMLImageElement>) => {
    if (r2Source !== localSource && !usingLocalFallback) {
      setFailedR2Source(r2Source);
    }
    onError?.(event);
  };

  return (
    <motion.img
      {...props}
      src={usingLocalFallback ? localSource : r2Source}
      onError={handleError}
    />
  );
}
