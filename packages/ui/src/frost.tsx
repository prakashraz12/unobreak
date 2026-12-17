/**
 * Christmas trims for chunky game buttons: a lump of snow resting on the top
 * edge and a row of icicles hanging off the bottom. The parent must be
 * `relative` and must not clip (`overflow-hidden`) or the trims get cut off.
 */

export function SnowCap({ className = '' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 200 26"
      preserveAspectRatio="none"
      className={`pointer-events-none absolute -inset-x-1.5 -top-3 z-10 h-[18px] w-[calc(100%+12px)] drop-shadow-[0_2px_0_rgba(14,58,99,0.35)] ${className}`}
    >
      <path
        fill="#fff"
        d="M4 16 Q0 8 9 6 Q16 0 27 4 Q37 -1 48 4 Q60 0 70 5 Q82 1 94 4 Q107 -1 119 4 Q131 0 142 5 Q155 0 166 4 Q178 0 188 5 Q199 6 196 15 Q194 20 186 19 L184 25 Q180 28 177 22 L170 19 Q158 21 146 18 L141 24 Q137 27 134 21 Q120 22 104 19 L97 25 Q92 28 90 21 Q72 20 58 18 L53 23 Q49 26 47 20 Q32 21 22 18 L16 23 Q12 25 11 19 Q5 20 4 16Z"
      />
      <path
        fill="#d4f1ff"
        d="M10 16 Q30 19 50 16 Q75 18 100 16 Q130 19 150 16 Q170 18 192 15 Q190 18 184 18 Q160 20 140 18 Q110 20 90 18 Q60 19 40 18 Q20 19 10 16Z"
      />
      <circle cx="30" cy="8" r="2.2" fill="#e9f8ff" />
      <circle cx="118" cy="7" r="1.8" fill="#e9f8ff" />
    </svg>
  );
}

const ICICLES = [
  [10, 9],
  [19, 14],
  [27, 7],
  [41, 11],
  [55, 16],
  [63, 8],
  [76, 12],
  [88, 9],
] as const;

export function Icicles({ className = '' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 18"
      preserveAspectRatio="none"
      className={`pointer-events-none absolute inset-x-2 -bottom-3 z-10 h-3.5 w-[calc(100%-16px)] ${className}`}
    >
      {ICICLES.map(([x, len]) => (
        <path
          key={x}
          d={`M${x - 2.6} 0 L${x} ${len} L${x + 2.6} 0Z`}
          fill="#c9f1ff"
          stroke="#5ab6e6"
          strokeWidth="0.6"
          strokeLinejoin="round"
        />
      ))}
    </svg>
  );
}
