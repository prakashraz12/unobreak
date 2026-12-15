'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { HouseRules } from '@repo/game-engine';
import { useSocket, useSocketEvent } from '@repo/socket';
import { usePopUpToaster } from '../pop-up-toaster';

const ACK_TIMEOUT_MS = 10_000;

export interface Entrant {
  /** users.id */
  id: number;
  userId: number;
  name: string;
  avatarId: number;
  image: string | null;
}

export interface TableSeat {
  playerId: string;
  entrant: Entrant | null;
}

export interface TournamentTable {
  key: 'A' | 'B' | 'F';
  sessionId: number | null;
  seats: TableSeat[];
  winnerId: string | null;
}

export type TournamentStatus =
  'lobby' | 'semis' | 'final' | 'finished' | 'cancelled';

export interface Tournament {
  id: string;
  hostId: number;
  status: TournamentStatus;
  entrants: Entrant[];
  houseRules: HouseRules | null;
  semis: TournamentTable[];
  final: TournamentTable | null;
  champion: TableSeat | null;
  size: number;
}

/**
 * One tournament's live state. `id === 'new'` opens a lobby (or returns
 * the one you already host) and swaps the URL to its real id.
 */
const useTournament = (id: string) => {
  const router = useRouter();
  const { socket } = useSocket();
  const { triggerToast } = usePopUpToaster();
  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [missing, setMissing] = useState(false);
  /** Session the server just dealt us into (drives the GO! overlay). */
  const [starting, setStarting] = useState<number | null>(null);
  const realId = id === 'new' ? (tournament?.id ?? null) : id;
  const idRef = useRef(realId);
  idRef.current = realId;

  const emit = useCallback(
    async <T>(event: string, body: object, fail: string) => {
      if (!socket) return undefined;
      try {
        return (await socket
          .timeout(ACK_TIMEOUT_MS)
          .emitWithAck(event, body)) as T;
      } catch {
        triggerToast(fail, { type: 'error' });
        return undefined;
      }
    },
    [socket, triggerToast],
  );

  // Load (and re-load on every reconnect: pushes sent while offline are lost).
  useEffect(() => {
    if (!socket) return;
    let cancelled = false;
    const load = async () => {
      if (id === 'new') {
        const t = await emit<Tournament>(
          'tournament:create',
          {},
          'Could not open a tournament',
        );
        if (cancelled) return;
        if (!t) return setMissing(true);
        setTournament(t);
        router.replace(`/tournament/${t.id}`);
        return;
      }
      try {
        const t = (await socket
          .timeout(ACK_TIMEOUT_MS)
          .emitWithAck('tournament:state', { tournamentId: id })) as Tournament;
        if (!cancelled) setTournament(t);
      } catch {
        if (!cancelled) setMissing(true);
      }
    };
    void load();
    socket.on('connect', load);
    return () => {
      cancelled = true;
      socket.off('connect', load);
    };
  }, [socket, id, emit, router]);

  useSocketEvent('tournament:updated', (t: Tournament) => {
    if (t.id === idRef.current) setTournament(t);
  });

  useSocketEvent('game:started', ({ sessionId }: { sessionId: number }) => {
    setStarting(sessionId);
  });

  useEffect(() => {
    if (starting === null) return;
    const t = setTimeout(() => router.push(`/play/${starting}`), 1500);
    return () => clearTimeout(t);
  }, [starting, router]);

  const act = (event: string, body: object, fail: string) =>
    realId ? emit(event, { tournamentId: realId, ...body }, fail) : undefined;

  return {
    tournament,
    missing,
    starting,
    invite: (userId: number) =>
      act('tournament:invite', { userId }, 'Could not invite that player'),
    setRules: (rules: HouseRules) =>
      act('tournament:rules', { rules }, 'Could not save the rules'),
    start: () => act('tournament:start', {}, 'Could not start the tournament'),
    leave: () => void act('tournament:leave', {}, 'Could not leave'),
  };
};

export default useTournament;
