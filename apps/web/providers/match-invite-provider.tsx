'use client';

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useSocket, useSocketEvent } from '@repo/socket';
import MatchInviteBanner from '../components/match-invite-banner';
import { usePopUpToaster } from '../components/pop-up-toaster';

export interface MatchInvite {
  /** 0 for tournament invites (they carry tournamentId instead). */
  matchId: number;
  type: 'TEAM_2V2' | 'PARTY_SOLO' | 'PRIVATE_ROOM' | 'TOURNAMENT';
  from: { userId: number; name: string; avatarId?: number };
  tournamentId?: string;
  expiresAt: number;
  /** How long the invite was valid for (drives the countdown ring). */
  ttlMs: number;
}

export const INVITE_TTL_MS = 5_000;

const inviteKey = (invite: MatchInvite) =>
  `${invite.tournamentId ?? invite.matchId}:${invite.from.userId}`;

/** Tournament invites stay open longer: there's a lobby to fill. */
const TOURNAMENT_INVITE_TTL_MS = 30_000;

interface MatchInviteContextValue {
  invites: MatchInvite[];
  joinRequest: Pick<MatchInvite, 'matchId' | 'type'> | null;
  acceptInvite: (invite: MatchInvite) => void;
  declineInvite: (invite: MatchInvite) => void;
  clearJoinRequest: () => void;
}

const MatchInviteContext = createContext<MatchInviteContextValue | null>(null);

export const MatchInviteProvider = ({ children }: { children: ReactNode }) => {
  const router = useRouter();
  const pathname = usePathname();
  const { socket } = useSocket();
  const { triggerToast } = usePopUpToaster();
  const [invites, setInvites] = useState<MatchInvite[]>([]);
  const [joinRequest, setJoinRequest] =
    useState<MatchInviteContextValue['joinRequest']>(null);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const removeInvite = (key: string) => {
    const timer = timers.current.get(key);
    if (timer) {
      clearTimeout(timer);
      timers.current.delete(key);
    }
    setInvites((prev) => prev.filter((i) => inviteKey(i) !== key));
  };

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach((timer) => clearTimeout(timer));
  }, []);

  const decline = (invite: MatchInvite) => {
    removeInvite(inviteKey(invite));
    if (invite.tournamentId) {
      socket?.emit('tournament:decline', { tournamentId: invite.tournamentId });
      return;
    }
    socket?.emit('match:decline', {
      matchId: invite.matchId,
      fromUserId: invite.from.userId,
    });
  };

  const addInvite = (invite: MatchInvite) => {
    const key = inviteKey(invite);
    setInvites((prev) => [...prev.filter((i) => inviteKey(i) !== key), invite]);
    const existing = timers.current.get(key);
    if (existing) clearTimeout(existing);
    timers.current.set(
      key,
      setTimeout(() => decline(invite), invite.ttlMs),
    );
  };

  useSocketEvent(
    'match:invite',
    (payload: Omit<MatchInvite, 'expiresAt' | 'ttlMs'>) => {
      if (
        payload.type !== 'TEAM_2V2' &&
        payload.type !== 'PARTY_SOLO' &&
        payload.type !== 'PRIVATE_ROOM'
      ) {
        return;
      }
      addInvite({
        ...payload,
        expiresAt: Date.now() + INVITE_TTL_MS,
        ttlMs: INVITE_TTL_MS,
      });
    },
  );

  useSocketEvent(
    'tournament:invite',
    (payload: {
      tournamentId: string;
      from: { userId: number; name: string };
    }) =>
      addInvite({
        matchId: 0,
        type: 'TOURNAMENT',
        tournamentId: payload.tournamentId,
        from: payload.from,
        expiresAt: Date.now() + TOURNAMENT_INVITE_TTL_MS,
        ttlMs: TOURNAMENT_INVITE_TTL_MS,
      }),
  );

  useSocketEvent(
    'match:declined',
    (payload: { matchId: number; by: { userId: number; name: string } }) =>
      triggerToast(`${payload.by.name} declined your invite`, {
        type: 'info',
      }),
  );

  const value: MatchInviteContextValue = {
    invites,
    joinRequest,
    acceptInvite: (invite) => {
      removeInvite(inviteKey(invite));
      if (invite.tournamentId) {
        const id = invite.tournamentId;
        void socket
          ?.timeout(5000)
          .emitWithAck('tournament:join', { tournamentId: id })
          // Server errors never ack (they arrive as `exception`), so a
          // refused join surfaces as the timeout.
          .then(() => router.push(`/tournament/${id}`))
          .catch(() =>
            triggerToast('That tournament is no longer open', {
              type: 'error',
            }),
          );
        return;
      }
      setJoinRequest({
        matchId: invite.matchId,
        type: invite.type as 'TEAM_2V2' | 'PARTY_SOLO' | 'PRIVATE_ROOM',
      });
      if (pathname !== '/menu') router.push('/menu');
    },
    declineInvite: decline,
    clearJoinRequest: () => setJoinRequest(null),
  };

  return (
    <MatchInviteContext.Provider value={value}>
      <MatchInviteBanner />
      {children}
    </MatchInviteContext.Provider>
  );
};

export const useMatchInvite = () => {
  const ctx = useContext(MatchInviteContext);
  if (!ctx)
    throw new Error('useMatchInvite must be used within MatchInviteProvider');
  return ctx;
};

export default MatchInviteProvider;
