'use client';

import { useState } from 'react';
import { AVATARS } from '../../../avatars/presets';
import { useLoggedInUser } from '../../../../providers/loggedin-user';
import type { AvatarConfig } from '../../../avatars/avatar';
import useLocalGame, { pickBotAvatars } from '../../../../hooks/use-local-game';
import GameScreen from '../../game-screen';
import LobbyScreen from '../../lobby-screen';
import MatchmakingScreen from '../../game-ui/matchmaking-screen';
import VersusScreen from '../../versus-screen';

const LocalGame = ({ bots }: { bots: AvatarConfig[] }) => {
  const { user } = useLoggedInUser();
  const [dealing, setDealing] = useState(true);
  const game = useLocalGame(String(user.id), bots, dealing);
  return <GameScreen game={game} dealing={dealing} setDealing={setDealing} />;
};

const VsComputerScreen = () => {
  const [phase, setPhase] = useState<
    'lobby' | 'searching' | 'versus' | 'playing'
  >('lobby');
  const { user } = useLoggedInUser();
  const you = AVATARS.find((a) => a.id === user.avatarId) ?? AVATARS[0]!;
  // A fresh random lineup each time you press Start; it carries through
  // matchmaking, the versus screen and the game itself.
  const [bots, setBots] = useState(() =>
    pickBotAvatars(AVATARS, user.avatarId),
  );

  if (phase === 'playing') return <LocalGame bots={bots} />;
  if (phase === 'versus')
    return (
      <VersusScreen you={you} bots={bots} onDone={() => setPhase('playing')} />
    );
  if (phase === 'searching')
    return (
      <MatchmakingScreen
        title="VS Computer"
        you={you}
        bots={bots}
        onDone={() => setPhase('versus')}
        onBack={() => setPhase('lobby')}
      />
    );
  return (
    <LobbyScreen
      title="VS Computer"
      onStart={() => {
        setBots(pickBotAvatars(AVATARS, user.avatarId));
        setPhase('searching');
      }}
    />
  );
};

export default VsComputerScreen;
