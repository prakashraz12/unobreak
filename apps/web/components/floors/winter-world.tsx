'use client';

import dynamic from 'next/dynamic';
import { Snowfall } from '../game/game-ui/christmas';
import styles from './winter-world.module.css';

const WinterFriends = dynamic(() => import('./winter-friends'), { ssr: false });

function Pine({ x, y, size }: { x: number; y: number; size: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      <ellipse rx="35" ry="6" fill="#438acb" opacity=".32" />
      <rect x="-5" y="-23" width="10" height="24" rx="3" fill="#503f61" />
      {[0, 1, 2].map((i) => (
        <g key={i} transform={`translate(0 ${-i * 23}) scale(${1 - i * 0.18})`}>
          <path
            fill="url(#fir)"
            d="M0 -74 Q-13 -40 -38 -18 Q-43 -10 -28 -11 Q0 2 30 -11 Q44 -10 38 -18 Q13 -40 0 -74"
          />
          <path
            fill="url(#snow)"
            d="M-35 -21 Q-17 -40 -4 -72 Q0 -81 5 -72 Q18 -41 35 -21 Q37 -12 24 -17 L15 -21 Q8 -9 -1 -15 L-13 -22 Q-24 -14 -35 -16Z"
          />
          <path
            fill="#fff"
            d="M-32 -21 Q-14 -43 -4 -72 Q0 -81 5 -72 L11 -56 Q3 -61 -1 -48 Q-9 -29 -32 -21"
          />
        </g>
      ))}
    </g>
  );
}

function Lodge({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path fill="#47365c" d="M-39 0v-32L-9 -60H23L49 -29V0Z" />
      <path fill="#99526a" d="M-39 0v-32L-9 -60L18 -31V0Z" />
      <rect x="22" y="-65" width="10" height="28" fill="#70456a" />
      <path
        d="M-46 -30L-10 -65H23L56 -29H17L-10 -55L-39 -27Z"
        fill="url(#snow)"
        stroke="white"
        strokeWidth="5"
        strokeLinejoin="round"
      />
      {[-26, -6, 25].map((a) => (
        <g key={a}>
          <rect
            x={a}
            y="-26"
            width="13"
            height="17"
            rx="2"
            fill="#ffe99b"
            stroke="#f99555"
            strokeWidth="2"
          />
          <path stroke="#a25446" d={`M${a + 6} -26v17m-6 -8h13`} />
        </g>
      ))}
      <ellipse cy="1" rx="58" ry="5" fill="#c9edff" />
    </g>
  );
}

export default function WinterWorld({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden bg-[#184094] ${className ?? ''}`}
    >
      <svg
        className="absolute inset-0 h-full w-full"
        viewBox="0 0 1200 600"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="sky" x2="0" y2="1">
            <stop stopColor="#122968" />
            <stop offset=".55" stopColor="#277ec2" />
            <stop offset="1" stopColor="#ffcfdf" />
          </linearGradient>
          <linearGradient id="snow" x2=".3" y2="1">
            <stop stopColor="white" />
            <stop offset=".52" stopColor="#dafaff" />
            <stop offset="1" stopColor="#7bb3ec" />
          </linearGradient>
          <linearGradient id="fir">
            <stop stopColor="#176b96" />
            <stop offset=".6" stopColor="#0d436d" />
            <stop offset="1" stopColor="#132d62" />
          </linearGradient>
          <linearGradient id="rock" x2=".3" y2="1">
            <stop stopColor="#394da5" />
            <stop offset="1" stopColor="#78c6ff" />
          </linearGradient>
          <radialGradient id="ice" cy=".4" r=".61">
            <stop stopColor="#b6f5ff" />
            <stop offset=".67" stopColor="#69ccf8" />
            <stop offset="1" stopColor="#3385d2" />
          </radialGradient>
          <linearGradient id="aurora" x2="0" y2="1">
            <stop stopColor="#20fbc7" stopOpacity="0" />
            <stop offset=".8" stopColor="#4effce" stopOpacity=".58" />
            <stop offset="1" stopColor="#82faff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <rect width="1200" height="245" fill="url(#sky)" />
        <path
          className={styles.lights}
          fill="url(#aurora)"
          d="M-150 -15H1350V72C980 -44 901 130 638 66S247 148 -150 46Z"
        />
        {Array.from({ length: 82 }, (_, i) => (
          <circle
            key={i}
            cx={(i * 317) % 1200}
            cy={(i * i * 13) % 139}
            r={i % 5 === 0 ? 1.7 : 0.85}
            fill="white"
            opacity=".75"
          />
        ))}
        {[
          [35, 25, 195],
          [310, 46, 166],
          [466, 9, 220],
          [715, 36, 168],
          [875, 12, 222],
          [1150, 24, 199],
        ].map(([x, y, s], i) => (
          <g
            key={i}
            transform={`translate(${x} ${y}) scale(${Number(s) / 200})`}
          >
            <path
              fill="url(#rock)"
              d="M-227 215L-110 107L-70 91L-8 4Q0 -4 8 4L78 92L105 104L224 215Z"
            />
            <path
              fill="#a3daff"
              d="M-225 215L-110 107L-70 91L0 0L-28 103L-12 95L-120 215Z"
            />
            <path
              fill="url(#snow)"
              d="M-130 126L-110 107L-73 88L-8 4Q0 -4 8 4L78 92L106 104L131 128L73 99L38 64L46 91L5 51L-9 82L-22 63L-67 121L-59 92Z"
            />
            <path fill="white" d="M-73 88L-8 4Q0 -4 4 2L-22 63L-32 52Z" />
          </g>
        ))}
        <path fill="#508ed0" d="M0 144Q286 99 549 159T1200 137V280H0Z" />
        {Array.from({ length: 51 }, (_, i) => (
          <Pine
            key={i}
            x={i * 24}
            y={165 + ((i * 17) % 25)}
            size={0.28 + (i % 4) * 0.07}
          />
        ))}
        <Lodge x={88} y={174} />
        <Lodge x={1088} y={173} />
        <path
          fill="url(#snow)"
          d="M0 171Q100 148 251 174T599 171T920 170T1200 159V600H0Z"
        />
        <ellipse cx="600" cy="488" rx="733" ry="302" fill="#5895d9" />
        <ellipse
          cx="600"
          cy="504"
          rx="735"
          ry="306"
          fill="url(#ice)"
          stroke="#d8fbff"
          strokeWidth="8"
        />
        <g fill="none" stroke="#ecfcff" opacity=".3" strokeWidth="2">
          <path d="M38 378Q170 229 548 218M783 226Q1038 259 1154 373M122 469Q380 596 1010 484" />
          <path
            strokeWidth="6"
            d="M276 279l89 -16M903 281l44 11M400 519l218 10"
          />
        </g>
        <path
          fill="url(#snow)"
          d="M0 361Q65 414 92 503Q185 527 371 600H0ZM1200 379Q1155 460 1099 491Q950 523 870 600H1200Z"
        />
        <Pine x={10} y={255} size={1.23} />
        <Pine x={1185} y={254} size={1.16} />
        <Pine x={18} y={562} size={1.77} />
        <Pine x={110} y={593} size={1.04} />
        <Pine x={1183} y={554} size={1.7} />
        <Pine x={1101} y={590} size={1.21} />
        <path
          fill="url(#snow)"
          d="M0 539Q91 580 182 575T333 600H0ZM1200 549Q1146 571 1050 576T951 600H1200Z"
        />
        {[218, 982].map((x) => (
          <ellipse
            key={x}
            cx={x}
            cy="180"
            rx="55"
            ry="7"
            fill="#4074bc"
            opacity=".35"
          />
        ))}
      </svg>
      <WinterFriends />
      <Snowfall />
    </div>
  );
}
