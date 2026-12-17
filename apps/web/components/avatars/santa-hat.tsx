import { useId } from 'react';

export default function SantaHat() {
  const id = useId();
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 150 88"
      className="pointer-events-none absolute -left-[26%] -top-[49%] w-[112%] overflow-visible drop-shadow-[0_2px_1px_#47142a44]"
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2=".8" y2="1">
          <stop stopColor="#ff7970" />
          <stop offset=".37" stopColor="#ff3238" />
          <stop offset=".8" stopColor="#ca082b" />
          <stop offset="1" stopColor="#830622" />
        </linearGradient>
        <linearGradient id={id + '-fur'} x2=".1" y2="1">
          <stop stopColor="white" />
          <stop offset=".55" stopColor="#fffdf6" />
          <stop offset="1" stopColor="#bad4ed" />
        </linearGradient>
      </defs>
      <g transform="rotate(-12 81 60)" strokeLinejoin="round">
        <path
          d="M13 46 Q30 -4 72 4 Q104 9 134 59 L36 63 Q45 43 43 28 Q28 32 13 46Z"
          fill={`url(#${id})`}
          stroke="#900b27"
          strokeWidth="3"
        />
        <path
          d="M16 43 Q34 23 52 19 Q39 34 40 52 L33 49 40 31Z"
          fill="#960820"
        />
        <path
          d="M41 16 Q73 -8 103 29 Q69 5 41 16"
          fill="#ffaea1"
          opacity=".7"
        />
        <path d="M62 48 Q80 47 96 33 Q88 45 81 49" fill="#a80726" />
        <g fill={`url(#${id}-fur)`} stroke="#8faecb" strokeWidth="2">
          <path d="M29 56 Q28 48 39 47 Q55 42 69 45 Q85 41 101 46 Q116 43 135 53 Q146 56 142 68 Q143 79 129 78 Q115 73 98 74 Q84 70 65 73 Q50 71 37 76 Q23 78 26 66 Q22 60 29 56Z" />
          <path d="M4 43 Q0 33 11 31 Q16 23 24 30 Q34 29 33 40 Q39 47 30 53 Q25 63 16 57 Q6 60 6 51 Q-1 49 4 43Z" />
        </g>
        <path
          d="M36 55 Q76 44 129 58"
          fill="none"
          stroke="white"
          strokeWidth="6"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}
