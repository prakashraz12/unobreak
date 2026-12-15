import type { UnoRules } from './rules.js';

export type Color = 'red' | 'yellow' | 'green' | 'blue';

export type CardValue =
  | '0'
  | '1'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | 'skip'
  | 'reverse'
  | 'draw2'
  | 'wild'
  | 'wild4'
  /** House rule "special cards": every other player loses a turn. */
  | 'skipAll'
  /** House rule "special cards": wild that reshuffles and re-deals all hands. */
  | 'shuffle';

export interface Card {
  id: string;
  color: Color | null;
  value: CardValue;
}

export interface PlayerState {
  id: string;
  hand: Card[];
}

export interface PendingDraw {
  count: number;
  type: 'draw2' | 'wild4';
  challenge: { playerId: string; colorBefore: Color } | null;
}

export interface GameState {
  rules: UnoRules;
  players: PlayerState[];

  teams: number[] | null;

  winningTeam: number | null;
  drawPile: Card[];

  discardPile: Card[];
  currentColor: Color;
  currentPlayerIndex: number;
  direction: 1 | -1;
  pendingDraw: PendingDraw | null;

  drawnCardId: string | null;
  /**
   * A player who went down to one card without calling UNO (catch-UNO
   * rule). Anyone else may catch them until the next turn action; they can
   * still save themselves by calling late. Absent on legacy states.
   */
  unoExposed?: string | null;
  status: 'playing' | 'finished';
  winnerId: string | null;
  seed: number;
}

export type GameAction =
  | {
      type: 'play';
      playerId: string;
      cardId: string;
      chosenColor?: Color;
      callUno?: boolean;
      /** 7-0 rule: whose hand to swap with when playing a 7. */
      swapWith?: string;
    }
  | { type: 'draw'; playerId: string }
  | { type: 'pass'; playerId: string }
  | { type: 'challenge'; playerId: string }
  | { type: 'timeout'; playerId: string }
  /** Catch-UNO: point out a player who forgot to call UNO. Any time. */
  | { type: 'catch'; playerId: string }
  /** Catch-UNO: the exposed player calls UNO late, before being caught. */
  | { type: 'callUno'; playerId: string };

export type GameEvent =
  | { type: 'cardPlayed'; playerId: string; card: Card; chosenColor?: Color }
  | { type: 'cardsDrawn'; playerId: string; count: number }
  | { type: 'turnTimeout'; playerId: string }
  | { type: 'unoPenalty'; playerId: string; count: number }
  | { type: 'unoCalled'; playerId: string }
  | {
      type: 'challengeResolved';
      challengerId: string;
      targetId: string;
      success: boolean;
    }
  | { type: 'directionChanged'; direction: 1 | -1 }
  | { type: 'turnSkipped'; playerId: string }
  | { type: 'turnChanged'; playerId: string }
  | { type: 'gameOver'; winnerId: string; winningTeam: number | null }
  | { type: 'unoExposed'; playerId: string }
  | { type: 'unoCaught'; catcherId: string; targetId: string; count: number }
  | { type: 'jumpIn'; playerId: string }
  | { type: 'handsSwapped'; playerId: string; targetId: string }
  | { type: 'handsRotated'; direction: 1 | -1 }
  | { type: 'handsShuffled'; playerId: string };

export type ActionResult =
  | { ok: true; state: GameState; events: GameEvent[] }
  | { ok: false; error: string };
