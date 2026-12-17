'use client';
import { useEffect, useState } from 'react';

import {
  createGame,
  classicRules,
  applyAction,
  getPlayerView,
} from '@repo/game-engine';
import { LoggedInUserContext } from '../providers/loggedin-user';
import { AVATARS } from '../components/avatars/presets';
import GameScreen from '../components/game/game-screen';
import type { User } from '../services/types-schemas';
const seat = AVATARS[0]!;
const user = { id: -1, name: seat.name, avatarId: seat.id } as User;
const bots = AVATARS.slice(1, 4).map((a, i) => ({
  id: 'bot-' + i,
  name: a.name,
  avatarId: a.id,
}));
const initial = createGame({
  playerIds: ['-1', ...bots.map((b) => b.id)],
  seed: 27,
  rules: {
    ...classicRules,
    drawAfterPlayableCard: true,
    totalGameTime: null,
    turnTimeLimit: null,
  },
});
const noop = () => {};
export default function Preview() {
  const [dealing, setDealing] = useState(true);
  const [state, setState] = useState(initial);
  useEffect(() => {
    if (dealing) return;
    const wait = setTimeout(() => {
      const result = applyAction(initial, { type: 'draw', playerId: '-1' });
      if (result.ok) setState(result.state);
    }, 1200);
    return () => clearTimeout(wait);
  }, [dealing]);
  const view = getPlayerView(state, '-1');
  const [phase, setPhase] = useState('waiting');
  useEffect(() => {
    if (state === initial) return;
    const hold = setTimeout(() => {
      const flight = document
        .getAnimations()
        .find((a) => a.id === 'draw-preview');
      if (flight) {
        flight.pause();
        flight.currentTime = 245;
        setPhase('midair');
      } else setPhase('absent');
    }, 90);
    return () => clearTimeout(hold);
  }, [state]);
  return (
    <LoggedInUserContext.Provider value={{ user }}>
      <GameScreen
        defaultMuted
        game={{
          view,
          bots,
          totalGameTime: null,
          turnTimeLimit: null,
          turnTimeout: noop,
          playableCardIds: new Set(),
          canDraw: state === initial,
          canPass: false,
          canChallenge: false,
          unoCalled: false,
          colorPick: null,
          unoCall: null,
          chat: null,
          sendChat: noop,
          cardEffect: null,
          play: noop,
          draw: noop,
          pass: noop,
          challenge: noop,
          callUno: noop,
          restart: noop,
        }}
        dealing={dealing}
        setDealing={setDealing}
      />
      <button
        className="fixed left-0 top-0 z-50 bg-white px-2 text-black"
        onClick={() => {
          document
            .getAnimations()
            .find((a) => a.id === 'draw-preview')
            ?.play();
          setPhase('played');
        }}
      >
        {phase} · {dealing ? 'Opening' : 'Drawing'} · {view.drawPileCount} left
      </button>
    </LoggedInUserContext.Provider>
  );
}
