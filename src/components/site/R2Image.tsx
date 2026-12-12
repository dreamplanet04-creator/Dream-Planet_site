import { useState } from "react";
import { motion, type HTMLMotionProps } from "framer-motion";
import type { SyntheticEvent } from "react";
import { getImageSource } from "@/lib/images";

type R2ImageProps = Omit<HTMLMotionProps<"img">, "src"> & {
  src: string;
};

export function R2Image({ src, onError, ...props }: R2ImageProps) {
  const r2Source = getImageSource(src);
  const [failedR2Source, setFailedR2Source] = useState<string | null>(null);
  const usingLocalFallback = r2Source !== src && failedR2Source === r2Source;

  const handleError = (event: SyntheticEvent<HTMLImageElement>) => {
    if (r2Source !== src && !usingLocalFallback) {
      setFailedR2Source(r2Source);
    }
    onError?.(event);
  };

  return <motion.img {...props} src={usingLocalFallback ? src : r2Source} onError={handleError} />;
}
