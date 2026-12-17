'use client';

import { useRef } from 'react';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { cardTexture, phase } from './shuffle-utils';

const HALF = 16;
const DURATION = 3.6;

function draw(
  ctx: CanvasRenderingContext2D,
  back: HTMLCanvasElement,
  t: number,
) {
  // Once squared, use exactly the resting frame through the loop boundary.
  if (t >= 3.48) t = 0;
  const cut = phase(t, 0, 0.62);
  const flex = phase(t, 0.5, 1.18);
  const push = phase(t, 2.76, 3.48);
  const split = cut - push;
  const spread = 100 * cut - 28 * flex - 72 * push;
  const depth = 0.63 - 0.24 * split;
  const up = Math.sqrt(1 - depth * depth);
  const base = 148 + 38 * split;
  ctx.setTransform(2, 0, 0, 2, 480, 0);
  ctx.clearRect(-240, 0, 480, 260);

  // Keep the outside ends planted. The inside ends flex upwards, then
  // spring flat in alternating order before the two packets slide together.
  for (let i = 0; i < HALF * 2; i++) {
    const packet = Math.floor(i / HALF);
    const rank = t < 0.62 ? (i % HALF) * 2 + packet : i;
    const side = rank % 2 ? 1 : -1;
    const layer = Math.floor(rank / 2);
    const release = 1.17 + (1.28 * rank) / (2 * HALF - 1);
    const fall = phase(t, release, release + 0.19);
    const bend = flex * (1 - fall) * (1.22 + (0.34 * layer) / HALF);
    const height =
      1.85 *
      (layer +
        (side > 0 ? HALF * (1 - cut) : 0) +
        (layer + (side > 0 ? 1 : 0)) * push);
    const lift = side > 0 ? 22 * Math.sin(Math.PI * cut) : 0;
    const y = base - up * (height + lift);
    const shear = -side * 0.12 * split;
    // Arc length stays fixed even at maximum curl.
    const point = (s: number) => {
      const a = (bend * s) / 180;
      const run = bend ? (180 * Math.sin(a)) / bend : s;
      const rise = bend ? (180 * (1 - Math.cos(a))) / bend : 0;
      return { x: side * (spread + 90 - run), y: y - rise * up };
    };

    const visible = layer === HALF - 1 || (t >= release && t < release + 0.26);
    if (!visible) {
      ctx.beginPath();
      for (const sign of [-1, 1]) {
        for (let j = 0; j <= 24; j++) {
          const p = point((sign < 0 ? j : 24 - j) * 7.5);
          const edge = sign * (j === 0 || j === 24 ? 52 : 60);
          ctx.lineTo(p.x + shear * edge, p.y + depth * edge);
        }
      }
      ctx.closePath();
      ctx.fillStyle = `hsl(220 15% ${74 + height * 0.38}%)`;
      ctx.fill();
      ctx.strokeStyle = 'rgba(38,44,68,.35)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
      continue;
    }

    const strips = bend ? 48 : 1;
    const width = 180 / strips;
    for (let j = 0; j < strips; j++) {
      const from = side < 0 ? j * width : 180 - j * width;
      const a = point(from);
      const b = point(from - side * width);
      ctx.save();
      ctx.transform(
        (b.x - a.x) / width,
        (b.y - a.y) / width,
        shear,
        depth,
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
        width + (j + 1 < strips ? 0.6 : 0),
        120,
      );
      ctx.restore();
    }
  }
}

export default function LobbyShuffle() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useGSAP(
    () => {
      const ctx = canvas.current?.getContext('2d');
      if (!ctx) return;
      const back = cardTexture();
      const clock = { time: 0 };
      draw(ctx, back, 0);
      const media = gsap.matchMedia();
      media.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.fromTo(
          clock,
          { time: 0 },
          {
            time: DURATION,
            duration: DURATION,
            delay: 0.5,
            repeat: -1,
            repeatDelay: 2.5,
            ease: 'none',
            onUpdate: () => draw(ctx, back, clock.time),
          },
        );
        return () => draw(ctx, back, 0);
      });
      return () => media.revert();
    },
    { scope: canvas },
  );

  return (
    <canvas
      ref={canvas}
      width={960}
      height={520}
      className="block w-full"
      aria-hidden="true"
    />
  );
}
