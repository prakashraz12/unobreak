'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Color } from '@repo/game-engine';
import BackButton from '@repo/ui/back-button';
import WinterWorld from '../floors/winter-world';
import TurnRing from '../game/game-ui/turn-ring';
import LandscapeGuard from '../game/landscape-guard';
import FullScreenLoader from '../full-screen-loader';
import CardBase, { CARD_COLORS } from '../cards/card-base';
import { AVATARS } from '../avatars/presets';
import { PlayerTile, SideFan, TopFan } from '../game/table-ui';
import { toCardBaseProps } from '../../lib/engine-card';
import { KitButton, STROKE_TEXT, Tag } from '../ui/game-kit';
import useSpectate, { type SpectatorPayload } from './use-spectate';

type Seat = SpectatorPayload['seats'][number];

/** Fixed positions around the table, in seat order (2–4 players). */
const LAYOUTS: Record<number, ('bottom' | 'left' | 'top' | 'right')[]> = {
  2: ['bottom', 'top'],
  3: ['bottom', 'left', 'right'],
  4: ['bottom', 'left', 'top', 'right'],
};

const POSITION = {
  bottom: {
    tile: 'bottom-[4%] left-[44%]',
    fan: 'bottom-[22%] left-1/2 -translate-x-1/2',
  },
  top: {
    tile: 'left-[39%] top-[clamp(25px,3.6vw,44px)]',
    fan: 'left-[50%] top-[10%]',
  },
  left: { tile: 'left-[5%] top-[38%]', fan: 'left-[20%] top-[40%]' },
  right: { tile: 'right-[5%] top-[38%]', fan: 'right-[20%] top-[40%]' },
} as const;

/** Bots get stable avatars by seat so they don't reshuffle between pushes. */
const identity = (seat: Seat, index: number) =>
  seat.human
    ? {
        name: seat.human.name,
        avatar:
          AVATARS.find((a) => a.id === seat.human!.avatarId) ?? AVATARS[0]!,
        image: seat.human.image,
      }
    : {
        name: AVATARS[(index + 3) % AVATARS.length]!.name,
        avatar: AVATARS[(index + 3) % AVATARS.length]!,
        image: null,
      };

const SpectatorScreen = ({ sessionId }: { sessionId: number }) => {
  const router = useRouter();
  const { payload, error, clockOffset } = useSpectate(sessionId);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(id);
  }, []);

  if (error) {
    return (
      <div className="relative flex h-dvh w-full flex-col items-center justify-center gap-4 overflow-hidden">
        <WinterWorld />
        <p
          className={`relative z-10 text-2xl [-webkit-text-stroke:4px_#6b2f00] ${STROKE_TEXT}`}
        >
          {error}
        </p>
        <KitButton
          variant="gold"
          className="relative z-10"
          onClick={() => router.push('/menu')}
        >
          Back to menu
        </KitButton>
      </div>
    );
  }
  if (!payload) return <FullScreenLoader />;

  const layout = LAYOUTS[payload.seats.length] ?? LAYOUTS[4]!;
  const turnLeft =
    payload.turnEndsAt === null || payload.turnTimeLimit === null
      ? null
      : Math.max(0, payload.turnEndsAt + clockOffset - now);
  const limitMs = (payload.turnTimeLimit ?? 0) * 1000;
  const finished = payload.status === 'finished';
  const winner = payload.seats.findIndex(
    (s) => s.playerId === payload.winnerId,
  );

  return (
    <LandscapeGuard>
      <div className="relative h-dvh w-full select-none overflow-hidden">
        <WinterWorld />
        <div className="absolute inset-0 z-10">
          <BackButton
            onClick={() => router.push('/menu')}
            className="absolute left-[3%] top-[3%]"
          />
          <div className="absolute left-1/2 top-[3%] z-20 -translate-x-1/2">
            <Tag>Spectating</Tag>
          </div>

          {payload.seats.map((seat, i) => {
            const pos = POSITION[layout[i] ?? 'top'];
            const who = identity(seat, i);
            const active =
              !finished && seat.playerId === payload.currentPlayerId;
            return (
              <div key={seat.playerId}>
                <PlayerTile
                  name={who.name}
                  avatar={who.avatar}
                  image={who.image}
                  active={active}
                  timer={
                    active && turnLeft !== null && limitMs > 0
                      ? {
                          fraction: Math.min(1, turnLeft / limitMs),
                          seconds: Math.ceil(
                            Math.min(turnLeft, limitMs) / 1000,
                          ),
                        }
                      : null
                  }
                  className={`absolute z-10 ${pos.tile}`}
                />
                <div className={`absolute ${pos.fan}`}>
                  {layout[i] === 'left' || layout[i] === 'right' ? (
                    <SideFan
                      count={seat.cardCount}
                      side={layout[i] as 'left' | 'right'}
                    />
                  ) : (
                    <TopFan count={seat.cardCount} />
                  )}
                </div>
              </div>
            );
          })}

          <div className="absolute left-1/2 top-[48%] flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-3 [--cw:clamp(60px,8vw,104px)]">
            {payload.discardTop && (
              <div className="relative">
                <TurnRing
                  direction={payload.direction}
                  color={CARD_COLORS[payload.currentColor as Color] ?? '#fff'}
                />
                <CardBase
                  {...toCardBaseProps(payload.discardTop)}
                  className="relative block w-(--cw)!"
                />
              </div>
            )}
            <span className="relative text-xs font-black uppercase tracking-wide text-white/80 drop-shadow-[0_2px_0_rgba(0,0,0,0.5)]">
              {payload.drawPileCount} in deck ·{' '}
              {payload.direction === 1 ? 'clockwise' : 'counter-clockwise'}
            </span>
          </div>

          {finished && (
            <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-4 bg-[rgba(4,14,34,0.7)]">
              <p
                className={`text-4xl [-webkit-text-stroke:5px_#6b2f00] ${STROKE_TEXT}`}
              >
                {winner === -1
                  ? 'Game over'
                  : `${identity(payload.seats[winner]!, winner).name} wins!`}
              </p>
              <KitButton
                variant="green"
                size="md"
                onClick={() => router.push('/menu')}
              >
                Back to menu
              </KitButton>
            </div>
          )}
        </div>
      </div>
    </LandscapeGuard>
  );
};

export default SpectatorScreen;
