import { Link } from "@tanstack/react-router";
import { useReducedMotion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { useEffect, useRef } from "react";
import { fireConfettiFireworks } from "@/lib/confetti";
import { Eyebrow } from "./Reveal";

type JourneyFeatureProps = {
  eyebrow: string;
  title: string;
  description: string;
  linkText: string;
};

export function JourneyFeature({ eyebrow, title, description, linkText }: JourneyFeatureProps) {
  return (
    <section className="mx-auto max-w-7xl px-5 py-16 lg:px-8">
      <div className="relative isolate flex min-h-[400px] items-center justify-center overflow-hidden rounded-[2rem] border border-border bg-background px-6 py-16 text-center shadow-(--shadow-float) sm:px-12">
        <Floating3DParticles />
        <div className="pointer-events-none absolute inset-0 bg-linear-to-br from-primary/5 via-transparent to-gold/10" />
        <div className="relative z-10 flex max-w-2xl flex-col items-center">
          <Eyebrow className="justify-center">{eyebrow}</Eyebrow>
          <h2 className="mt-5 text-4xl font-light leading-tight md:text-6xl">{title}</h2>
          <p className="mt-5 max-w-xl text-base text-muted-foreground md:text-lg">{description}</p>
          <Link
            to="/plan"
            onClick={fireConfettiFireworks}
            className="mt-8 inline-flex items-center gap-2 rounded-full bg-primary px-7 py-3.5 text-sm font-semibold text-primary-foreground transition-transform hover:scale-105"
          >
            {linkText}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}

function Floating3DParticles() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    const count = 56;
    const points = Array.from({ length: count }, (_, index) => {
      const vertical = 1 - (index / (count - 1)) * 2;
      const radius = Math.sqrt(1 - vertical * vertical);
      const angle = Math.PI * (3 - Math.sqrt(5)) * index;

      return {
        x: Math.cos(angle) * radius,
        y: vertical,
        z: Math.sin(angle) * radius,
        size: 1.2 + (index % 4) * 0.45,
        phase: index * 0.73,
        accent: index % 7 === 0,
      };
    });

    let width = 0;
    let height = 0;
    let frameId: number | undefined;
    let visible = true;
    let foreground = "#243044";
    let primary = "#d96d32";

    const resize = () => {
      const bounds = canvas.getBoundingClientRect();
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      width = bounds.width;
      height = bounds.height;
      canvas.width = Math.round(width * pixelRatio);
      canvas.height = Math.round(height * pixelRatio);
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

      const styles = getComputedStyle(canvas);
      foreground = styles.color || foreground;
      primary = styles.getPropertyValue("--primary").trim() || primary;
    };

    const render = (timestamp: number) => {
      context.clearRect(0, 0, width, height);
      const time = reduceMotion ? 0 : timestamp * 0.00022;
      const cosine = Math.cos(time);
      const sine = Math.sin(time);
      const projected = points
        .map((point) => {
          const x = point.x * cosine + point.z * sine;
          const z = -point.x * sine + point.z * cosine;
          return { point, x, z };
        })
        .sort((a, b) => a.z - b.z);

      for (const { point, x, z } of projected) {
        const depth = (z + 1) / 2;
        const drift = reduceMotion ? 0 : Math.sin(time * 1.4 + point.phase) * 7;
        context.globalAlpha = 0.12 + depth * 0.3;
        context.fillStyle = point.accent ? primary : foreground;
        context.beginPath();
        context.arc(
          width / 2 + x * width * 0.44,
          height / 2 + point.y * height * 0.34 + drift,
          point.size * (0.65 + depth * 0.5),
          0,
          Math.PI * 2,
        );
        context.fill();
      }

      context.globalAlpha = 1;
    };

    const stop = () => {
      if (frameId !== undefined) {
        cancelAnimationFrame(frameId);
        frameId = undefined;
      }
    };

    const animate = (timestamp: number) => {
      render(timestamp);
      if (visible && !reduceMotion) frameId = requestAnimationFrame(animate);
    };

    const start = () => {
      if (visible && !reduceMotion && frameId === undefined) {
        frameId = requestAnimationFrame(animate);
      }
    };

    resize();
    render(0);
    start();
    window.addEventListener("resize", resize);

    const resizeObserver =
      typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(resize);
    resizeObserver?.observe(canvas);

    const intersectionObserver =
      typeof IntersectionObserver === "undefined"
        ? undefined
        : new IntersectionObserver(([entry]) => {
            visible = entry.isIntersecting;
            if (visible) start();
            else {
              stop();
              render(0);
            }
          });
    intersectionObserver?.observe(canvas);

    return () => {
      stop();
      window.removeEventListener("resize", resize);
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
    };
  }, [reduceMotion]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full text-foreground"
    />
  );
}
