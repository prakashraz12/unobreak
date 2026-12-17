'use client';

import { useRef } from 'react';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { cardTexture, phase } from './shuffle-utils';

export const SHUFFLE_S = 2.94;
export const DEAL_POSE = { rotX: 38, rotZ: -8 } as const;
const CARDS = 32;
const PI = Math.PI;

const paint = (
  ctx: CanvasRenderingContext2D,
  back: HTMLCanvasElement,
  time: number,
) => {
  const cut = phase(time, 0.08, 0.53);
  const bridgeAngle =
    1.13 * phase(time, 1.45, 1.66) * (1 - 0.37 * phase(time, 1.68, 2.15));
  const square = phase(time, 2.09, 2.29);
  const gap =
    103 * cut -
    37 * phase(time, 0.53, 0.86) -
    61 * phase(time, 1.38, 1.7) -
    5 * square;
  // Start turning as the last sheets settle, then coast into the deal.
  const turn = phase(time, 2.1, SHUFFLE_S);
  const open = phase(time, 0, 0.47);
  const sideways = open - turn;
  const yaw = ((-100 + 97 * open - 87 * turn) * PI) / 180;
  const tilt = ((DEAL_POSE.rotX + 18 * sideways) * PI) / 180;
  const depth = Math.cos(tilt);
  const up = Math.sin(tilt);
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const sheet = 1.55 - 0.34 * square;
  const surface = (CARDS - 1) * sheet * up;
  ctx.resetTransform();
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.scale(2, 2);
  ctx.translate(240, 140);
  // The flight uses rotateZ followed by rotateX. Match that projection on
  // the top face so the first card can lift off without changing shape.
  ctx.rotate((DEAL_POSE.rotZ * turn * PI) / 180);
  ctx.translate(0, surface);

  // Change paint order only while the halves are clear of each other.
  const interleave = phase(time, 0.45, 0.64);
  const separated = time >= 0.53;
  for (let i = 0; i < CARDS; i++) {
    const rank = separated
      ? i
      : (i % (CARDS / 2)) * 2 + Math.floor(i / (CARDS / 2));
    const side = rank % 2 ? 1 : -1;
    const level = rank / (CARDS - 1);
    const original = Math.floor(rank / 2) + (side > 0 ? CARDS / 2 : 0);
    const height = sheet * (original + (rank - original) * interleave);
    const release = 0.76 + 0.55 * level;
    const curl =
      (0.91 + 0.15 * level) *
      phase(time, 0.48, 0.79) *
      (1 - phase(time, release, release + 0.135));
    // Release a few sheets at a time, from the table up. Each card slides
    // inward as it straightens, keeping the two feet of the arch planted.
    const dropAt = 1.69 + 0.31 * level;
    const drop = phase(time, dropAt, dropAt + 0.165);
    const angle = bridgeAngle * (1 - drop);
    const halfSpan = 90 + gap;
    const radius = angle > 0 ? halfSpan / Math.sin(angle) : 0;
    const arcGap = angle > 0 ? radius * angle - 90 : gap;
    const lift = (side > 0 ? 18 : 0) * Math.sin(PI * cut);
    const offset = side * arcGap;

    // Project a circular arc of constant paper length onto the table.
    // The cut pivots at the outside edges, the bridge at the shared centre.
    const point = (x: number) => {
      let along = offset + x;
      let z = height + lift;
      if (curl > 0) {
        const angle = ((90 - side * x) * curl) / 180;
        along = side * (gap + 90 - (180 * Math.sin(angle)) / curl);
        z += (180 * (1 - Math.cos(angle))) / curl;
      } else if (angle > 0) {
        const theta = along / radius;
        along = radius * Math.sin(theta);
        z += radius * (Math.cos(theta) - Math.cos(angle));
      }
      return { x: along * cos, y: along * sin * depth - z * up };
    };

    // Only the top of each half and the springing cards expose their backs.
    // Draw the buried sheets as rounded paper silhouettes to avoid repeatedly
    // sampling the texture through subpixel gaps along the edge.
    const exposed = time >= release && time <= release + 0.18;
    if (rank < CARDS - 2 && !exposed) {
      const edge = (x: number, y: number, start = false) => {
        const p = point(x);
        const px = p.x - sin * y;
        const py = p.y + cos * depth * y;
        if (start) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      };
      ctx.beginPath();
      for (const sign of [-1, 1]) {
        edge(sign * 90, sign * 50, sign === -1);
        edge(sign * 87, sign * 57);
        for (let x = 80; x >= -80; x -= 10) edge(sign * x, sign * 60);
        edge(-sign * 87, sign * 57);
        edge(-sign * 90, sign * 50);
      }
      ctx.closePath();
      const light = 71 + (height / (CARDS * sheet)) * 24;
      ctx.fillStyle = `hsl(220 18% ${light}%)`;
      ctx.fill();
      // A falling sheet briefly exposes a darker edge above the one below.
      const falling = 4 * drop * (1 - drop);
      ctx.lineWidth = 0.75 + falling * 2.2;
      // Fade fine seams as the pack closes to avoid shimmer during rotation.
      const seam = 0.32 + falling * 0.12 - (rank % 4 ? 0.29 : 0.08) * square;
      ctx.strokeStyle = `rgba(51, 50, 75, ${seam})`;
      ctx.stroke();
      continue;
    }

    // The crosswise axis stays straight. Map strips of the cached artwork
    // to the arc, falling back to one draw for every flat card.
    const strips = curl || angle ? 36 : 1;
    const width = 180 / strips;
    let a = point(-90);
    for (let j = 0; j < strips; j++) {
      const b = point((j + 1) * width - 90);
      ctx.save();
      ctx.transform(
        (b.x - a.x) / width,
        (b.y - a.y) / width,
        -sin,
        cos * depth,
        a.x,
        a.y,
      );
      ctx.drawImage(
        back,
        (j * back.width) / strips,
        0,
        back.width / strips,
        back.height,
        0,
        -60,
        width + (j + 1 < strips ? 0.65 : 0),
        120,
      );
      ctx.restore();
      a = b;
    }
  }
};

const RiffleDeck = ({ returnAt }: { returnAt: number }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  useGSAP(
    () => {
      const el = canvas.current;
      const ctx = el?.getContext('2d');
      if (!ctx || !el) return;
      const back = cardTexture();
      const clock = { time: 0 };
      paint(ctx, back, 0);
      gsap.to(clock, {
        time: SHUFFLE_S,
        duration: SHUFFLE_S,
        ease: 'none',
        onUpdate: () => paint(ctx, back, clock.time),
      });

      // As the final card flies away, slide the pack to the draw pile.
      // Measure at handoff so viewport changes during the deal are respected.
      const pile = document.querySelector<HTMLElement>('[data-draw-deck]');
      if (pile) {
        const distance = (axis: 'x' | 'y') => {
          const from = el.getBoundingClientRect();
          const to = pile.getBoundingClientRect();
          const size = axis === 'x' ? 'width' : 'height';
          return to[axis] - from[axis] + (to[size] - from[size]) / 2;
        };
        gsap.to(el, {
          delay: returnAt + 0.07,
          duration: 0.51,
          ease: 'power2.inOut',
          x: () => distance('x'),
          y: () => distance('y'),
          scale: () => (4 * pile.offsetWidth) / el.offsetWidth,
          rotation: -18 - DEAL_POSE.rotZ,
        });
      }
    },
    { scope: canvas },
  );

  return (
    <canvas
      ref={canvas}
      width={960}
      height={560}
      aria-hidden="true"
      className="block w-full"
    />
  );
};

export default RiffleDeck;
