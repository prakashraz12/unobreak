import { isWildCard } from './deck.js';
import type { Card, GameAction, GameState } from './types.js';

function topCard(state: GameState): Card {
  return state.discardPile[state.discardPile.length - 1]!;
}

export function matchesTop(state: GameState, card: Card): boolean {
  if (isWildCard(card)) return true;
  return (
    card.color === state.currentColor || card.value === topCard(state).value
  );
}

export function canPlayCard(state: GameState, card: Card): boolean {
  if (state.status !== 'playing') return false;
  if (state.drawnCardId !== null) {
    return card.id === state.drawnCardId && matchesTop(state, card);
  }
  if (state.pendingDraw !== null) {
    if (!state.rules.allowStacking) return false;
    return (
      (state.pendingDraw.type === 'draw2' && card.value === 'draw2') ||
      (state.pendingDraw.type === 'wild4' && card.value === 'wild4')
    );
  }
  return matchesTop(state, card);
}

/**
 * Jump-in rule: an exact copy (same colour and value) of the top card may be
 * played out of turn. Never wilds, never while a draw penalty is pending or
 * the current player is mid-draw.
 */
export function canJumpIn(state: GameState, card: Card): boolean {
  if (state.status !== 'playing' || !state.rules.allowJumpIn) return false;
  if (state.pendingDraw !== null || state.drawnCardId !== null) return false;
  const top = topCard(state);
  return (
    card.color !== null &&
    top.color !== null &&
    card.color === top.color &&
    card.value === top.value
  );
}

function playerIndex(state: GameState, playerId: string): number {
  return state.players.findIndex((p) => p.id === playerId);
}

export function hasPlayableCard(state: GameState, hand: Card[]): boolean {
  return hand.some((c) => matchesTop(state, c));
}

function validatePlay(
  state: GameState,
  action: Extract<GameAction, { type: 'play' }>,
  card: Card,
): string | null {
  const isWild = isWildCard(card);
  if (isWild && action.chosenColor === undefined) {
    return 'Wild cards require a chosenColor';
  }
  if (!isWild && action.chosenColor !== undefined) {
    return 'chosenColor is only allowed on wild cards';
  }
  const swaps = state.rules.sevenZero === true && card.value === '7';
  if (swaps) {
    const target = state.players.find((p) => p.id === action.swapWith);
    if (!target || target.id === action.playerId) {
      return 'Choose a player to swap hands with';
    }
  } else if (action.swapWith !== undefined) {
    return 'swapWith is only allowed on a 7';
  }
  return null;
}

export function validateAction(
  state: GameState,
  action: GameAction,
): string | null {
  if (state.status !== 'playing') return 'Game is finished';
  const idx = playerIndex(state, action.playerId);
  if (idx === -1) return 'Unknown player';
  const player = state.players[idx]!;
  const exposed = state.unoExposed ?? null;

  // Out-of-turn actions first: catching, late UNO calls and jump-ins.
  switch (action.type) {
    case 'catch':
      if (exposed === null) return 'Nothing to catch';
      if (exposed === action.playerId) return 'You cannot catch yourself';
      return null;
    case 'callUno':
      if (exposed !== action.playerId) return 'Nothing to call';
      return null;
    case 'play':
      if (idx !== state.currentPlayerIndex) {
        const card = player.hand.find((c) => c.id === action.cardId);
        if (!card) return 'Card not in hand';
        if (!canJumpIn(state, card)) return 'Not your turn';
        return validatePlay(state, action, card);
      }
      break;
  }

  if (idx !== state.currentPlayerIndex) return 'Not your turn';

  switch (action.type) {
    case 'play': {
      const card = player.hand.find((c) => c.id === action.cardId);
      if (!card) return 'Card not in hand';
      const error = validatePlay(state, action, card);
      if (error !== null) return error;
      if (!canPlayCard(state, card)) return 'Card is not playable';
      return null;
    }
    case 'draw': {
      if (state.pendingDraw !== null) return null;
      if (state.drawnCardId !== null) return 'Already drew a card';
      if (
        !state.rules.drawAfterPlayableCard &&
        hasPlayableCard(state, player.hand)
      ) {
        return 'You have a playable card';
      }
      return null;
    }
    case 'pass': {
      if (state.drawnCardId === null) return 'Nothing to pass';
      return null;
    }
    case 'challenge': {
      if (
        state.pendingDraw?.type !== 'wild4' ||
        state.pendingDraw.challenge === null
      ) {
        return 'Nothing to challenge';
      }
      return null;
    }
    case 'timeout': {
      return null;
    }
  }
  return null;
}
