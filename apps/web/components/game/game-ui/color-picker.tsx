'use client';

import type { Color } from '@repo/game-engine';
import type { CardColor } from '../../../constant';

/** Top face, left side, right side — lit from the top-right. */
const FACES: Record<
  CardColor,
  { top: string; topLight: string; left: string; right: string }
> = {
  green: {
    top: '#5fdc4f',
    topLight: '#8af27a',
    left: '#3cb532',
    right: '#4ccb41',
  },
  blue: {
    top: '#3b80d6',
    topLight: '#62a2ee',
    left: '#1f4f9e',
    right: '#2a63b8',
  },
  yellow: {
    top: '#f6ea45',
    topLight: '#fff68a',
    left: '#f2a935',
    right: '#f6c23c',
  },
  red: {
    top: '#d8422c',
    topLight: '#f0705a',
    left: '#a8241a',
    right: '#c22f20',
  },
};

/*
 * One isometric cube in a 100×130 box. The top face is a rhombus
 * (half-width 46, half-height 40); the sides drop 42 units. Faces are
 * stroked in their own colour with round joins, which rounds every edge.
 */
const TOP = '50,4 96,44 50,84 4,44';
const LEFT = '4,44 50,84 50,126 4,86';
const RIGHT = '50,84 96,44 96,86 50,126';

/** Where each cube sits, in cube widths: a 2×2 isometric grid. */
const SLOTS: { color: CardColor; x: number; y: number }[] = [
  { color: 'green', x: 0, y: 0 },
  { color: 'blue', x: -0.5, y: 0.435 },
  { color: 'yellow', x: 0.5, y: 0.435 },
  { color: 'red', x: 0, y: 0.87 },
];
const GAP = 1.06;

const Cube = ({
  color,
  onPick,
}: {
  color: CardColor;
  onPick: (color: CardColor) => void;
}) => {
  const f = FACES[color];
  const gradientId = `cube-top-${color}`;
  return (
    <button
      type="button"
      aria-label={`Choose ${color}`}
      onClick={() => onPick(color)}
      // The box is square but the cube isn't: only the painted faces take
      // the pointer, so overlapping boxes never steal a neighbour's click.
      className="group pointer-events-none block size-full cursor-pointer outline-none"
    >
      <svg
        viewBox="0 0 100 130"
        className="size-full overflow-visible transition-[transform,filter] duration-150 ease-out group-hover:-translate-y-[7%] group-hover:brightness-110 group-focus-visible:-translate-y-[7%] group-focus-visible:drop-shadow-[0_0_10px_#fff] group-active:translate-y-[2%]"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id={gradientId} cx="45%" cy="40%" r="65%">
            <stop offset="0%" stopColor={f.topLight} />
            <stop offset="70%" stopColor={f.top} />
          </radialGradient>
        </defs>
        <g
          className="pointer-events-auto"
          strokeLinejoin="round"
          strokeWidth={7}
        >
          <polygon points={LEFT} fill={f.left} stroke={f.left} />
          <polygon points={RIGHT} fill={f.right} stroke={f.right} />
          <polygon points={TOP} fill={`url(#${gradientId})`} stroke={f.top} />
        </g>
        {/* Soft bevel where the top meets the sides. */}
        <polyline
          points="6,46 50,85 94,46"
          fill="none"
          stroke="#fff"
          strokeOpacity={0.25}
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </svg>
    </button>
  );
};

/** Translucent green orbit with two arrowheads, drawn behind the cubes. */
const Orbit = () => (
  <svg
    viewBox="-4 -4 270 150"
    className="absolute left-1/2 top-[58%] w-[calc(var(--cb)*2.9)] -translate-x-1/2 -translate-y-1/2 animate-pulse drop-shadow-[0_0_8px_rgba(160,255,120,0.8)]"
    aria-hidden="true"
  >
    <g
      fill="none"
      stroke="#b6ff8a"
      strokeOpacity={0.7}
      strokeWidth={9}
      strokeLinecap="round"
    >
      <path d="M130,128 A120,58 0 0 1 12,80" />
      <path d="M130,12 A120,58 0 0 1 248,60" />
    </g>
    <g fill="#b6ff8a" fillOpacity={0.8}>
      <path d="M8,56 L0,84 L26,82 Z" />
      <path d="M252,84 L260,56 L234,58 Z" />
    </g>
  </svg>
);

interface ColorPickerProps {
  onPick: (color: Color) => void;
  onCancel: () => void;
}

const ColorPicker = ({ onPick, onCancel }: ColorPickerProps) => (
  <div
    className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4"
    onClick={onCancel}
    role="presentation"
  >
    <div
      className="relative h-[calc(var(--cb)*(1.3+0.87*1.06))] w-[calc(var(--cb)*2.1)] [--cb:clamp(72px,11vw,128px)]"
      onClick={(e) => e.stopPropagation()}
      role="dialog"
      aria-label="Choose a color"
    >
      <Orbit />
      {SLOTS.map(({ color, x, y }) => (
        <div
          key={color}
          className="pointer-events-none absolute h-[calc(var(--cb)*1.3)] w-(--cb) drop-shadow-[0_6px_6px_rgba(0,0,0,0.35)]"
          style={{
            left: `calc(50% - var(--cb) / 2 + var(--cb) * ${x * GAP})`,
            top: `calc(var(--cb) * ${y * GAP})`,
          }}
        >
          <Cube color={color} onPick={onPick} />
        </div>
      ))}
    </div>
  </div>
);

export default ColorPicker;
