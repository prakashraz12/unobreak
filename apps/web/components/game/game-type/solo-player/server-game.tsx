'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useSocket, useSocketEvent } from '@repo/socket';
import useServerGame from '../../../../hooks/use-server-game';
import { useMatchInvite } from '../../../../providers/match-invite-provider';
import FullScreenLoader from '../../../full-screen-loader';
import GameScreen from '../../game-screen';

const pendingLeaves = new Map<number, ReturnType<typeof setTimeout>>();

const ServerGameScreen = ({ sessionId }: { sessionId: number }) => {
  const [dealing, setDealing] = useState(true);
  const { clearJoinRequest } = useMatchInvite();
  const game = useServerGame(sessionId, dealing);

  // The invite that brought us here is consumed once the game mounts —
  // otherwise /menu would reopen the finished match's lobby afterwards.
  useEffect(() => clearJoinRequest(), [clearJoinRequest]);

  // Leaving the page leaves the session: the server hands the seat to the
  // bot at once instead of stalling every turn for the idle window. The
  // emit is deferred a tick so a StrictMode remount cancels it.
  const { socket } = useSocket();
  useEffect(() => {
    if (!socket) return;
    const pending = pendingLeaves.get(sessionId);
    if (pending) clearTimeout(pending);
    pendingLeaves.delete(sessionId);
    return () => {
      pendingLeaves.set(
        sessionId,
        setTimeout(() => {
          pendingLeaves.delete(sessionId);
          socket.emit('game:leave', { sessionId });
        }, 0),
      );
    };
  }, [socket, sessionId]);

  // Tournament: the next round (the final) can be dealt while you're
  // still looking at this table's result — follow it.
  const router = useRouter();
  const tournamentId = game?.tournamentId ?? null;
  useSocketEvent(
    'game:started',
    ({ sessionId: next }: { sessionId: number }) => {
      if (tournamentId && next !== sessionId) router.push(`/play/${next}`);
    },
  );

  if (!game) return <FullScreenLoader />;
  return <GameScreen game={game} dealing={dealing} setDealing={setDealing} />;
};

export default ServerGameScreen;
