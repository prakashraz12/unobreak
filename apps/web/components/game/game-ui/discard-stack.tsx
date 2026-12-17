'use client';

import { useLayoutEffect, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import gsap from 'gsap';
import type { Card as EngineCard } from '@repo/game-engine';
import { toCardBaseProps } from '../../../lib/engine-card';
import CardBase from '../../cards/card-base';

export interface ThrowOrigin {
  x: number;
  y: number;
  width?: number;
  seat?: string;
  rotation?: number;
  pitch?: number;
  yaw?: number;
}

const MAX_VISIBLE = 14;

const unit = (seed: number) => {
  let t = seed + 0x6d2b79f5;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const hashId = (id: string) => {
  let h = 2166136261;
  for (const ch of id) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};

export const scatterFor = (id: string) => {
  const h = hashId(id);
  return {
    rot: (unit(h) - 0.5) * 72,
    dx: (unit(h ^ 0x9e3779b9) - 0.5) * 0.52,
    dy: (unit(h ^ 0x85ebca6b) - 0.5) * 0.34,
  };
};

const ThrownCard = ({
  card,
  origin,
  zIndex,
  onSlam,
}: {
  card: EngineCard;
  origin: ThrowOrigin;
  zIndex: number;
  onSlam?: () => void;
}) => {
  const reducedMotion = useReducedMotion();
  const s = scatterFor(card.id);
  const ref = useRef<HTMLDivElement>(null);
  const liftRef = useRef<HTMLDivElement>(null);
  const shadowRef = useRef<HTMLDivElement>(null);
  // Recycling the pile keeps its top card mounted. Only launch it once.
  const launch = useRef(origin).current;

  useLayoutEffect(() => {
    const el = ref.current;
    const lift = liftRef.current;
    if (!el || !lift || !el.offsetWidth) return;
    const landing = { rotationZ: s.rot, rotationX: 26, scale: 1, x: 0, y: 0 };
    if (reducedMotion) {
      gsap.set(el, landing);
      return;
    }

    // Both endpoints are in screen space. Tilt only the card, so a swipe
    // starts exactly at release even on the near edge of the table.
    const width = el.offsetWidth;
    let x = launch.x - s.dx * width;
    let y = launch.y - s.dy * width;
    let scale = launch.width ? launch.width / width : 0.8;
    let rotation = 0;
    if (launch.seat) {
      const source = el
        .closest('[data-game-table]')
        ?.querySelector(
          launch.seat === 'deck'
            ? '[data-draw-deck]'
            : `[data-deal-seat="${launch.seat}"]`,
        );
      const slots = source?.querySelectorAll<HTMLElement>('[data-deal-slot]');
      const slot = slots?.[Math.floor(slots.length / 2)];
      const from = (slot ?? source)?.getBoundingClientRect();
      if (from && from.width > 0) {
        const to = el.parentElement!.getBoundingClientRect();
        x = from.left + from.width / 2 - to.left - to.width / 2;
        y = from.top + from.height / 2 - to.top - to.height / 2;
        scale = slot
          ? (slot.offsetWidth * Number(slot.dataset.scale ?? 1)) / width
          : from.width / width;
        rotation = Number(slot?.dataset.rotZ ?? -18);
      }
    }

    const shadow = shadowRef.current;
    if (onSlam && shadow) {
      const rise = Math.min(width * 1.05, window.innerHeight * 0.135);
      const side = x < 0 ? -1 : 1;
      const glow = 'drop-shadow(0 0 17px #ffb000) drop-shadow(0 0 5px #fff6b3)';
      const clear =
        'drop-shadow(0 0 0px #ffb00000) drop-shadow(0 0 0px #fff6b300)';
      const timeline = gsap.timeline();
      timeline
        .set(el, {
          immediateRender: true,
          x,
          y,
          scale,
          rotationZ: launch.rotation ?? rotation,
          rotationX: launch.pitch ?? 0,
          rotationY: launch.yaw ?? 0,
          transformPerspective: 650,
        })
        .to(el, {
          x: x * 0.91,
          y: y - Math.min(width * 0.27, Math.max(0, y + rise)),
          scale: scale * 1.06,
          rotationZ: side * 7,
          rotationY: 0,
          rotationX: -5,
          duration: 0.25,
          ease: 'sine.inOut',
        })
        .to(el, {
          x: -side * width * 0.13,
          y: -rise,
          scale: 1.4,
          rotationZ: -side * 11,
          rotationX: -12,
          duration: 0.57,
          ease: 'power2.inOut',
        })
        .addLabel('hold')
        .to(el, {
          x: 0,
          y: -rise * 1.12,
          scale: 1.47,
          rotationZ: -side * 5,
          rotationX: -7,
          duration: 0.43,
          ease: 'sine.inOut',
        })
        .addLabel('strike')
        .to(el, { ...landing, duration: 0.24, ease: 'power3.in' })
        .addLabel('impact')
        .call(onSlam)
        .to(el, {
          y: -6,
          rotationX: 20,
          duration: 0.09,
          repeat: 1,
          yoyo: true,
          ease: 'power1.out',
        })
        .fromTo(
          lift,
          { filter: clear },
          { filter: glow, duration: 0.75, ease: 'sine.in' },
          'hold-=0.32',
        )
        .to(
          lift,
          { filter: clear, duration: 0.32, clearProps: 'filter' },
          'impact',
        )
        .fromTo(
          shadow,
          { opacity: 0, scale: 0.55 },
          { opacity: 0.24, scale: 1.25, duration: 0.57 },
          0.25,
        )
        .to(
          shadow,
          { opacity: 0.55, scale: 0.86, duration: 0.24, ease: 'power3.in' },
          'strike',
        )
        .to(shadow, { opacity: 0, duration: 0.28 }, 'impact');
      return () => {
        timeline.revert();
      };
    }

    const distance = Math.hypot(x, y);
    const duration = Math.min(0.48, 0.24 + distance / 1800);
    const arc = Math.min(44, distance * 0.09);
    const timeline = gsap.timeline();
    timeline
      .fromTo(
        el,
        { x, y, scale, rotationZ: rotation, rotationX: 0 },
        { ...landing, duration, ease: 'power1.out' },
        0,
      )
      .fromTo(
        lift,
        { y: 0 },
        {
          y: -arc,
          duration: duration / 2,
          ease: 'sine.inOut',
          repeat: 1,
          yoyo: true,
        },
        0,
      );

    return () => {
      timeline.revert();
    };
  }, [reducedMotion, launch, s.dx, s.dy, s.rot, onSlam]);

  return (
    <motion.div
      exit={{ opacity: 0, transition: { duration: 0.15 } }}
      className="absolute"
      style={{
        left: `calc(var(--cw) * ${s.dx - 0.5})`,
        top: `calc(var(--cw) * ${s.dy - 0.75})`,
        zIndex,
      }}
    >
      {onSlam && !reducedMotion && (
        <div
          ref={shadowRef}
          aria-hidden="true"
          className="absolute inset-x-0 top-1/4 h-1/2 rounded-[50%] bg-black opacity-0 blur-md"
        />
      )}
      <div ref={liftRef}>
        <div ref={ref} className="will-change-transform">
          <CardBase
            {...toCardBaseProps(card)}
            flat
            className="block w-(--cw)!"
          />
        </div>
      </div>
    </motion.div>
  );
};

interface DiscardStackProps {
  pile: EngineCard[];
  onSlam?: () => void;

  origins: ReadonlyMap<string, ThrowOrigin>;
}

const DiscardStack = ({ pile, origins, onSlam }: DiscardStackProps) => {
  const visible = pile.slice(-MAX_VISIBLE);

  return (
    <div className="absolute left-1/2 top-1/2 size-0">
      <AnimatePresence>
        {visible.map((card, i) => (
          <ThrownCard
            key={card.id}
            card={card}
            origin={origins.get(card.id) ?? { x: 0, y: -300 }}
            zIndex={i}
            onSlam={i === visible.length - 1 ? onSlam : undefined}
          />
        ))}
      </AnimatePresence>
    </div>
  );
};

export default DiscardStack;
