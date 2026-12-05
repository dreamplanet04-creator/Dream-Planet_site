type BorderBeamProps = {
  duration?: number;
  delay?: number;
  shape?: "card" | "pill";
};

export function BorderBeam({ duration = 7, delay = 0, shape = "card" }: BorderBeamProps) {
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
      focusable="false"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
    >
      <rect
        x="1"
        y="1"
        width="98"
        height="98"
        rx={shape === "pill" ? "50" : "4"}
        pathLength="100"
        fill="none"
        stroke="var(--primary)"
        strokeWidth="1.25"
        strokeDasharray="18 82"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
        className="animate-border-beam"
        style={{ animationDuration: `${duration}s`, animationDelay: `${delay}s` }}
      />
      <rect
        x="1"
        y="1"
        width="98"
        height="98"
        rx={shape === "pill" ? "50" : "4"}
        pathLength="100"
        fill="none"
        stroke="var(--gold)"
        strokeWidth="1"
        strokeDasharray="12 88"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
        className="animate-border-beam"
        style={{ animationDuration: `${duration}s`, animationDelay: `${delay + duration / 2}s` }}
      />
    </svg>
  );
}
