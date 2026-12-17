'use client';

import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { useLottie } from '../../hooks/use-lottie';
import type { SkipHit } from '../../lib/skip-hit';

const FLIGHT_S = 0.55;

interface Point {
  x: number;
  y: number;
}

interface Flight {
  id: string;
  from: Point;
  to: Point;
}

/** Centre of a player's avatar, relative to `root`, found by data-player-id. */
const avatarCentre = (root: HTMLElement, playerId: string): Point | null => {
  const tile = root.parentElement?.querySelector<HTMLElement>(
    `[data-player-id="${CSS.escape(playerId)}"]`,
  );
  // The tile's first child is the avatar frame; fall back to the tile.
  const el = (tile?.firstElementChild as HTMLElement | null) ?? tile;
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const o = root.getBoundingClientRect();
  return { x: r.left + r.width / 2 - o.left, y: r.top + r.height / 2 - o.top };
};

/** The red "SKIP!" splat, played once over the hit player's avatar. */
const Splat = ({ at, onDone }: { at: Point; onDone: () => void }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  useLottie(
    containerRef,
    () => import('../../assets/json/tomato-skip-splat.json'),
    { autoplay: true, onComplete: onDone },
  );
  return (
    <div
      ref={containerRef}
      className="absolute aspect-square w-[clamp(150px,20vw,240px)] -translate-x-1/2 -translate-y-1/2"
      style={{ left: at.x, top: at.y }}
    />
  );
};

const Tomato = () => (
  <svg viewBox="0 0 40 40" className="size-[clamp(26px,3.5vw,42px)]">
    <circle
      cx="20"
      cy="22"
      r="16"
      fill="#e8321e"
      stroke="#8f1a0a"
      strokeWidth="2.5"
    />
    <ellipse cx="14" cy="16" rx="5" ry="3" fill="#ff8a6a" opacity="0.8" />
    <path
      d="M20,7 L16,3 M20,7 L25,3 M20,7 L13,9 M20,7 L27,9"
      stroke="#2e8b2e"
      strokeWidth="3"
      strokeLinecap="round"
    />
  </svg>
);

/** One tomato: arcs from the thrower to the target, then splats. */
const Throw = ({
  flight,
  reducedMotion,
  onDone,
}: {
  flight: Flight;
  reducedMotion: boolean;
  onDone: () => void;
}) => {
  const [landed, setLanded] = useState(reducedMotion);
  const { from, to } = flight;
  // Lift the arc's peak above the higher of the two ends.
  const peakY = Math.min(from.y, to.y) - 120;
  return landed ? (
    <Splat at={to} onDone={onDone} />
  ) : (
    <motion.div
      className="absolute -translate-x-1/2 -translate-y-1/2"
      initial={{ left: from.x, top: from.y, rotate: 0, scale: 0.8 }}
      animate={{
        left: [from.x, (from.x + to.x) / 2, to.x],
        top: [from.y, peakY, to.y],
        rotate: 540,
        scale: [0.8, 1.3, 1],
      }}
      transition={{ duration: FLIGHT_S, ease: 'easeIn' }}
      onAnimationComplete={() => setLanded(true)}
    >
      <Tomato />
    </motion.div>
  );
};

/**
 * Bump `hit` to throw: a tomato flies from the Skip player's tile to each
 * skipped player's tile and splats there. Tiles are found by their
 * `data-player-id`, so this overlay must share a parent with them.
 */
const TomatoThrow = ({ hit }: { hit: SkipHit | null | undefined }) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion() ?? false;
  const [flights, setFlights] = useState<Flight[]>([]);

  const hitKey = hit?.key;
  useEffect(() => {
    const root = rootRef.current;
    if (!hit || !root) return;
    const from = avatarCentre(root, hit.fromId);
    const next = hit.targetIds.flatMap((targetId) => {
      const to = avatarCentre(root, targetId);
      return to ? [{ id: `${hit.key}-${targetId}`, from: from ?? to, to }] : [];
    });
    setFlights((f) => [...f, ...next]);
    // Only a new hit (new key) should throw.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hitKey]);

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-40"
    >
      {flights.map((flight) => (
        <Throw
          key={flight.id}
          flight={flight}
          reducedMotion={reducedMotion}
          onDone={() => setFlights((f) => f.filter((x) => x.id !== flight.id))}
        />
      ))}
    </div>
  );
};

export default TomatoThrow;
