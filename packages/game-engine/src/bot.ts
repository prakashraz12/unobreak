import { isWildCard } from './deck.js';
import { canJumpIn, canPlayCard } from './validate-move.js';
import type { Card, Color, GameAction, GameState } from './types.js';

const COLORS: Color[] = ['red', 'yellow', 'green', 'blue'];
const ACTION_VALUES = new Set(['skip', 'skipAll', 'reverse', 'draw2']);

function mostHeldColor(hand: Card[]): Color {
  const counts = new Map<Color, number>();
  for (const card of hand) {
    if (card.color !== null)
      counts.set(card.color, (counts.get(card.color) ?? 0) + 1);
  }
  let best: Color = 'red';
  let bestCount = -1;
  for (const color of COLORS) {
    const count = counts.get(color) ?? 0;
    if (count > bestCount) {
      best = color;
      bestCount = count;
    }
  }
  return best;
}

function rank(card: Card, currentColor: Color): number {
  if (card.color !== null && ACTION_VALUES.has(card.value)) return 0;
  if (card.color === currentColor) return 1;
  if (card.value === 'wild') return 2;
  if (card.value === 'shuffle') return 3;
  if (card.value === 'wild4') return 4;
  return 5;
}

export function chooseBotAction(
  state: GameState,
  playerId: string,
): GameAction {
  const player = state.players.find((p) => p.id === playerId);
  if (!player || state.status !== 'playing') {
    return { type: 'draw', playerId };
  }

  if (state.pendingDraw !== null) {
    const stack = player.hand.find((c) => canPlayCard(state, c));
    if (stack) return playAction(state, playerId, stack, player.hand);
    return { type: 'draw', playerId };
  }

  if (state.drawnCardId !== null) {
    const drawn = player.hand.find((c) => c.id === state.drawnCardId);
    if (drawn && canPlayCard(state, drawn)) {
      return playAction(state, player.id, drawn, player.hand);
    }
    return { type: 'pass', playerId };
  }

  const playable = player.hand.filter((c) => canPlayCard(state, c));
  if (playable.length === 0) return { type: 'draw', playerId };

  playable.sort(
    (a, b) => rank(a, state.currentColor) - rank(b, state.currentColor),
  );
  return playAction(state, player.id, playable[0]!, player.hand);
}

function playAction(
  state: GameState,
  playerId: string,
  card: Card,
  hand: Card[],
): GameAction {
  const action: GameAction = { type: 'play', playerId, cardId: card.id };
  if (isWildCard(card)) {
    action.chosenColor = mostHeldColor(hand);
  }
  if (state.rules.sevenZero === true && card.value === '7') {
    action.swapWith = swapTarget(state, playerId);
  }
  if (hand.length === 2) action.callUno = true;
  return action;
}

/** 7-0 rule: swap with the opponent holding the fewest cards. */
function swapTarget(state: GameState, playerId: string): string {
  const me = state.players.findIndex((p) => p.id === playerId);
  const myTeam = state.teams?.[me] ?? null;
  const candidates = state.players.filter(
    (p, i) =>
      p.id !== playerId && (myTeam === null || state.teams?.[i] !== myTeam),
  );
  const pool = candidates.length
    ? candidates
    : state.players.filter((p) => p.id !== playerId);
  return pool.reduce((a, b) => (b.hand.length < a.hand.length ? b : a)).id;
}

/**
 * A bot holding an exact copy of the top card jumps in with it (jump-in
 * rule). Returns null when it has nothing to jump in with.
 */
export function chooseBotJumpIn(
  state: GameState,
  playerId: string,
): GameAction | null {
  const player = state.players.find((p) => p.id === playerId);
  if (!player || state.players[state.currentPlayerIndex]?.id === playerId) {
    return null;
  }
  const card = player.hand.find((c) => canJumpIn(state, c));
  return card ? playAction(state, playerId, card, player.hand) : null;
}
