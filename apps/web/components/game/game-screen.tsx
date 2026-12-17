'use client';

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  isWildCard,
  type Card as EngineCard,
  type Color,
  type GameEvent,
  type PlayerView,
  type UnoRules,
} from '@repo/game-engine';
import type { BotInfo } from '../../hooks/use-local-game';
import { useGame } from '../../context/game-context';
import { useAppSettings } from '../../providers/app-provider';
import { useSheet } from '../../providers/sheet-provider';
import { toCardBaseProps } from '../../lib/engine-card';
import { useLoggedInUser } from '../../providers/loggedin-user';
import { useNavigationLock } from '../../providers/navigation-guard';
import { AVATARS } from '../avatars/presets';
import SettingsButton from '@repo/ui/settings-button';
import TextButton from '@repo/ui/text-button';
import CardBase, { CARD_COLORS } from '../cards/card-base';
import WinterWorld from '../floors/winter-world';
import { EmojiReaction, reactions } from './game-ui/emoji-reaction';
import TurnRing from './game-ui/turn-ring';
import ColorPicker from './game-ui/color-picker';
import SwapPicker from './game-ui/swap-picker';
import { KitButton, Tag } from '../ui/game-kit';
import { ChristmasGifts } from './game-ui/christmas';
import LastCardImpact from './game-ui/last-card-impact';
import DiscardStack, {
  scatterFor,
  type ThrowOrigin,
} from './game-ui/discard-stack';
import DrawFlights, { type Seat } from './draw-flights';
import {
  loopSound,
  playSound,
  playTick,
  type SoundName,
} from '../../assets/export';
import LandscapeGuard from './landscape-guard';
import UnoBurst from './uno-burst';
import TomatoThrow from './tomato-throw';
import type { SkipHit } from '../../lib/skip-hit';
import GameOverModal from './game-over-modal';
import {
  CallUnoButton,
  ChatButton,
  DrawDeck,
  GameTimer,
  PlayerTile,
  PartnerFan,
  SideFan,
  TopFan,
  TurnPointer,
} from './table-ui';

const QUICK_CHAT = [
  'Hi!',
  'Good luck!',
  'Nice!',
  'Not bad!',
  'Oh no!',
  'Hurry up!',
  'UNO!',
];
const CHAT_SOUNDS: Partial<Record<string, SoundName>> = {
  'Nice!': 'nice',
  'Not bad!': 'notBad',
  'Oh no!': 'ohNo',
  'Hurry up!': 'hurryUp',
  'UNO!': 'uno',
};
const EFFECT_SOUNDS = {
  skip: 'skip',
  draw2: 'drawTwo',
  wild4: 'drawFour',
} as const;
const CHAT_DURATION_MS = 2500;

const RULE_TAGS: [keyof UnoRules, string][] = [
  ['allowStacking', 'Stacking'],
  ['allowJumpIn', 'Jump-in'],
  ['sevenZero', '7-0'],
  ['allowDrawUntilPlayable', 'Draw till play'],
  ['drawAfterPlayableCard', 'Free draw'],
  ['unoCatch', 'Catch UNO'],
  ['specialCards', 'Special cards'],
];

const DEAL_FAILSAFE_MS = 12000;

const SEAT_INDEX = { you: 0, left: 1, top: 2, right: 3 } as const;

const SEAT_OFFSETS = {
  you: { x: 0, y: 0.55 },
  left: { x: -0.3, y: -0.08 },
  top: { x: 0, y: -0.4 },
  right: { x: 0.3, y: -0.08 },
  deck: { x: -0.2, y: -0.38 },
} as const;

const cardLabel = (card: EngineCard): string => {
  const value =
    card.value === 'draw2'
      ? 'draw two'
      : card.value === 'wild4'
        ? 'wild draw four'
        : card.value;
  return card.color ? `${card.color} ${value}` : value;
};

export interface GameDriver {
  view: PlayerView;
  events?: readonly GameEvent[];
  bots: BotInfo[];
  totalGameTime: number | null;
  turnTimeLimit: number | null;
  turnTimeout: () => void;
  playableCardIds: Set<string>;
  canDraw: boolean;
  canPass: boolean;
  canChallenge: boolean;
  unoCalled: boolean;
  colorPick: { playerId: string; color: Color; key: number } | null;
  unoCall: { playerId: string; key: number } | null;
  chat: { playerId: string; text: string; key: number } | null;
  sendChat: (text: string) => void;
  cardEffect: { value: 'skip' | 'draw2' | 'wild4'; key: number } | null;
  /** A Skip landed: throws a tomato from the player to whoever it skipped. */
  skipHit?: SkipHit | null;
  play: (cardId: string, chosenColor?: Color, swapWith?: string) => unknown;
  draw: () => unknown;
  pass: () => unknown;
  challenge: () => unknown;
  callUno: () => void;
  restart: () => unknown;

  autoPlayed?: boolean;
  resumeControl?: () => void;

  /**
   * Server-owned deadlines in local-clock ms (online games). When present
   * the countdowns follow the server, and the server — not this client —
   * ends the game when the total clock runs out.
   */
  clock?: {
    gameEndsAt: number | null;
    turnEndsAt: number | null;
    /** When the opening deal ends; a table loaded after it skips the deal. */
    dealEndsAt?: number | null;
  };

  /** Catch-UNO (online): catch someone, or call your own UNO late. */
  canCatch?: boolean;
  canCallUnoLate?: boolean;
  catchUno?: () => void;
  callUnoLate?: () => void;
  /** Rules in play — drives the 7-0 picker and the house-rule tags. */
  rules?: UnoRules;
  /** Online rematch vote shown on the game-over screen. */
  rematch?: {
    voted: boolean;
    votes: number;
    total: number;
    onVote: () => void;
  };
  /** Tournament round: game-over returns to the bracket, not the menu. */
  tournamentId?: string | null;
}

interface GameScreenProps {
  game: GameDriver;
  dealing: boolean;
  setDealing: (v: boolean | ((p: boolean) => boolean)) => void;

  defaultMuted?: boolean;

  hideGameOver?: boolean;
}

const GameScreen = ({
  game,
  dealing,
  setDealing,
  defaultMuted = false,
  hideGameOver = false,
}: GameScreenProps) => {
  const router = useRouter();
  const { user } = useLoggedInUser();
  const { setInGame } = useGame();
  const humanId = String(user.id);
  const reducedMotion = useReducedMotion();
  useEffect(() => {
    setInGame(true);
    return () => setInGame(false);
  }, [setInGame]);

  const {
    view,
    bots,
    totalGameTime,
    turnTimeLimit,
    turnTimeout,
    playableCardIds,
    canDraw,
    canPass,
    canChallenge,
    unoCalled,
    colorPick,
    unoCall,
    chat,
    sendChat,
    cardEffect,
    play,
    draw,
    pass,
    challenge,
    callUno,
    autoPlayed = false,
    resumeControl,
    clock,
    canCatch = false,
    canCallUnoLate = false,
    catchUno,
    callUnoLate,
    rules,
    rematch,
    tournamentId = null,
  } = game;
  const [swapCardId, setSwapCardId] = useState<string | null>(null);
  const serverClock = clock !== undefined;
  const gameEndsAt = clock?.gameEndsAt ?? null;
  const turnEndsAt = clock?.turnEndsAt ?? null;

  const { settings } = useAppSettings();
  const { openSheet } = useSheet();
  const [wildCardId, setWildCardId] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(totalGameTime ?? 0);
  const muted = !settings.sound || defaultMuted;
  const [chatOpen, setChatOpen] = useState(false);
  const [chatMessage, setChatMessage] = useState<string | null>(null);
  const [chatMessageKey, setChatMessageKey] = useState(0);
  const [opponentChat, setOpponentChat] = useState<
    Record<string, { text: string; key: number }>
  >({});

  // Online games: the server ends the game when its clock runs out, so a
  // local zero must not crown a winner on this client alone.
  const expired = !serverClock && totalGameTime !== null && secondsLeft <= 0;
  const gameOver = view.status === 'finished' || expired;

  useNavigationLock(!gameOver);

  useEffect(() => {
    if (serverClock || totalGameTime === null || gameOver || dealing) return;
    const id = setInterval(
      () => setSecondsLeft((s) => Math.max(0, s - 1)),
      1000,
    );
    return () => clearInterval(id);
  }, [serverClock, totalGameTime, gameOver, dealing]);

  useEffect(() => {
    if (gameEndsAt === null || gameOver) return;
    const tick = () =>
      setSecondsLeft(
        Math.min(
          totalGameTime ?? Infinity,
          Math.max(0, Math.ceil((gameEndsAt - Date.now()) / 1000)),
        ),
      );
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [gameEndsAt, totalGameTime, gameOver]);

  useEffect(() => {
    if (!chatMessage) return;
    const id = setTimeout(() => setChatMessage(null), CHAT_DURATION_MS);
    return () => clearTimeout(id);
  }, [chatMessage, chatMessageKey]);

  const [gameCount, setGameCount] = useState(0);
  // A finished game that starts playing again is a fresh deal (rematch or
  // restart): replay the deal animation and reset the local clock.
  const prevStatusRef = useRef(view.status);
  useEffect(() => {
    if (prevStatusRef.current === 'finished' && view.status === 'playing') {
      setGameCount((c) => c + 1);
      setSecondsLeft(totalGameTime ?? 0);
    }
    prevStatusRef.current = view.status;
  }, [view.status, totalGameTime]);
  const [dealtPerSeat, setDealtPerSeat] = useState([0, 0, 0, 0]);

  const [reservedPerSeat, setReservedPerSeat] = useState([0, 0, 0, 0]);

  const [inAirPerSeat, setInAirPerSeat] = useState([0, 0, 0, 0]);
  const expectedDealtRef = useRef(28);
  // Rejoining a game whose opening deal already finished (reconnect,
  // reload): show the table as it stands instead of dealing it again.
  // Captured once, at mount — a rematch later still deals.
  const [joinedMidGame] = useState(() => {
    const dealEndsAt = game.clock?.dealEndsAt;
    return dealEndsAt != null && Date.now() >= dealEndsAt;
  });
  // Layout effect: decide before the first paint, so a rejoin never
  // flashes an empty table.
  useLayoutEffect(() => {
    if (reducedMotion || (joinedMidGame && gameCount === 0)) {
      setDealing(false);
      return;
    }
    setDealing(true);
    setDealtPerSeat([0, 0, 0, 0]);
    setReservedPerSeat([0, 0, 0, 0]);
    setInAirPerSeat([0, 0, 0, 0]);
    const id = setTimeout(() => setDealing(false), DEAL_FAILSAFE_MS);
    return () => clearTimeout(id);
  }, [gameCount, reducedMotion, joinedMidGame]);

  const [launchedGame, setLaunchedGame] = useState<number | null>(null);
  useEffect(() => {
    if (!dealing || reducedMotion || muted || launchedGame !== gameCount)
      return;
    return loopSound('deal', settings.volume);
  }, [dealing, reducedMotion, muted, launchedGame, gameCount, settings.volume]);

  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  // Every UNO call — yours or an opponent's — fires the center burst,
  // which plays the UNO sound in sync with the animation, and pops an
  // "UNO!" chat bubble over the caller's seat so everyone sees who it was.
  const [unoBurstKey, setUnoBurstKey] = useState(0);
  const fireUnoBurst = (playerId: string) => {
    setUnoBurstKey((k) => k + 1);
    showBubble(playerId, 'UNO!');
  };
  const unoCallKey = unoCall?.key;
  const unoCallPlayer = unoCall?.playerId;
  useEffect(() => {
    if (unoCallKey !== undefined && unoCallPlayer) fireUnoBurst(unoCallPlayer);
  }, [unoCallKey, unoCallPlayer]);

  const colorPickKey = colorPick?.key;
  const colorPickColor = colorPick?.color;
  useEffect(() => {
    if (colorPickKey !== undefined && colorPickColor && !mutedRef.current)
      playSound(colorPickColor);
  }, [colorPickKey, colorPickColor]);

  const cardEffectKey = cardEffect?.key;
  const cardEffectValue = cardEffect?.value;
  useEffect(() => {
    if (cardEffectKey !== undefined && cardEffectValue && !mutedRef.current)
      playSound(EFFECT_SOUNDS[cardEffectValue]);
  }, [cardEffectKey, cardEffectValue]);

  const chatTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const timers = chatTimers.current;
    return () => timers.forEach((id) => clearTimeout(id));
  }, []);

  /** Pops a chat bubble over a player's seat (yours or an opponent's). */
  const showBubble = (playerId: string, text: string, key = Date.now()) => {
    if (playerId === humanId) {
      setChatMessage(text);
      setChatMessageKey((k) => k + 1);
      return;
    }
    setOpponentChat((c) => ({ ...c, [playerId]: { text, key } }));
    clearTimeout(chatTimers.current.get(playerId));
    chatTimers.current.set(
      playerId,
      setTimeout(() => {
        chatTimers.current.delete(playerId);
        setOpponentChat((c) => {
          const next = { ...c };
          delete next[playerId];
          return next;
        });
      }, CHAT_DURATION_MS),
    );
  };

  useEffect(() => {
    if (!chat) return;
    showBubble(chat.playerId, chat.text, chat.key);
    const sound = CHAT_SOUNDS[chat.text];
    if (sound && !mutedRef.current) playSound(sound);
  }, [chat]);

  const dealtTotal = dealtPerSeat.reduce((a, b) => a + b, 0);
  useEffect(() => {
    if (dealing && dealtTotal >= expectedDealtRef.current) setDealing(false);
  }, [dealtTotal, dealing]);

  const bump = (seat: Seat) => (s: number[]) =>
    s.map((n, j) => (j === SEAT_INDEX[seat] ? n + 1 : n));
  const onDealStart = (seat: Seat) => setReservedPerSeat(bump(seat));
  const onDealt = (seat: Seat) => setDealtPerSeat(bump(seat));
  const onDrawStart = (seat: Seat) => setInAirPerSeat(bump(seat));
  const onDrawLanded = (seat: Seat) =>
    setInAirPerSeat((s) =>
      s.map((n, j) => (j === SEAT_INDEX[seat] ? Math.max(0, n - 1) : n)),
    );

  const [turnLeftMs, setTurnLeftMs] = useState((turnTimeLimit ?? 0) * 1000);
  const timeoutRef = useRef(() => {});
  timeoutRef.current = () => {
    setWildCardId(null);
    turnTimeout();
  };
  useEffect(() => {
    if (!serverClock || turnTimeLimit === null || gameOver) return;
    if (turnEndsAt === null) return;
    // The server's deadline already includes the deal grace; cap the
    // display at the turn limit so it reads full while cards are dealt.
    const limitMs = turnTimeLimit * 1000;
    const tick = () =>
      setTurnLeftMs(Math.min(limitMs, Math.max(0, turnEndsAt - Date.now())));
    tick();
    const id = setInterval(tick, 100);
    return () => clearInterval(id);
  }, [serverClock, turnEndsAt, turnTimeLimit, gameOver]);

  useEffect(() => {
    if (serverClock || turnTimeLimit === null || gameOver || dealing) return;
    const deadline = Date.now() + turnTimeLimit * 1000;
    setTurnLeftMs(turnTimeLimit * 1000);
    const id = setInterval(() => {
      const left = deadline - Date.now();
      setTurnLeftMs(Math.max(0, left));
      if (left <= 0) {
        clearInterval(id);
        timeoutRef.current();
      }
    }, 100);
    return () => clearInterval(id);
  }, [
    serverClock,
    view.currentPlayerId,
    turnTimeLimit,
    gameOver,
    gameCount,
    dealing,
  ]);

  // Clock tick on each of the last 5 seconds of *your* turn.
  const myTurnSeconds =
    turnTimeLimit !== null &&
    !gameOver &&
    !dealing &&
    view.currentPlayerId === humanId
      ? Math.ceil(turnLeftMs / 1000)
      : null;
  useEffect(() => {
    if (myTurnSeconds === null || myTurnSeconds < 1 || myTurnSeconds > 5)
      return;
    if (!mutedRef.current) playTick(settings.volume, myTurnSeconds === 1);
  }, [myTurnSeconds]);

  const timerFor = (playerId: string) =>
    turnTimeLimit !== null && !gameOver && view.currentPlayerId === playerId
      ? {
          fraction: turnLeftMs / (turnTimeLimit * 1000),
          seconds: Math.ceil(turnLeftMs / 1000),
        }
      : null;

  const partner = view.partner;
  const seatEntry = (o: { id: string; cardCount: number } | undefined) => {
    const bot = o && bots.find((b) => b.id === o.id);
    return o && bot ? { opponent: o, bot } : null;
  };

  const seatOrder: { id: string; cardCount: number }[] = partner
    ? [
        view.opponents[0],
        { id: partner.id, cardCount: partner.hand.length },
        view.opponents[1],
      ].filter((o): o is { id: string; cardCount: number } => o !== undefined)
    : view.opponents;
  const slotFor: (number | null)[] = partner
    ? [0, 1, 2]
    : seatOrder.length === 1
      ? [null, 0, null]
      : seatOrder.length === 2
        ? [0, null, 1]
        : [0, 1, 2];
  const [leftSeat, topSeat, rightSeat] = slotFor.map((i) =>
    i === null ? null : seatEntry(seatOrder[i]),
  );

  const currentSeat = (() => {
    if (view.currentPlayerId === humanId) return 0;
    if (partner && view.currentPlayerId === partner.id) return 2;
    const i = view.opponents.findIndex((o) => o.id === view.currentPlayerId);
    if (i === -1) return 0;
    return (partner ? i + (i > 0 ? 1 : 0) : slotFor.indexOf(i)) + 1;
  })();

  const [pointer, setPointer] = useState({
    seat: currentSeat,
    angle: currentSeat * 90,
  });
  if (pointer.seat !== currentSeat) {
    const steps = (currentSeat - pointer.seat + 4) % 4;
    const delta = steps === 2 ? 180 * view.direction : steps === 1 ? 90 : -90;
    setPointer({ seat: currentSeat, angle: pointer.angle + delta });
  }

  const humanAvatar =
    AVATARS.find((a) => a.id === user.avatarId) ?? AVATARS[0]!;
  const pendingDraw = view.pendingDraw;

  const mustDraw =
    view.isYourTurn &&
    !autoPlayed &&
    pendingDraw !== null &&
    !canChallenge &&
    playableCardIds.size === 0;
  const drawRef = useRef(draw);
  drawRef.current = draw;
  useEffect(() => {
    if (!mustDraw || gameOver || dealing) return;
    const id = setTimeout(() => drawRef.current(), 600);
    return () => clearTimeout(id);
  }, [mustDraw, gameOver, dealing]);

  const topCardId = view.discardPile[view.discardPile.length - 1]?.id;
  // A timeout or a reconnect to a finished match has no new card to slam.
  const lastPlayingCard = useRef(topCardId);
  const [impact, setImpact] = useState<'idle' | 'landed' | 'done'>('idle');
  const volumeRef = useRef(settings.volume);
  volumeRef.current = settings.volume;
  const onSlam = useCallback(() => {
    if (!mutedRef.current) playSound('holidayBells', volumeRef.current);
    setImpact((phase) => (phase === 'idle' ? 'landed' : phase));
  }, []);
  const winningThrow = Boolean(
    !reducedMotion &&
    !dealing &&
    view.status === 'finished' &&
    view.winnerId &&
    topCardId &&
    lastPlayingCard.current !== topCardId,
  );
  useEffect(() => {
    if (view.status === 'playing') {
      lastPlayingCard.current = topCardId;
      setImpact('idle');
    }
    if (!winningThrow || impact === 'done') return;
    // Allow the cracks to spread after contact. Don't block the results
    // indefinitely if the browser suspends the animation.
    const id = setTimeout(
      () => setImpact('done'),
      impact === 'landed' ? 1450 : 5000,
    );
    return () => clearTimeout(id);
  }, [view.status, topCardId, winningThrow, impact]);

  const pileCentre = topCardId ? scatterFor(topCardId) : { dx: 0, dy: 0 };

  const nameOf = (playerId: string | null | undefined) =>
    playerId === humanId
      ? 'You'
      : (bots.find((b) => b.id === playerId)?.name ?? 'Someone');

  const winnerId = (() => {
    if (view.status === 'finished') return view.winnerId;
    if (!expired) return null;

    const seats = [
      { id: humanId, count: view.hand.length },
      ...view.opponents.map((o) => ({ id: o.id, count: o.cardCount })),
      ...(view.partner
        ? [{ id: view.partner.id, count: view.partner.hand.length }]
        : []),
    ];
    return seats.reduce((a, b) => (b.count < a.count ? b : a)).id;
  })();

  const winnerName = (() => {
    if (view.status === 'finished' && view.winningTeam !== null) {
      return view.myTeam === view.winningTeam ? 'Your team' : 'Enemy team';
    }
    return winnerId ? nameOf(winnerId) : null;
  })();

  const winnerBot = bots.find((b) => b.id === winnerId);
  const winnerAvatar =
    winnerId === humanId
      ? { avatarId: user.avatarId, image: user.customProfileImage }
      : {
          avatarId: winnerBot?.avatarId ?? AVATARS[0]!.id,
          image: winnerBot?.image ?? null,
        };

  const handleCardClick = (card: EngineCard) => {
    if (gameOver || dealing) return;
    if (isWildCard(card)) {
      setWildCardId(card.id);
    } else if (rules?.sevenZero && card.value === '7') {
      setSwapCardId(card.id);
    } else {
      play(card.id);
    }
  };

  const handButtons = useRef(new Map<string, HTMLButtonElement>());
  const recordOrigin = (id: string) => {
    const el = handButtons.current.get(id);
    const pileEl = pileRef.current;
    if (el && pileEl) {
      const p = pileEl.getBoundingClientRect();
      const c = el.getBoundingClientRect();
      originOverrideRef.current.set(id, {
        x: c.left + c.width / 2 - (p.left + p.width / 2),
        y: c.top + c.height / 2 - (p.top + p.height / 2),
        width: c.width,
      });
    }
  };

  const throwCard = (card: EngineCard) => {
    recordOrigin(card.id);
    handleCardClick(card);
  };

  const seatFor = (seat: {
    bot: { id: string; name: string; avatarId: number; image?: string | null };
  }) => ({
    name: seat.bot.name,
    avatar: AVATARS.find((a) => a.id === seat.bot.avatarId) ?? AVATARS[0]!,
    image: seat.bot.image,
    active: view.currentPlayerId === seat.bot.id && !gameOver,
  });

  const handSize = view.hand.length;

  const slotsFor = (seatIndex: number, cardCount: number) =>
    dealing
      ? Math.min(
          cardCount,
          Math.max(
            reservedPerSeat[seatIndex] ?? 0,
            dealtPerSeat[seatIndex] ?? 0,
          ),
        )
      : cardCount;

  const seatCards = (seatIndex: number, cardCount: number) => {
    const count = slotsFor(seatIndex, cardCount);
    const landed = dealing ? (dealtPerSeat[seatIndex] ?? 0) : Infinity;
    return {
      count,
      hiddenFrom: Math.min(landed, count - (inAirPerSeat[seatIndex] ?? 0)),
    };
  };
  const shownHand = view.hand.slice(0, slotsFor(0, view.hand.length));
  const handHiddenFrom = seatCards(0, view.hand.length).hiddenFrom;
  const handOverlap =
    shownHand.length > 12 ? 0.72 : shownHand.length > 8 ? 0.6 : 0.45;

  const originsRef = useRef(new Map<string, ThrowOrigin>());
  const originOverrideRef = useRef(new Map<string, ThrowOrigin>());

  const pileRef = useRef<HTMLDivElement>(null);
  // The winner's last slot disappears before the discard animation mounts.
  const lastSlots = useRef(new Map<string, ThrowOrigin>());
  useLayoutEffect(() => {
    const pile = pileRef.current;
    const table = pile?.closest('[data-game-table]');
    if (!table || !pile || dealing || view.status !== 'playing') return;
    const measure = () => {
      lastSlots.current.clear();
      const centre = pile.getBoundingClientRect();
      for (const seat of table.querySelectorAll<HTMLElement>(
        '[data-deal-seat]',
      )) {
        const slots = seat.querySelectorAll<HTMLElement>('[data-deal-slot]');
        const slot = slots[0];
        if (!slot || slots.length !== 1) continue;
        const rect = slot.getBoundingClientRect();
        lastSlots.current.set(seat.dataset.dealSeat!, {
          x: rect.left + rect.width / 2 - centre.left,
          y: rect.top + rect.height / 2 - centre.top,
          width: slot.offsetWidth * Number(slot.dataset.scale ?? 1),
          rotation: Number(slot.dataset.rotZ ?? 0),
          pitch: Number(slot.dataset.rotX ?? 0),
          yaw: Number(slot.dataset.rotY ?? 0),
        });
      }
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [view, dealing]);

  const dealGameRef = useRef(-1);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const snapshotRef = useRef<{
    pile: number;
    hand: ReadonlySet<string>;
    counts: ReadonlyMap<string, number>;
  } | null>(null);

  {
    const prev = snapshotRef.current;
    const pile = view.discardPile;
    const appended = prev !== null && pile.length > prev.pile;
    if (prev !== null && pile.length < prev.pile) {
      originsRef.current.clear();
      originOverrideRef.current.clear();
    }
    const vw = typeof window === 'undefined' ? 1280 : window.innerWidth;
    const vh = typeof window === 'undefined' ? 800 : window.innerHeight;
    for (let i = appended ? prev.pile : 0; i < pile.length; i++) {
      const card = pile[i]!;
      if (originsRef.current.has(card.id)) continue;
      const override = originOverrideRef.current.get(card.id);
      if (override !== undefined) {
        originsRef.current.set(card.id, override);
        continue;
      }
      let seat: keyof typeof SEAT_OFFSETS = 'deck';
      if (appended) {
        if (prev.hand.has(card.id)) {
          seat = 'you';
        } else {
          const played = game.events?.find(
            (event) => event.type === 'cardPlayed' && event.card.id === card.id,
          );
          const idx = seatOrder.findIndex((o) =>
            played?.type === 'cardPlayed'
              ? o.id === played.playerId
              : o.cardCount < (prev.counts.get(o.id) ?? o.cardCount),
          );
          const position = slotFor.indexOf(idx);
          if (position === 0) seat = 'left';
          if (position === 1) seat = 'top';
          if (position === 2) seat = 'right';
        }
      }
      const lastSlot =
        winningThrow && card.id === topCardId && lastSlots.current.get(seat);
      if (lastSlot) {
        originsRef.current.set(card.id, lastSlot);
        continue;
      }
      const offset = SEAT_OFFSETS[seat];
      originsRef.current.set(card.id, {
        seat,
        x: offset.x * vw,
        y: offset.y * vh,
      });
    }

    if (prev === null || dealGameRef.current !== gameCount) {
      expectedDealtRef.current =
        view.hand.length + seatOrder.reduce((s, o) => s + o.cardCount, 0);
    }
  }

  useEffect(() => {
    for (const id of originOverrideRef.current.keys()) {
      if (!view.hand.some((card) => card.id === id))
        originOverrideRef.current.delete(id);
    }
    dealGameRef.current = gameCount;
    snapshotRef.current = {
      pile: view.discardPile.length,
      hand: new Set(view.hand.map((c) => c.id)),
      counts: new Map(seatOrder.map((o) => [o.id, o.cardCount])),
    };
  }, [view, gameCount]);

  return (
    <LandscapeGuard>
      <div className="relative h-dvh w-full select-none overflow-hidden">
        <WinterWorld
          className={
            winningThrow && impact === 'landed'
              ? 'slam-shake slam-floor'
              : undefined
          }
        />
        <UnoBurst
          burstKey={unoBurstKey}
          muted={muted}
          volume={settings.volume}
        />
        <TomatoThrow hit={game.skipHit} />

        <div data-game-table className="absolute inset-0 z-10">
          {totalGameTime !== null && (
            <GameTimer
              seconds={secondsLeft}
              className="absolute left-[3%] top-[3%]"
            />
          )}
          <div className="absolute right-[3%] top-[3%] z-30">
            <SettingsButton
              className="size-11!"
              onClick={() => openSheet('settings')}
            />
          </div>

          <div
            data-draw-deck
            className={`absolute left-[30%] top-[10%] ${dealing ? 'invisible' : ''}`}
          >
            <DrawDeck
              count={view.drawPileCount}
              canDraw={canDraw && !mustDraw && !gameOver && !dealing}
              onDraw={draw}
            />
          </div>

          <DrawFlights
            dealing={dealing}
            hand={view.hand}
            opponents={seatOrder}
            gameKey={gameCount}
            humanId={humanId}
            swap={game.events?.find((event) => event.type === 'handsSwapped')}
            discardId={topCardId}
            onFirstLaunch={() => setLaunchedGame(gameCount)}
            muted={muted}
            onDealStart={onDealStart}
            onDealt={onDealt}
            onDrawStart={onDrawStart}
            onDrawLanded={onDrawLanded}
          />

          {topSeat && (
            <>
              <PlayerTile
                {...seatFor(topSeat)}
                playerId={topSeat.bot.id}
                message={opponentChat[topSeat.bot.id]}
                bubbleBeside
                timer={timerFor(topSeat.bot.id)}
                className="absolute left-[39%] top-[clamp(25px,3.6vw,44px)] z-10"
              />
              <div
                data-deal-seat="top"
                className="absolute left-[50%] top-[10%]"
              >
                {partner ? (
                  <PartnerFan
                    cards={partner.hand.slice(
                      0,
                      seatCards(2, partner.hand.length).count,
                    )}
                    hiddenFrom={seatCards(2, partner.hand.length).hiddenFrom}
                  />
                ) : (
                  <TopFan {...seatCards(2, topSeat.opponent.cardCount)} />
                )}
              </div>
            </>
          )}

          {leftSeat && (
            <>
              <PlayerTile
                {...seatFor(leftSeat)}
                playerId={leftSeat.bot.id}
                message={opponentChat[leftSeat.bot.id]}
                timer={timerFor(leftSeat.bot.id)}
                className="absolute left-[5%] top-[38%] z-10"
              />
              <div
                data-deal-seat="left"
                className="absolute left-[20%] top-[40%]"
              >
                <SideFan
                  {...seatCards(1, leftSeat.opponent.cardCount)}
                  side="left"
                />
              </div>
            </>
          )}

          {rightSeat && (
            <>
              <PlayerTile
                {...seatFor(rightSeat)}
                playerId={rightSeat.bot.id}
                message={opponentChat[rightSeat.bot.id]}
                timer={timerFor(rightSeat.bot.id)}
                className="absolute right-[5%] top-[38%] z-10"
              />
              <div
                data-deal-seat="right"
                className="absolute right-[20%] top-[40%]"
              >
                <SideFan
                  {...seatCards(3, rightSeat.opponent.cardCount)}
                  side="right"
                />
              </div>
            </>
          )}

          <div
            ref={pileRef}
            className={`pointer-events-none absolute left-1/2 top-[48%] z-20 -translate-x-1/2 -translate-y-1/2 [--cw:clamp(60px,8vw,104px)] ${winningThrow && impact === 'landed' ? 'slam-shake' : ''}`}
          >
            {!dealing && !winningThrow && (
              <>
                <TurnRing
                  direction={view.direction}
                  color={CARD_COLORS[view.currentColor]}
                />
                <TurnPointer
                  angle={pointer.angle}
                  dx={pileCentre.dx}
                  dy={pileCentre.dy}
                />
              </>
            )}
            {winningThrow && impact === 'landed' && (
              <div
                className="absolute"
                style={{
                  left: `calc(var(--cw) * ${pileCentre.dx})`,
                  top: `calc(var(--cw) * ${pileCentre.dy})`,
                }}
              >
                <LastCardImpact />
                <ChristmasGifts burst />
              </div>
            )}
            <DiscardStack
              onSlam={winningThrow ? onSlam : undefined}
              pile={dealing ? [] : view.discardPile}
              origins={originsRef.current}
            />
          </div>

          <div className="absolute left-1/2 top-[64%] flex -translate-x-1/2 flex-col items-center gap-2">
            {view.isYourTurn &&
              !autoPlayed &&
              !gameOver &&
              !dealing &&
              (pendingDraw || canChallenge || canPass) && (
                <div className="flex items-center gap-2">
                  {pendingDraw && !mustDraw && (
                    <TextButton className="h-9 min-w-24 text-sm" onClick={draw}>
                      Draw {pendingDraw.count}
                    </TextButton>
                  )}
                  {canChallenge && (
                    <TextButton
                      className="h-9 min-w-24 text-sm"
                      onClick={challenge}
                    >
                      Challenge
                    </TextButton>
                  )}
                  {canPass && (
                    <TextButton className="h-9 min-w-24 text-sm" onClick={pass}>
                      Pass
                    </TextButton>
                  )}
                </div>
              )}
          </div>

          <div
            data-deal-seat="you"
            className="absolute bottom-0 left-1/2 flex -translate-x-1/2 translate-y-[28%] items-end [--cw:clamp(76px,11vw,150px)]"
          >
            {shownHand.map((card, i) => {
              const playable =
                playableCardIds.has(card.id) && !gameOver && !dealing;
              return (
                <motion.button
                  key={card.id}
                  type="button"
                  ref={(el) => {
                    if (el) handButtons.current.set(card.id, el);
                    else handButtons.current.delete(card.id);
                  }}
                  layout={reducedMotion ? false : 'position'}
                  drag={playable}
                  dragSnapToOrigin
                  dragElastic={0.2}
                  onDragStart={() => setDraggingId(card.id)}
                  onDragEnd={(_, info) => {
                    setDraggingId(null);
                    if (info.offset.y < -80 || info.velocity.y < -500) {
                      throwCard(card);
                    }
                  }}
                  whileDrag={!reducedMotion ? { scale: 1.08 } : undefined}

                  initial={false}
                  animate={{ y: playable ? -18 : 0, opacity: 1 }}
                  whileHover={
                    playable && !reducedMotion ? { y: -34 } : undefined
                  }
                  transition={{ duration: 0.2 }}
                  onTap={() => throwCard(card)}
                  disabled={!playable}
                  aria-label={`Play ${cardLabel(card)}`}
                  className={`block shrink-0 rounded-xl outline-none focus-visible:ring-4 focus-visible:ring-white disabled:cursor-default ${
                    view.isYourTurn && !playable && !dealing
                      ? 'brightness-75'
                      : ''
                  } ${playable ? 'cursor-grab active:cursor-grabbing' : ''}`}
                  data-deal-slot={i}
                  style={{
                    visibility: i >= handHiddenFrom ? 'hidden' : undefined,
                    marginLeft:
                      i === 0 ? 0 : `calc(var(--cw) * -${handOverlap})`,
                    zIndex: draggingId === card.id ? 60 : i,
                    touchAction: playable ? 'none' : undefined,
                  }}
                >
                  <CardBase
                    {...toCardBaseProps(card)}
                    className={`block w-(--cw)! ${
                      playable
                        ? 'playable-glow'
                        : 'drop-shadow-[-4px_0_6px_rgba(0,0,0,0.3)]!'
                    }`}
                  />
                </motion.button>
              );
            })}
          </div>

          <div className="absolute bottom-[4%] left-[16%] z-20">
            <PlayerTile
              playerId={humanId}
              message={
                chatMessage
                  ? { text: chatMessage, key: chatMessageKey }
                  : undefined
              }
              name={user.name}
              avatar={humanAvatar}
              image={user.customProfileImage}
              active={view.isYourTurn && !gameOver}
              timer={timerFor(humanId)}
              isYou
            />
            <ChatButton
              onClick={() => setChatOpen((o) => !o)}
              className="absolute -left-14 top-[30%]"
            />
            {chatOpen && (
              <div className="absolute bottom-full left-[-60%] mb-3 flex max-h-[68dvh] w-56 overflow-y-auto flex-col gap-1 rounded-2xl border-2 border-[#2b7fd0] bg-white/95 p-2 shadow-lg">
                <div className="grid shrink-0 grid-cols-4 gap-1 border-b-2 border-[#dff1ff] pb-1">
                  {reactions.map((reaction) => (
                    <button
                      key={reaction.text}
                      type="button"
                      aria-label={`React with ${reaction.label}`}
                      onClick={() => {
                        setChatMessage(reaction.text);
                        setChatMessageKey((k) => k + 1);
                        setChatOpen(false);
                        sendChat(reaction.text);
                      }}
                      className="size-12 cursor-pointer rounded-xl p-1 transition-transform motion-safe:hover:scale-110 hover:bg-[#dff1ff]"
                    >
                      <EmojiReaction reaction={reaction} />
                    </button>
                  ))}
                </div>
                {QUICK_CHAT.map((msg) => (
                  <button
                    key={msg}
                    type="button"
                    onClick={() => {
                      setChatMessage(msg);
                      setChatMessageKey((k) => k + 1);
                      setChatOpen(false);
                      sendChat(msg);
                      const sound = CHAT_SOUNDS[msg];
                      if (sound && !muted) playSound(sound);
                    }}
                    className="cursor-pointer whitespace-nowrap rounded-xl px-3 py-1 text-left text-sm font-black text-[#1769d6] hover:bg-[#dff1ff]"
                  >
                    {msg}
                  </button>
                ))}
              </div>
            )}
          </div>

          <CallUnoButton
            called={unoCalled}
            onClick={() => {
              callUno();
              fireUnoBurst(humanId);
            }}
            disabled={
              (!view.isYourTurn && playableCardIds.size === 0) ||
              autoPlayed ||
              gameOver ||
              handSize !== 2 ||
              unoCalled
            }
            className="absolute bottom-[4%] right-[10%] z-20"
          />

          <AnimatePresence>
            {!gameOver && !dealing && (canCatch || canCallUnoLate) && (
              <motion.div
                key={canCatch ? 'catch' : 'late'}
                initial={reducedMotion ? false : { scale: 0.6, opacity: 0 }}
                animate={{ scale: [1, 1.08, 1], opacity: 1 }}
                exit={{ scale: 0.6, opacity: 0 }}
                transition={{
                  scale: { repeat: Infinity, duration: 0.8 },
                  opacity: { duration: 0.15 },
                }}
                className="absolute bottom-[24%] right-[9%] z-30"
              >
                {canCatch ? (
                  <KitButton
                    variant="red"
                    size="md"
                    onClick={() => {
                      catchUno?.();
                      if (!muted) playSound('uno');
                    }}
                  >
                    Catch!
                  </KitButton>
                ) : (
                  <KitButton
                    variant="gold"
                    size="md"
                    onClick={() => {
                      callUnoLate?.();
                      fireUnoBurst(humanId);
                    }}
                  >
                    Say UNO!
                  </KitButton>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          {rules && (
            <div className="absolute left-[3%] top-[13%] z-20 flex max-w-[22%] flex-wrap gap-1.5">
              {RULE_TAGS.filter(([key]) => rules[key] === true).map(
                ([key, label]) => (
                  <Tag key={key} className="px-2 py-0.5 text-[10px]">
                    {label}
                  </Tag>
                ),
              )}
            </div>
          )}
        </div>

        <AnimatePresence>
          {autoPlayed && !gameOver && (
            <motion.div
              initial={reducedMotion ? false : { y: -20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -20, opacity: 0 }}
              className="absolute left-1/2 top-[30%] z-40 flex -translate-x-1/2 flex-col items-center gap-2 rounded-2xl border-2 border-[#0e4a9e] bg-linear-to-b from-[#4fb0ff] to-[#1769d6] px-6 py-3 shadow-[0_4px_10px_rgba(0,0,0,0.35)]"
              role="status"
            >
              <span className="whitespace-nowrap font-display text-lg font-black uppercase italic text-white [text-shadow:0_2px_0_rgba(0,0,0,0.35)]">
                Played by Computer
              </span>
              <TextButton
                className="h-9 min-w-24 text-sm"
                onClick={resumeControl}
              >
                Cancel
              </TextButton>
            </motion.div>
          )}
        </AnimatePresence>

        {wildCardId && (
          <ColorPicker
            onPick={(color) => {
              recordOrigin(wildCardId);
              play(wildCardId, color);
              setWildCardId(null);
            }}
            onCancel={() => {
              originOverrideRef.current.delete(wildCardId);
              setWildCardId(null);
            }}
          />
        )}

        {swapCardId && (
          <SwapPicker
            targets={[
              ...view.opponents.map((o) => ({ id: o.id, count: o.cardCount })),
              ...(partner
                ? [{ id: partner.id, count: partner.hand.length }]
                : []),
            ].map(({ id, count }) => {
              const bot = bots.find((b) => b.id === id);
              return {
                id,
                name: bot?.name ?? 'Player',
                avatarId: bot?.avatarId ?? AVATARS[0]!.id,
                image: bot?.image ?? null,
                cardCount: count,
              };
            })}
            onPick={(target) => {
              recordOrigin(swapCardId);
              play(swapCardId, undefined, target);
              setSwapCardId(null);
            }}
            onCancel={() => {
              originOverrideRef.current.delete(swapCardId);
              setSwapCardId(null);
            }}
          />
        )}

        {gameOver &&
          (!winningThrow || impact === 'done') &&
          winnerName &&
          !hideGameOver && (
            <GameOverModal
              won={
                view.winningTeam !== null
                  ? view.myTeam === view.winningTeam
                  : view.winnerId === humanId
              }
              winnerName={winnerName}
              winnerAvatar={winnerAvatar}
              onHome={() =>
                router.push(
                  tournamentId ? `/tournament/${tournamentId}` : '/menu',
                )
              }
              homeLabel={tournamentId ? 'Bracket' : undefined}
              rematch={rematch}
            />
          )}
      </div>
    </LandscapeGuard>
  );
};

export default GameScreen;
