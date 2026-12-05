import createGlobe from "cobe";
import type { Arc, Marker } from "cobe";
import { useReducedMotion } from "framer-motion";
import { useEffect, useRef } from "react";

const origin: [number, number] = [19.076, 72.878];

const markers: Marker[] = [
  { location: origin, size: 0.08 },
  { location: [34.084, 74.797], size: 0.045 },
  { location: [4.176, 73.509], size: 0.045 },
  { location: [25.205, 55.271], size: 0.045 },
  { location: [46.818, 8.228], size: 0.045 },
  { location: [-8.41, 115.189], size: 0.045 },
  { location: [13.756, 100.502], size: 0.045 },
];

const arcs: Arc[] = markers.slice(1).map(({ location }) => ({
  from: origin,
  to: location,
}));

export function Globe({ className = "" }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = canvas?.parentElement;
    if (!canvas || !container) return;

    const bounds = container.getBoundingClientRect();
    const size = Math.max(1, Math.round(Math.min(bounds.width, bounds.height)));
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    const globe = createGlobe(canvas, {
      width: size,
      height: size,
      devicePixelRatio: pixelRatio,
      phi: 0.35,
      theta: 0.2,
      dark: 0,
      diffuse: 1.15,
      scale: 1,
      mapSamples: 10000,
      mapBrightness: 4.5,
      mapBaseBrightness: 0.15,
      baseColor: [0.94, 0.87, 0.77],
      markerColor: [0.84, 0.34, 0.13],
      glowColor: [0.94, 0.65, 0.34],
      markers,
      arcs,
      arcColor: [0.72, 0.38, 0.18],
      arcWidth: 0.45,
      arcHeight: 0.28,
      markerElevation: 0.025,
    });

    let frameId: number | undefined;
    let visible = true;
    let phi = 0.35;

    const stop = () => {
      if (frameId !== undefined) {
        cancelAnimationFrame(frameId);
        frameId = undefined;
      }
    };

    const rotate = () => {
      phi += 0.0025;
      globe.update({ phi });
      frameId = requestAnimationFrame(rotate);
    };

    const start = () => {
      if (visible && !reduceMotion && frameId === undefined) {
        frameId = requestAnimationFrame(rotate);
      }
    };

    const resizeObserver =
      typeof ResizeObserver === "undefined"
        ? undefined
        : new ResizeObserver(([entry]) => {
            const width = Math.max(1, Math.round(entry.contentRect.width));
            const height = Math.max(1, Math.round(entry.contentRect.height));
            globe.update({ width, height });
          });
    resizeObserver?.observe(container);

    const intersectionObserver =
      typeof IntersectionObserver === "undefined"
        ? undefined
        : new IntersectionObserver(([entry]) => {
            visible = entry.isIntersecting;
            if (visible) start();
            else stop();
          });
    intersectionObserver?.observe(container);

    start();

    return () => {
      stop();
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      if (canvas.parentElement !== container) {
        container.insertBefore(canvas, canvas.parentElement);
      }
      globe.destroy();
      const context = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
      if (context) {
        const attributeCount = Number(context.getParameter(context.MAX_VERTEX_ATTRIBS));
        for (let index = 0; index < attributeCount; index++) {
          context.disableVertexAttribArray(index);
        }
        context.bindBuffer(context.ARRAY_BUFFER, null);
        context.useProgram(null);
      }
    };
  }, [reduceMotion]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`absolute inset-0 h-full w-full ${className}`}
    />
  );
}
