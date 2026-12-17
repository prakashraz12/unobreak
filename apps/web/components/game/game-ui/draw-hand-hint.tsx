'use client';

import { useRef } from 'react';
import { useLottie } from '../../../hooks/use-lottie';

/**
 * Your gloved hand reaching up from your side of the table: it pinches the
 * top card of the draw deck and pulls it back toward you. Looped over the
 * deck while it's your turn to draw.
 *
 * The Lottie comp is 800×520 and was drawn reaching *down* from the upper
 * right, pinching with its fingertips at about (330, 430). It's turned
 * 180° so it comes from the player's side; that puts the fingertips at
 * (470, 90), i.e. (58.75%, 17.3%) of the box, and the outer box is shifted
 * so that point lands on the deck's centre, which the parent places at
 * (50%, var(--cw) * 0.75).
 */
const DrawHandHint = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  useLottie(containerRef, () => import('../../../assets/json/hand-only.json'), {
    loop: true,
    autoplay: true,
  });
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute left-1/2 top-[calc(var(--cw)*0.75)] z-20 aspect-800/520 w-[calc(var(--cw)*4)] -translate-x-[58.75%] -translate-y-[17.3%] drop-shadow-[0_4px_4px_rgba(0,0,0,0.35)]"
    >
      <div ref={containerRef} className="size-full rotate-180" />
    </div>
  );
};

export default DrawHandHint;
