import confetti from "canvas-confetti";

let interval: number | undefined;

export function fireConfettiFireworks() {
  if (
    typeof window === "undefined" ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  )
    return;

  if (interval !== undefined) window.clearInterval(interval);

  const duration = 5_000;
  const animationEnd = Date.now() + duration;
  const defaults = { startVelocity: 30, spread: 360, ticks: 60, zIndex: 1000 };
  const randomInRange = (min: number, max: number) => Math.random() * (max - min) + min;

  function fire() {
    const timeLeft = animationEnd - Date.now();
    if (timeLeft <= 0) {
      if (interval !== undefined) window.clearInterval(interval);
      interval = undefined;
      return;
    }

    const particleCount = 50 * (timeLeft / duration);
    confetti({
      ...defaults,
      particleCount,
      origin: { x: randomInRange(0.1, 0.3), y: Math.random() - 0.2 },
    });
    confetti({
      ...defaults,
      particleCount,
      origin: { x: randomInRange(0.7, 0.9), y: Math.random() - 0.2 },
    });
  }

  fire();
  interval = window.setInterval(fire, 250);
}
