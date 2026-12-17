'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSocket, useSocketEvent } from '@repo/socket';
import type {
  Color,
  GameAction,
  GameEvent,
  PlayerView,
  UnoRules,
} from '@repo/game-engine';
import { usePopUpToaster } from '../components/pop-up-toaster';
import { useLoggedInUser } from '../providers/loggedin-user';
import { AVATARS } from '../components/avatars/presets';
import type { BotInfo } from './use-local-game';
import { skipHitFrom, type SkipHit } from '../lib/skip-hit';

const ACK_TIMEOUT_MS = 10_000;

export interface ServerGamePayload {
  sessionId: number;
  view: PlayerView;
  playableCardIds: string[];
  canDraw: boolean;
  canPass: boolean;
  canChallenge: boolean;
  canCatch: boolean;
  canCallUnoLate: boolean;
  rules: UnoRules;
  totalGameTime: number | null;
  turnTimeLimit: number | null;

  humans: {
    playerId: string;
    name: string;
    avatarId: number;
    image: string | null;
    team: number | null;
    left: boolean;
  }[];
  events: GameEvent[];
  autoPlayed: string[];
  rematch: { votes: string[]; needed: string[] };
  /** Tournament round: no rematch, game-over returns to the bracket. */
  tournamentId: string | null;
  /** Monotonic server version — older payloads are dropped. */
  version: number;
  serverNow: number;
  gameEndsAt: number | null;
  /** End of the opening deal (server ms); absent from older servers. */
  dealEndsAt?: number | null;
  turnEndsAt: number | null;
}

const useServerGame = (sessionId: number, paused = false) => {
  const { socket } = useSocket();
  const { user } = useLoggedInUser();
  const { triggerToast } = usePopUpToaster();
  const humanId = String(user.id);
  const [payload, setPayload] = useState<ServerGamePayload | null>(null);
  /** localClock - serverClock, measured on each payload's arrival. */
  const [clockOffset, setClockOffset] = useState(0);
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
  const [chat, setChat] = useState<{
    playerId: string;
    text: string;
    key: number;
  } | null>(null);
  const [cardEffect, setCardEffect] = useState<{
    value: 'skip' | 'draw2' | 'wild4';
    key: number;
  } | null>(null);
  const [skipHit, setSkipHit] = useState<SkipHit | null>(null);
  const sessionRef = useRef(sessionId);
  sessionRef.current = sessionId;
  /**
   * Highest server version rendered. Broadcasts, the initial load and the
   * restart ack race each other; without this a late ack could rewind the
   * table to an older state.
   */
  const versionRef = useRef(0);
  const accept = useCallback((p: ServerGamePayload) => {
    if (p.sessionId !== sessionRef.current) return false;
    if (p.version < versionRef.current) return false;
    versionRef.current = p.version;
    if (typeof p.serverNow === 'number') {
      setClockOffset(Date.now() - p.serverNow);
    }
    setPayload(p);
    return true;
  }, []);

  const bots = useMemo<BotInfo[]>(() => {
    if (!payload) return [];
    const humanSeats = new Map(payload.humans.map((h) => [h.playerId, h]));
    const usedAvatars = new Set(
      payload.humans.map((h) => h.avatarId).concat(user.avatarId),
    );
    const pool = AVATARS.filter((a) => !usedAvatars.has(a.id));
    let botIdx = 0;

    const seats = [
      ...payload.view.opponents,
      ...(payload.view.partner ? [{ id: payload.view.partner.id }] : []),
    ];
    return seats.map((o) => {
      const human = humanSeats.get(o.id);
      if (human) {
        return {
          id: o.id,
          name: human.name,
          avatarId: human.avatarId,
          image: human.image,
        };
      }
      const avatar = pool[botIdx++ % Math.max(1, pool.length)] ?? AVATARS[0]!;
      return { id: o.id, name: avatar.name, avatarId: avatar.id };
    });
  }, [payload, user.avatarId]);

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
          case 'unoCaught':
            triggerToast(
              event.targetId === humanId
                ? `${nameOf(event.catcherId)} caught you! +${event.count}`
                : event.catcherId === humanId
                  ? `Caught ${nameOf(event.targetId)}! +${event.count}`
                  : `${nameOf(event.catcherId)} caught ${nameOf(event.targetId)}!`,
              { type: 'info' },
            );
            break;
          case 'jumpIn':
            triggerToast(`${nameOf(event.playerId)} jumped in!`, {
              type: 'info',
            });
            break;
          case 'handsSwapped':
            triggerToast(
              event.targetId === humanId
                ? `${nameOf(event.playerId)} swapped hands with you!`
                : `${nameOf(event.playerId)} swapped hands with ${nameOf(event.targetId)}`,
              { type: 'info' },
            );
            break;
          case 'handsRotated':
            triggerToast('Everyone passed their hand on!', { type: 'info' });
            break;
          case 'handsShuffled':
            triggerToast(`${nameOf(event.playerId)} shuffled all hands!`, {
              type: 'info',
            });
            break;
          case 'turnTimeout':
            break;
        }
      }
    },
    [humanId, nameOf, triggerToast],
  );

  useEffect(() => {
    if (!socket) return;
    setPayload(null);
    versionRef.current = 0;
    const load = () =>
      socket
        .timeout(ACK_TIMEOUT_MS)
        .emitWithAck('game:state', { sessionId })
        .then((p: ServerGamePayload) => void accept(p))
        .catch(() =>
          triggerToast('Could not load the game', { type: 'error' }),
        );
    if (socket.connected) void load();
    // Re-sync after every (re)connect: pushes sent while the socket was
    // down are lost, so the table would otherwise sit on a stale state
    // until the next move. This also covers the first connect.
    socket.on('connect', load);
    return () => {
      socket.off('connect', load);
    };
  }, [socket, sessionId, triggerToast, accept]);

  useSocketEvent('game:state', (p: ServerGamePayload) => {
    if (accept(p) && p.events.length) announce(p.events);
  });

  useSocketEvent('game:chat', (p: { playerId: string; text: string }) => {
    if (p.playerId !== humanId) setChat({ ...p, key: Date.now() });
  });

  const sendChat = useCallback(
    (text: string) => {
      socket?.emit('game:chat', { sessionId: sessionRef.current, text });
    },
    [socket],
  );

  const send = useCallback(
    async (action: GameAction) => {
      if (!socket) return false;
      try {
        const result = (await socket
          .timeout(ACK_TIMEOUT_MS)
          .emitWithAck('game:action', {
            sessionId: sessionRef.current,
            action,
          })) as { ok: true } | { ok: false; error: string };
        if (!result.ok) {
          triggerToast(result.error, { type: 'error' });
          return false;
        }
        return true;
      } catch {
        triggerToast('Could not reach the game server', { type: 'error' });
        return false;
      }
    },
    [socket, triggerToast],
  );

  const discardLen = payload?.view.discardPile.length ?? 0;
  const currentId = payload?.view.currentPlayerId;
  useEffect(() => {
    setUnoCalled(false);
  }, [currentId, discardLen]);

  const restart = useCallback(() => {
    if (!socket) return;
    socket
      .timeout(ACK_TIMEOUT_MS)
      .emitWithAck('game:restart', { sessionId: sessionRef.current })
      .then((p: ServerGamePayload) => void accept(p))
      .catch(() =>
        triggerToast('Could not restart the game', { type: 'error' }),
      );
  }, [socket, triggerToast, accept]);

  const autoPlayed = payload?.autoPlayed.includes(humanId) ?? false;

  const resumeControl = useCallback(() => {
    socket?.emit('game:resume', { sessionId: sessionRef.current });
  }, [socket]);

  // The server owns the turn clock (it forfeits the turn itself, and hands
  // an idle seat to the bot). A client-sent timeout only raced it and
  // surfaced "Not your turn" toasts, so this is a no-op.
  const turnTimeout = useCallback(() => {}, []);

  const play = useCallback(
    (cardId: string, chosenColor?: Color, swapWith?: string) =>
      void send({
        type: 'play',
        playerId: humanId,
        cardId,
        chosenColor,
        swapWith,
        callUno: unoCalled,
      }),
    [send, humanId, unoCalled],
  );

  const [votedRematch, setVotedRematch] = useState(false);
  const status = payload?.view.status;
  useEffect(() => {
    if (status === 'playing') setVotedRematch(false);
  }, [status]);

  const voteRematch = useCallback(() => {
    if (!socket) return;
    setVotedRematch(true);
    socket
      .timeout(ACK_TIMEOUT_MS)
      .emitWithAck('game:rematch', { sessionId: sessionRef.current })
      .catch(() => {
        setVotedRematch(false);
        triggerToast('Could not vote for a rematch', { type: 'error' });
      });
  }, [socket, triggerToast]);

  return useMemo(() => {
    if (!payload) return null;
    const gated = (v: boolean) => v && !paused && !autoPlayed;
    return {
      view: payload.view,
      events: payload.events,
      bots,
      totalGameTime: payload.totalGameTime,
      turnTimeLimit: payload.turnTimeLimit,
      turnTimeout,
      playableCardIds: new Set(
        paused || autoPlayed ? [] : payload.playableCardIds,
      ),
      autoPlayed,
      resumeControl,
      clock: {
        gameEndsAt:
          payload.gameEndsAt == null ? null : payload.gameEndsAt + clockOffset,
        turnEndsAt:
          payload.turnEndsAt == null ? null : payload.turnEndsAt + clockOffset,
        dealEndsAt:
          payload.dealEndsAt == null ? null : payload.dealEndsAt + clockOffset,
      },
      canDraw: gated(payload.canDraw),
      canPass: gated(payload.canPass),
      canChallenge: gated(payload.canChallenge),
      canCatch: !paused && payload.canCatch,
      canCallUnoLate: !paused && payload.canCallUnoLate,
      catchUno: () => void send({ type: 'catch', playerId: humanId }),
      callUnoLate: () => void send({ type: 'callUno', playerId: humanId }),
      rules: payload.rules,
      rematch: payload.tournamentId
        ? undefined
        : {
            voted: votedRematch || payload.rematch.votes.includes(humanId),
            votes: payload.rematch.votes.length,
            total: payload.rematch.votes.length + payload.rematch.needed.length,
            onVote: voteRematch,
          },
      tournamentId: payload.tournamentId ?? null,
      unoCalled,
      colorPick,
      unoCall,
      chat,
      sendChat,
      cardEffect,
      skipHit,
      play,
      draw: () => void send({ type: 'draw', playerId: humanId }),
      pass: () => void send({ type: 'pass', playerId: humanId }),
      challenge: () => void send({ type: 'challenge', playerId: humanId }),
      callUno: () => setUnoCalled(true),
      restart,
    };
  }, [
    payload,
    clockOffset,
    paused,
    autoPlayed,
    resumeControl,
    bots,
    turnTimeout,
    unoCalled,
    colorPick,
    unoCall,
    chat,
    sendChat,
    cardEffect,
    skipHit,
    play,
    send,
    humanId,
    restart,
    votedRematch,
    voteRematch,
  ]);
};

export default useServerGame;
