'use client';

import { useEffect, useRef, useState } from 'react';
import { useSocket, useSocketEvent } from '@repo/socket';
import type { Card, UnoRules } from '@repo/game-engine';

const ACK_TIMEOUT_MS = 10_000;

export interface SpectatorPayload {
  sessionId: number;
  status: 'playing' | 'finished';
  version: number;
  serverNow: number;
  turnEndsAt: number | null;
  turnTimeLimit: number | null;
  currentPlayerId: string;
  direction: 1 | -1;
  currentColor: string;
  discardTop: Card | null;
  drawPileCount: number;
  winnerId: string | null;
  winningTeam: number | null;
  rules: UnoRules;
  seats: {
    playerId: string;
    cardCount: number;
    team: number | null;
    human: { name: string; avatarId: number; image: string | null } | null;
  }[];
}

/**
 * Subscribe to a friend's game as a spectator: initial load, live pushes,
 * re-sync after reconnect, newest-version-wins, and leave on unmount.
 */
const useSpectate = (sessionId: number) => {
  const { socket } = useSocket();
  const [payload, setPayload] = useState<SpectatorPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [clockOffset, setClockOffset] = useState(0);
  const versionRef = useRef(0);

  const accept = (p: SpectatorPayload) => {
    if (p.sessionId !== sessionId || p.version < versionRef.current) return;
    versionRef.current = p.version;
    setClockOffset(Date.now() - p.serverNow);
    setPayload(p);
  };
  const acceptRef = useRef(accept);
  acceptRef.current = accept;

  useEffect(() => {
    if (!socket) return;
    versionRef.current = 0;
    const load = () =>
      socket
        .timeout(ACK_TIMEOUT_MS)
        .emitWithAck('game:watch', { sessionId })
        .then((p: SpectatorPayload) => acceptRef.current(p))
        .catch((err: unknown) =>
          setError(
            err instanceof Error && err.message
              ? err.message
              : 'Could not watch this game',
          ),
        );
    if (socket.connected) void load();
    socket.on('connect', load);
    return () => {
      socket.off('connect', load);
      socket.emit('game:unwatch', { sessionId });
    };
  }, [socket, sessionId]);

  useSocketEvent('game:watch', (p: SpectatorPayload) => acceptRef.current(p));

  return { payload, error, clockOffset };
};

export default useSpectate;
