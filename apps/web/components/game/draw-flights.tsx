'use client';

import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import type { Card as EngineCard, GameEvent } from '@repo/game-engine';
import { playSound } from '../../assets/export';
import { toCardBaseProps } from '../../lib/engine-card';
import CardBase from '../cards/card-base';
import RiffleDeck, { DEAL_POSE, SHUFFLE_S } from './game-ui/riffle-deck';

gsap.registerPlugin(useGSAP);

export type Seat = 'you' | 'left' | 'top' | 'right';
const OPPONENT_SEATS = (count: number): Seat[] =>
  count === 1
    ? ['top']
    : count === 2
      ? ['left', 'right']
      : ['left', 'top', 'right'];

const DECK_POS = { x: 0.33, y: 0.16 } as const;

const DEAL_ORIGIN = { x: 0.5, y: 0.48 } as const;

// Keep the riffle and 28 flights inside the server's 10s opening grace.
const DEAL_STAGGER_S = 0.17;
const DEAL_LAUNCH = { scale: 1.45, ...DEAL_POSE, at: 0.08 } as const;

const FLY_S = 0.62;

const DRAW_STAGGER_S = 0.2;

const DECK_LAUNCH = { scale: 1, rotX: 38, rotZ: -18, at: 0 } as const;
const TARGET: Record<Seat, { x: number; y: number; scale: number }> = {
  you: { x: 0.5, y: 0.88, scale: 1.7 },
  left: { x: 0.25, y: 0.29, scale: 0.85 },
  top: { x: 0.53, y: 0.14, scale: 0.7 },
  right: { x: 0.75, y: 0.29, scale: 0.85 },
};

interface FlightTarget {
  x: number;
  y: number;
  scale: number;
}

const handSlotTarget = (slot: number, handSize: number): FlightTarget => {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const cw = Math.min(Math.max(76, vw * 0.11), 150);
  const overlap = handSize > 12 ? 0.72 : handSize > 8 ? 0.6 : 0.45;
  const width = cw * (1 + (handSize - 1) * (1 - overlap));
  const flightCw = Math.min(Math.max(44, vw * 0.06), 80);
  return {
    x: (vw / 2 - width / 2 + slot * cw * (1 - overlap) + cw / 2) / vw,

    y: (vh - 0.22 * 1.5 * cw) / vh,
    scale: cw / flightCw,
  };
};

interface Flight {
  id: string;
  seat: Seat;

  card: EngineCard | null;

  index: number;

  stagger: number;

  target?: FlightTarget;

  origin?: { x: number; y: number };

  slot: number;

  launch: {
    scale: number;
    rotX: number;
    rotY?: number;
    rotZ: number;
    at: number;
  };

  opening: boolean;
  exchange?: boolean;
}

const flightCw = () => Math.min(Math.max(44, window.innerWidth * 0.06), 80);

const measureSlot = (seat: Seat, slot: number) => {
  const root = document.querySelector(`[data-deal-seat="${seat}"]`);
  const cards = root?.querySelectorAll<HTMLElement>('[data-deal-slot]');
  const el = cards?.[Math.min(slot, cards.length - 1)];
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return {
    x: (r.left + r.width / 2) / window.innerWidth,
    y: (r.top + r.height / 2) / window.innerHeight,
    scale: (el.offsetWidth * Number(el.dataset.scale ?? 1)) / flightCw(),
    rotX: Number(el.dataset.rotX ?? 0),
    rotZ: Number(el.dataset.rotZ ?? 0),
    rotY: Number(el.dataset.rotY ?? 0),
  };
};

// Draw a card in the table's coordinate system. The browser can keep the
// flight moving even when a turn update or a hand reflow occupies React.
const PulledCard = ({
  flight,
  onDone,
}: {
  flight: Flight;
  onDone: (flight: Flight) => void;
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useLayoutEffect(() => {
    const card = ref.current;
    const table = card?.closest('[data-game-table]');
    const deck = table?.querySelector('[data-draw-deck]');
    if (!card || !table || !deck) {
      doneRef.current(flight);
      return;
    }
    const start = deck.getBoundingClientRect();
    const bounds = table.getBoundingClientRect();
    const slots = table.querySelectorAll<HTMLElement>(
      `[data-deal-seat="${flight.seat}"] [data-deal-slot]`,
    );
    const slot = slots[Math.min(flight.slot, slots.length - 1)];
    const target = slot?.getBoundingClientRect();
    const fallback = flight.target ?? TARGET[flight.seat];
    const x0 = start.left + start.width / 2 - bounds.left;
    const y0 = start.top + start.height / 2 - bounds.top;
    const dx =
      (target
        ? target.left + target.width / 2 - bounds.left
        : fallback.x * bounds.width) - x0;
    const dy =
      (target
        ? target.top + target.height / 2 - bounds.top
        : fallback.y * bounds.height) - y0;
    const scale = slot
      ? (slot.offsetWidth * Number(slot.dataset.scale ?? 1)) / card.offsetWidth
      : fallback.scale;
    const pitch = Number(slot?.dataset.rotX ?? 0);
    const yaw = Number(slot?.dataset.rotY ?? 0);
    const angle = Number(slot?.dataset.rotZ ?? 0);
    const side = flight.seat === 'left' ? -1 : 1;
    const sweep = side * Math.min(Math.abs(dy) * 0.23, bounds.width * 0.1);
    const rise = Math.max(
      0,
      Math.min(
        Math.hypot(dx, dy) * 0.22,
        bounds.height * 0.12,
        y0 - card.offsetWidth * 0.8,
      ),
    );
    const frames = Array.from({ length: 33 }, (_, i) => {
      const t = i / 32;
      const arc = 4 * t * (1 - t);
      const x = x0 + dx * t + sweep * arc;
      const y = y0 + dy * t - rise * arc;
      const size = 1 + (scale - 1) * t + 0.24 * arc;
      const bank = flight.launch.rotZ * (1 - t) + angle * t + side * 14 * arc;
      const turn = Math.min(1, Math.max(0, (t - 0.26) / 0.42));
      const roll = flight.card
        ? 180 * turn * turn * (3 - 2 * turn)
        : yaw * t + side * 28 * arc;
      return {
        transform: `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%) scale(${size}) perspective(${400 + 120 * t}px) rotateX(${flight.launch.rotX * (1 - t)}deg) rotateZ(${bank}deg) rotateX(${pitch * t}deg) rotateY(${roll}deg)`,
      };
    });
    const animation = card.animate(frames, {
      duration: flight.card ? 800 : 590,
      delay: flight.index * flight.stagger * 1000,
      easing: 'cubic-bezier(.25,.08,.32,1)',
      fill: 'both',
    });
    animation.id = 'draw-preview';
    animation.onfinish = () => doneRef.current(flight);
    return () => {
      animation.onfinish = null;
      animation.cancel();
    };
  }, [flight]);

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none absolute left-0 top-0 z-50 w-[clamp(44px,6vw,80px)]"
      style={{ transformStyle: 'preserve-3d' }}
    >
      <div style={{ backfaceVisibility: 'hidden' }}>
        <CardBase
          color={null}
          value={0}
          faceDown
          flat
          className="block w-full!"
        />
      </div>
      {flight.card && (
        <div
          className="absolute inset-0"
          style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}
        >
          <CardBase
            {...toCardBaseProps(flight.card)}
            flat
            className="block w-full!"
          />
        </div>
      )}
    </div>
  );
};

const FlightCard = ({
  flight,
  onStarted,
  onFirstLaunch,
  onDone,
}: {
  flight: Flight;
  onStarted: (flight: Flight) => void;
  onFirstLaunch: () => void;
  onDone: (flight: Flight) => void;
}) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const flipRef = useRef<HTMLDivElement>(null);
  const liftRef = useRef<HTMLDivElement>(null);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useGSAP(
    (_context, contextSafe) => {
      const el = rootRef.current;
      const flip = flipRef.current;
      const lift = liftRef.current;
      if (!el || !flip || !lift) return;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const origin = flight.origin ?? DECK_POS;
      const { launch } = flight;

      // A hand leaving the player starts face up and turns away in flight.
      const faceUpAtStart =
        flight.exchange && flight.seat !== 'you' && flight.card;

      gsap.set(el, {
        xPercent: -50,
        yPercent: -50,
        x: 0,
        y: 0,
        scale: launch.scale,
        autoAlpha: flight.exchange ? 1 : 0,
      });
      gsap.set(flip, {
        rotationX: launch.rotX,
        rotationY: faceUpAtStart ? 180 : (launch.rotY ?? 0),
        rotationZ: launch.rotZ,
        transformPerspective: flight.opening ? 0 : 700,
      });
      gsap.set(lift, { y: 0, scale: 1 });

      gsap
        .timeline({
          delay:
            (flight.opening ? SHUFFLE_S : 0) + flight.index * flight.stagger,
          onStart: () => onStarted(flight),
        })
        .add(
          contextSafe!(() => {
            const fallback = flight.target ?? TARGET[flight.seat];
            const end = measureSlot(flight.seat, flight.slot) ?? {
              ...fallback,
              rotX: 0,
              rotZ: 0,
              rotY: 0,
            };
            toss((end.x - origin.x) * vw, (end.y - origin.y) * vh, end);
          }),
          launch.at,
        );

      function toss(
        dx: number,
        dy: number,
        end: FlightTarget & { rotX: number; rotZ: number; rotY: number },
      ) {
        if (!el || !flip || !lift) return;
        const D = flight.exchange ? 0.46 : FLY_S;
        const hop = Math.min(Math.hypot(dx, dy) * 0.12, vh * 0.05);
        gsap
          .timeline({
            onStart: () => {
              if (flight.opening && flight.index === 0) onFirstLaunch();
            },
            onComplete: () => doneRef.current(flight),
          })
          .set(el, { autoAlpha: 1 })
          .addLabel('fly')
          .to(
            el,
            {
              x: dx,
              y: dy,
              scale: end.scale,
              duration: D,
              ease: flight.opening ? 'sine.inOut' : 'power1.inOut',
            },
            'fly',
          )
          .to(
            lift,
            {
              // Opposite hands pass on opposite sides of the discard pile.
              x: flight.exchange ? -dy * 0.16 : 0,
              y: flight.exchange ? dx * 0.16 : -hop,
              scale: 1.06,
              duration: D / 2,
              ease: 'sine.inOut',
            },
            'fly',
          )
          .to(
            lift,
            {
              x: 0,
              y: 0,
              scale: 1,
              duration: D / 2,
              ease: 'sine.inOut',
            },
            `fly+=${D / 2}`,
          )
          .to(
            flip,
            {
              rotationX: end.rotX,
              rotationY: (flight.seat === 'you' ? 180 : 0) + end.rotY,
              rotationZ: end.rotZ,
              duration: D,
              ease: 'power1.inOut',
            },
            'fly',
          );
      }
    },
    { scope: rootRef },
  );

  const cardClass = 'block w-(--cw)!';

  return (
    <div
      ref={rootRef}
      className="pointer-events-none absolute z-40 [--cw:clamp(44px,6vw,80px)]"
      style={{
        left: `${(flight.origin ?? DECK_POS).x * 100}%`,
        top: `${(flight.origin ?? DECK_POS).y * 100}%`,
        width: 'var(--cw)',
        visibility: 'hidden',
      }}
    >
      <div ref={liftRef}>
        <div
          ref={flipRef}
          className="relative"
          style={{ transformStyle: 'preserve-3d' }}
        >
          <div style={{ backfaceVisibility: 'hidden' }}>
            <CardBase
              color={null}
              value={0}
              faceDown
              flat
              className={cardClass}
            />
          </div>
          <div
            className="absolute inset-0"
            style={{
              backfaceVisibility: 'hidden',
              transform: 'rotateY(180deg)',
            }}
          >
            {flight.card ? (
              <CardBase
                {...toCardBaseProps(flight.card)}
                flat
                className={cardClass}
              />
            ) : (
              <CardBase
                color={null}
                value={0}
                faceDown
                flat
                className={cardClass}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

interface DrawFlightsProps {
  hand: EngineCard[];
  opponents: ReadonlyArray<{ id: string; cardCount: number }>;

  dealing: boolean;
  gameKey: number;
  humanId: string;
  swap?: Extract<GameEvent, { type: 'handsSwapped' }>;
  discardId?: string;
  onFirstLaunch: () => void;
  muted: boolean;

  onDealStart?: (seat: Seat) => void;

  onDealt?: (seat: Seat) => void;

  onDrawStart?: (seat: Seat) => void;

  onDrawLanded?: (seat: Seat) => void;
}

const DrawFlights = ({
  hand,
  opponents,
  dealing,
  gameKey,
  humanId,
  swap,
  discardId,
  onFirstLaunch,
  muted,
  onDealStart,
  onDealt,
  onDrawStart,
  onDrawLanded,
}: DrawFlightsProps) => {
  const reducedMotion = useReducedMotion();
  const [flights, setFlights] = useState<Flight[]>([]);

  const prevRef = useRef<{
    hand: readonly EngineCard[];
    counts: ReadonlyMap<string, number>;
    gameKey: number;
    discardId?: string;
  } | null>(null);

  const remove = useCallback(
    (flight: Flight) => {
      setFlights((f) => f.filter((x) => x.id !== flight.id));
      if (flight.opening) onDealt?.(flight.seat);
      else onDrawLanded?.(flight.seat);
    },
    [onDealt, onDrawLanded],
  );

  const onStarted = useCallback(
    (flight: Flight) => {
      if (flight.opening) onDealStart?.(flight.seat);
    },
    [onDealStart],
  );

  useLayoutEffect(() => {
    const prev = prevRef.current;
    prevRef.current = {
      hand,
      counts: new Map(opponents.map((o) => [o.id, o.cardCount])),
      gameKey,
      discardId,
    };
    if (reducedMotion) return;

    if (!prev || prev.gameKey !== gameKey) {
      const seats: { seat: Seat; cards: (EngineCard | null)[] }[] = [
        { seat: 'you', cards: hand },
        ...opponents.map((o, i) => ({
          seat: OPPONENT_SEATS(opponents.length)[i]!,
          cards: Array<EngineCard | null>(o.cardCount).fill(null),
        })),
      ];
      const rounds = Math.max(...seats.map((s) => s.cards.length));
      const deal: Flight[] = [];
      for (let r = 0; r < rounds; r++) {
        for (const { seat, cards } of seats) {
          const card = cards[r];
          if (card !== undefined) {
            const target =
              seat === 'you' ? handSlotTarget(r, r + 1) : TARGET[seat];

            deal.push({
              id: `deal-${gameKey}-${seat}-${r}`,
              seat,
              card,
              index: deal.length,
              stagger: DEAL_STAGGER_S,
              target,
              slot: r,

              origin: DEAL_ORIGIN,
              launch: DEAL_LAUNCH,
              opening: true,
            });
          }
        }
      }
      setFlights(deal);
      return;
    }

    const next: Flight[] = [];

    // A 7 can exchange two hands of identical size. Use the server event
    // instead of inferring a draw from the change in each player's count.
    if (swap && discardId !== prev.discardId) {
      const seats = OPPONENT_SEATS(opponents.length);
      const players = [
        { id: humanId, seat: 'you' as const, cardCount: hand.length },
        ...opponents.map((o, i) => ({ ...o, seat: seats[i]! })),
      ];
      const from = players.find((p) => p.id === swap.playerId);
      const to = players.find((p) => p.id === swap.targetId);
      if (from && to) {
        // The DOM already holds the incoming hand. Preserve the original
        // spacing and leave a gap for the seven on its way to the pile.
        const outgoing = prev.hand
          .map((card, slot) => ({ card, slot }))
          .filter(({ card }) => card.id !== discardId);
        for (const [source, destination] of [
          [from, to],
          [to, from],
        ] as const) {
          const { seat, cardCount } = destination;
          for (let i = 0; i < cardCount; i++) {
            const sent = source.seat === 'you' ? outgoing[i] : undefined;
            const start = sent
              ? {
                  ...handSlotTarget(sent.slot, prev.hand.length),
                  rotX: 0,
                  rotZ: 0,
                  rotY: 0,
                }
              : measureSlot(source.seat, i);
            next.push({
              id: `swap-${discardId}-${seat}-${i}`,
              seat,
              card: seat === 'you' ? hand[i]! : (sent?.card ?? null),
              index: i,
              slot: i,
              stagger: Math.min(0.03, 0.18 / cardCount),
              origin: start ?? TARGET[source.seat],
              launch: {
                scale: start?.scale ?? TARGET[source.seat].scale,
                rotX: start?.rotX ?? 0,
                rotY: start?.rotY,
                rotZ: start?.rotZ ?? 0,
                at: 0.13,
              },
              opening: false,
              exchange: true,
            });
          }
        }
        next.forEach((f) => onDrawStart?.(f.seat));
        setFlights((f) => [...f, ...next]);
        return;
      }
    }

    const previousIds = new Set(prev.hand.map((card) => card.id));
    const added = hand.filter((c) => !previousIds.has(c.id));
    added.forEach((card, i) => {
      const slot = hand.length - added.length + i;
      next.push({
        id: `draw-you-${card.id}`,
        seat: 'you',
        card,
        index: i,
        stagger: DRAW_STAGGER_S,
        target: handSlotTarget(slot, hand.length),
        slot,
        launch: DECK_LAUNCH,
        opening: false,
      });
    });
    opponents.forEach((o, i) => {
      const gained = o.cardCount - (prev.counts.get(o.id) ?? o.cardCount);
      for (let k = 0; k < gained; k++) {
        next.push({
          id: `draw-${o.id}-${o.cardCount}-${k}`,
          seat: OPPONENT_SEATS(opponents.length)[i]!,
          card: null,
          index: added.length + k,
          stagger: DRAW_STAGGER_S,
          slot: o.cardCount - gained + k,
          launch: DECK_LAUNCH,
          opening: false,
        });
      }
    });
    if (next.length) {
      next.forEach((f) => onDrawStart?.(f.seat));
      setFlights((f) => [...f, ...next]);
      if (!muted) playSound('cardPull');
    }
  }, [
    hand,
    opponents,
    gameKey,
    muted,
    reducedMotion,
    swap,
    discardId,
    humanId,
  ]);

  // If the opening times out in a background tab, retire its unfinished
  // deck and flights before the next turn starts.
  const visibleFlights = dealing ? flights : flights.filter((f) => !f.opening);
  const lastDeal = visibleFlights.filter((flight) => flight.opening).at(-1);
  return (
    <>
      <AnimatePresence>
        {!reducedMotion && lastDeal && (
          <motion.div
            key={gameKey}
            className="pointer-events-none absolute z-30 [--cw:clamp(44px,6vw,80px)]"
            style={{
              left: `${DEAL_ORIGIN.x * 100}%`,
              top: `${DEAL_ORIGIN.y * 100}%`,
              x: '-50%',
              y: '-50%',
              width: `calc(var(--cw) * ${4 * DEAL_LAUNCH.scale})`,
            }}
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
          >
            <RiffleDeck
              returnAt={
                SHUFFLE_S + lastDeal.index * DEAL_STAGGER_S + DEAL_LAUNCH.at
              }
            />
          </motion.div>
        )}
      </AnimatePresence>
      {visibleFlights.map((flight) =>
        flight.opening || flight.exchange ? (
          <FlightCard
            key={flight.id}
            flight={flight}
            onStarted={onStarted}
            onFirstLaunch={onFirstLaunch}
            onDone={remove}
          />
        ) : (
          <PulledCard key={flight.id} flight={flight} onDone={remove} />
        ),
      )}
    </>
  );
};

export default DrawFlights;
