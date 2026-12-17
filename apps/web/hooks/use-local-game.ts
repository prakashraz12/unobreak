'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  applyAction,
  canPlayCard,
  chooseBotAction,
  classicRules,
  createGame,
  getPlayerView,
  validateAction,
  type Color,
  type GameAction,
  type GameEvent,
  type GameState,
} from '@repo/game-engine';
import { usePopUpToaster } from '../components/pop-up-toaster';
import type { AvatarConfig } from '../components/avatars/avatar';
import { skipHitFrom, type SkipHit } from '../lib/skip-hit';

export const BOT_IDS = ['bot-1', 'bot-2', 'bot-3'] as const;

const botDelayMs = (state: GameState) => {
  // A bot that just drew only has one new card to consider.
  if (state.drawnCardId !== null) return 800 + Math.random() * 600;
  if (Math.random() < 0.2) return 3000 + Math.random() * 1500;
  return 1250 + Math.random() * 1200;
};

export interface BotInfo {
  id: string;
  name: string;
  avatarId: number;

  image?: string | null;
}

const randomSeed = () => Math.floor(Math.random() * 2 ** 32);

const pick = <T>(items: readonly T[]): T =>
  items[Math.floor(Math.random() * items.length)]!;

/** What a bot says when someone else gets hit — and what the victim says. */
const TAUNTS = ['😂', '😂', 'Haha!', 'Too bad!', 'Oops!', 'Nice!'] as const;
const COMEBACKS = ['😡', 'Oh no!', '😮'] as const;
const TAUNT_CHANCE = 0.75;
const COMEBACK_CHANCE = 0.45;
const TAUNT_DELAY_MS = 650;
const COMEBACK_DELAY_MS = 1500;
/**
 * Banter is queued so bots never talk over each other: each line waits at
 * least this long after the previous one (a bubble stays up ~2.5s).
 */
const BANTER_GAP_MS = 2800;
/** A line that would wait longer than this is stale — drop it. */
const BANTER_MAX_WAIT_MS = 3500;

/**
 * Who got hit in one action: drew a penalty (2+ cards), got skipped, or was
 * fined for a missed UNO. The first victim is enough for one reaction.
 */
const victimOf = (events: readonly GameEvent[]): string | null => {
  for (const event of events) {
    if (event.type === 'cardsDrawn' && event.count >= 2) return event.playerId;
    if (event.type === 'turnSkipped') return event.playerId;
    if (event.type === 'unoPenalty') return event.playerId;
  }
  return null;
};

/** Three random opponents for a vs-computer table (never your own avatar). */
export const pickBotAvatars = (
  all: readonly AvatarConfig[],
  humanAvatarId: number,
): AvatarConfig[] =>
  all
    .filter((a) => a.id !== humanAvatarId)
    .map((a) => ({ a, r: Math.random() }))
    .sort((x, y) => x.r - y.r)
    .slice(0, BOT_IDS.length)
    .map(({ a }) => a);

const newGame = (humanId: string) =>
  createGame({
    playerIds: [humanId, ...BOT_IDS],
    rules: classicRules,
    seed: randomSeed(),
  });

const useLocalGame = (
  humanId: string,
  /** The opponents' avatars, in seat order (see pickBotAvatars). */
  botAvatars: readonly AvatarConfig[],
  paused = false,
) => {
  const { triggerToast } = usePopUpToaster();
  const [state, setState] = useState<GameState>(() => newGame(humanId));
  const [unoCalled, setUnoCalled] = useState(false);

  const [unoCall, setUnoCall] = useState<{
    playerId: string;
    key: number;
  } | null>(null);
  const [colorPick, setColorPick] = useState<{
    playerId: string;
    color: Color;
    key: number;
  } | null>(null);
  const [cardEffect, setCardEffect] = useState<{
    value: 'skip' | 'draw2' | 'wild4';
    key: number;
  } | null>(null);
  const [skipHit, setSkipHit] = useState<SkipHit | null>(null);

  const bots = useMemo<BotInfo[]>(
    () =>
      botAvatars
        .slice(0, BOT_IDS.length)
        .map((a, i) => ({ id: BOT_IDS[i]!, name: a.name, avatarId: a.id })),
    [botAvatars],
  );

  // Bot banter: when someone gets hit, another bot laughs at them, and a
  // bot victim sometimes answers back.
  const [chat, setChat] = useState<{
    playerId: string;
    text: string;
    key: number;
  } | null>(null);
  const banterTimers = useRef(new Set<ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const timers = banterTimers.current;
    return () => timers.forEach((id) => clearTimeout(id));
  }, []);
  /** Earliest time (ms) the next banter line may pop. */
  const banterFreeAt = useRef(0);
  const sayLater = useCallback(
    (playerId: string, text: string, delayMs: number) => {
      const now = Date.now();
      const at = Math.max(now + delayMs, banterFreeAt.current);
      if (at - now > BANTER_MAX_WAIT_MS) return;
      banterFreeAt.current = at + BANTER_GAP_MS;
      const id = setTimeout(() => {
        banterTimers.current.delete(id);
        setChat({ playerId, text, key: Date.now() });
      }, at - now);
      banterTimers.current.add(id);
    },
    [],
  );
  const banter = useCallback(
    (events: readonly GameEvent[]) => {
      const victim = victimOf(events);
      if (!victim) return;
      const laughers = BOT_IDS.filter((id) => id !== victim);
      if (Math.random() < TAUNT_CHANCE) {
        sayLater(pick(laughers), pick(TAUNTS), TAUNT_DELAY_MS);
      }
      if (victim !== humanId && Math.random() < COMEBACK_CHANCE) {
        sayLater(victim, pick(COMEBACKS), COMEBACK_DELAY_MS);
      }
    },
    [humanId, sayLater],
  );

  const nameOf = useCallback(
    (playerId: string) =>
      playerId === humanId
        ? 'You'
        : (bots.find((b) => b.id === playerId)?.name ?? playerId),
    [humanId, bots],
  );

  const announce = useCallback(
    (events: GameEvent[]) => {
      const hit = skipHitFrom(events);
      if (hit) setSkipHit(hit);
      banter(events);
      for (const event of events) {
        switch (event.type) {
          case 'cardPlayed': {
            const value = event.card.value;
            if (value === 'skip' || value === 'draw2' || value === 'wild4') {
              setCardEffect({ value, key: Date.now() });
            }
            if (event.chosenColor !== undefined) {
              const key = Date.now();
              setColorPick({
                playerId: event.playerId,
                color: event.chosenColor,
                key,
              });
              setTimeout(
                () => setColorPick((p) => (p?.key === key ? null : p)),
                1800,
              );
            }
            break;
          }
          case 'unoCalled':
            if (event.playerId !== humanId) {
              setUnoCall({ playerId: event.playerId, key: Date.now() });
            }
            break;
          case 'unoPenalty':
            triggerToast(
              event.playerId === humanId
                ? `You forgot to call UNO! +${event.count}`
                : `${nameOf(event.playerId)} forgot UNO! +${event.count}`,
              { type: 'info' },
            );
            break;
          case 'challengeResolved':
            break;
          case 'turnTimeout':
            break;
          case 'cardsDrawn':
            break;
        }
      }
    },
    [humanId, nameOf, triggerToast, banter],
  );

  const apply = useCallback(
    (action: GameAction) => {
      const result = applyAction(state, action);
      if (!result.ok) {
        triggerToast(result.error, { type: 'error' });
        return false;
      }
      setState(result.state);
      announce(result.events);
      return true;
    },
    [state, announce, triggerToast],
  );

  const currentPlayerId = state.players[state.currentPlayerIndex]?.id;
  const activeBot = bots.find((b) => b.id === currentPlayerId);
  useEffect(() => {
    if (state.status !== 'playing' || !activeBot || paused) return;
    const timeout = setTimeout(() => {
      const result = applyAction(state, chooseBotAction(state, activeBot.id));
      if (!result.ok) {
        console.error('Bot action failed:', result.error);
        return;
      }
      setState(result.state);
      announce(result.events);
    }, botDelayMs(state));
    return () => clearTimeout(timeout);
  }, [state, activeBot, announce, paused]);

  // Follow the same turn boundary as the local countdown. Drawing a card
  // without passing the turn shouldn't restart or repeat the reminder.
  useEffect(() => {
    if (paused || state.status !== 'playing' || currentPlayerId !== humanId)
      return;
    const reminder = setTimeout(
      () => {
        banterFreeAt.current = Date.now() + BANTER_GAP_MS;
        setChat({
          playerId: pick(BOT_IDS),
          text: 'Hurry up!',
          key: Date.now(),
        });
      },
      8000 + Math.random() * 2000,
    );
    return () => clearTimeout(reminder);
  }, [paused, state.status, currentPlayerId, humanId]);

  useEffect(() => {
    setUnoCalled(false);
  }, [state.currentPlayerIndex, state.discardPile.length]);

  const view = useMemo(() => getPlayerView(state, humanId), [state, humanId]);
  const isYourTurn = view.isYourTurn;

  const playableCardIds = useMemo(
    () =>
      new Set(
        isYourTurn && !paused
          ? view.hand.filter((c) => canPlayCard(state, c)).map((c) => c.id)
          : [],
      ),
    [state, view, isYourTurn, paused],
  );

  const canAct = useCallback(
    (type: 'draw' | 'pass' | 'challenge') =>
      isYourTurn &&
      !paused &&
      validateAction(state, { type, playerId: humanId }) === null,
    [state, isYourTurn, humanId, paused],
  );

  const play = useCallback(
    (cardId: string, chosenColor?: Color) =>
      apply({
        type: 'play',
        playerId: humanId,
        cardId,
        chosenColor,
        callUno: unoCalled,
      }),
    [apply, humanId, unoCalled],
  );

  const restart = useCallback(() => {
    setState(newGame(humanId));
    setUnoCalled(false);
  }, [humanId]);

  const turnTimeout = useCallback(
    () =>
      apply({
        type: 'timeout',
        playerId: state.players[state.currentPlayerIndex]!.id,
      }),
    [apply, state],
  );

  return {
    view,
    bots,
    totalGameTime: state.rules.totalGameTime,
    turnTimeLimit: state.rules.turnTimeLimit,
    turnTimeout,
    playableCardIds,
    canDraw: canAct('draw'),
    canPass: canAct('pass'),
    canChallenge: canAct('challenge'),
    unoCalled,
    colorPick,
    unoCall,
    chat,
    sendChat: () => {},
    cardEffect,
    skipHit,
    play,
    draw: () => apply({ type: 'draw', playerId: humanId }),
    pass: () => apply({ type: 'pass', playerId: humanId }),
    challenge: () => apply({ type: 'challenge', playerId: humanId }),
    callUno: () => setUnoCalled(true),
    restart,
  };
};

export default useLocalGame;
