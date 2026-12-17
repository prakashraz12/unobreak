'use client';

import { motion } from 'framer-motion';

// Tapered fissures and their smaller forks, drawn in the plane of the table.
const cracks = [
  'M0 0 L-90 -18 -123 -7 -171 -24 -201 -16 -296 -45 -202 -22 -172 -31 -122 -15 -91 -27 Z M-169 -27 L-193 -60 -229 -72 -196 -57 -175 -25 Z',
  'M0 0 L-63 -64 -109 -80 -122 -123 -155 -146 -171 -196 -150 -149 -116 -126 -103 -86 -58 -72 Z M-120 -125 L-94 -154 -92 -181 -99 -154 -123 -129 Z',
  'M0 0 L-12 -78 9 -107 1 -148 26 -211 7 -148 16 -105 -4 -75 Z M5 -147 L-28 -171 -45 -169 -27 -175 7 -151 Z',
  'M0 0 L82 -56 96 -89 157 -105 181 -140 251 -170 185 -136 161 -100 102 -83 90 -49 Z M157 -102 L205 -91 245 -106 204 -95 164 -108 Z',
  'M0 0 L89 17 137 -3 173 14 231 3 301 31 230 9 174 21 136 5 92 27 Z M174 16 L196 54 247 66 201 50 180 14 Z',
  'M0 0 L61 58 109 79 124 119 172 131 207 182 167 136 118 124 103 86 55 66 Z M120 121 L111 162 136 199 116 160 125 122 Z',
  'M0 0 L9 81 -21 115 -10 151 -49 211 -16 150 -29 114 0 78 Z M-23 115 L-60 126 -73 160 -56 130 -20 120 Z',
  'M0 0 L-72 49 -106 43 -141 81 -191 91 -248 149 -194 85 -146 75 -109 35 -77 40 Z M-144 78 L-133 120 -164 160 -138 119 -150 80 Z',
];

export default function LastCardImpact() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute left-1/2 top-1/2 aspect-square w-[calc(var(--cw)*6)] -translate-x-1/2 -translate-y-1/2 scale-y-[0.68]"
    >
      <motion.svg
        viewBox="-320 -320 640 640"
        className="absolute inset-0 size-full"
        initial={{ clipPath: 'circle(0%)' }}
        animate={{ clipPath: 'circle(52%)' }}
        transition={{ duration: 0.48, ease: 'easeOut' }}
      >
        {cracks.map((d) => (
          <g key={d}>
            <path
              d={d}
              fill="#fffbb2"
              transform="translate(0 4)"
              opacity=".85"
            />
            <path d={d} fill="#243220" stroke="#4d5427" strokeWidth="1.5" />
          </g>
        ))}
      </motion.svg>
      <motion.div
        className="absolute inset-0 rounded-full border-[5px] border-amber-100 shadow-[0_0_24px_#ffac14,inset_0_0_32px_#ffdc44]"
        initial={{ scale: 0.14, opacity: 0 }}
        animate={{ scale: [0.14, 0.55, 1], opacity: [0, 1, 0] }}
        transition={{
          duration: 0.56,
          times: [0, 0.2, 1],
          ease: 'easeOut',
        }}
      />
      {Array.from({ length: 16 }, (_, i) => (
        <div
          key={i}
          className="absolute inset-0"
          style={{ transform: `rotate(${i * 22.5}deg)` }}
        >
          <motion.div
            className="absolute left-1/2 top-1/2 h-[2%] w-[1%] rounded-sm bg-amber-50 shadow-[0_0_8px_#ff9500]"
            initial={{ y: '-500%', opacity: 0 }}
            animate={{
              y: `-${1500 + ((i * 317) % 960)}%`,
              opacity: [0, 1, 0],
              scaleY: [1, 3, 0.3],
            }}
            transition={{
              duration: 0.38 + (i % 4) * 0.09,
              ease: 'easeOut',
            }}
          />
        </div>
      ))}
    </div>
  );
}
