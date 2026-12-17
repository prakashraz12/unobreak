const BULBS = ['#ff3b4e', '#ffd23d', '#2fd27a', '#4fb8ff', '#ff8a3d'];

/** A sagging string of twinkling Christmas lights across the full width. */
export function Garland({ className = '' }: { className?: string }) {
  const count = 24;
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 1200 60"
      preserveAspectRatio="none"
      className={`pointer-events-none absolute inset-x-0 h-12 w-full sm:h-14 ${className}`}
    >
      {Array.from({ length: count / 4 }, (_, i) => (
        <path
          key={i}
          d={`M${i * 200} 4 Q${i * 200 + 100} 40 ${i * 200 + 200} 4`}
          fill="none"
          stroke="#16402a"
          strokeWidth="3"
        />
      ))}
      {Array.from({ length: count }, (_, i) => {
        const x = i * 50 + 25;
        const t = ((x % 200) / 200) * 2 - 1;
        const y = 4 + 36 * (1 - t * t) * 0.5;
        const color = BULBS[i % BULBS.length];
        return (
          <g
            key={i}
            transform={`translate(${x} ${y + 4})`}
            className="festive-bulb"
            style={{ animationDelay: `${-(i * 0.37) % 1.6}s` }}
          >
            <rect x="-3" y="-4" width="6" height="5" rx="1" fill="#2c3b2f" />
            <ellipse cy="7" rx="5" ry="8" fill={color} />
            <ellipse
              cx="-1.5"
              cy="3.5"
              rx="1.5"
              ry="3"
              fill="#fff"
              opacity=".6"
            />
          </g>
        );
      })}
    </svg>
  );
}

/** Snowdrift that sits on top of a section's bottom edge. */
export function SnowDrift({ className = '' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 1440 120"
      preserveAspectRatio="none"
      className={`pointer-events-none absolute inset-x-0 bottom-0 h-20 w-full sm:h-28 ${className}`}
    >
      <path
        d="M0 70 Q 90 30 200 58 T 420 52 T 660 62 T 900 46 T 1140 60 T 1440 50 V120 H0Z"
        fill="#cfeeff"
      />
      <path
        d="M0 84 Q 120 52 260 76 T 540 72 T 800 80 T 1080 66 T 1300 78 T 1440 70 V120 H0Z"
        fill="#fff"
      />
    </svg>
  );
}
