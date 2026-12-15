import { describe, expect, it } from 'vitest';
import { chooseBotAction, chooseBotJumpIn } from './bot.js';
import { createDeck } from './deck.js';
import { applyAction, createGame } from './game.js';
import { classicRules, rulesFrom } from './rules.js';
import { canJumpIn } from './validate-move.js';
import type { Card, Color, CardValue, GameState } from './types.js';

const card = (id: string, color: Color | null, value: CardValue): Card => ({
  id,
  color,
  value,
});

const three = (overrides: Partial<GameState> = {}): GameState => ({
  rules: { ...classicRules },
  players: [
    { id: 'a', hand: [card('a1', 'red', '1'), card('a2', 'blue', '9')] },
    {
      id: 'b',
      hand: [
        card('b1', 'red', '5'),
        card('b2', 'green', '2'),
        card('b3', 'green', '3'),
      ],
    },
    { id: 'c', hand: [card('c1', 'yellow', '4'), card('c2', 'yellow', '6')] },
  ],
  drawPile: Array.from({ length: 10 }, (_, i) =>
    card(`d${i}`, 'green', String(i % 10) as CardValue),
  ),
  discardPile: [card('top', 'red', '5')],
  currentColor: 'red',
  currentPlayerIndex: 0,
  direction: 1,
  pendingDraw: null,
  drawnCardId: null,
  unoExposed: null,
  status: 'playing',
  winnerId: null,
  teams: null,
  winningTeam: null,
  seed: 1,
  ...overrides,
});

const ok = (r: ReturnType<typeof applyAction>) => {
  if (!r.ok) throw new Error(r.error);
  return r;
};

describe('rulesFrom', () => {
  it('only accepts known toggles and allowed times', () => {
    const rules = rulesFrom({
      toggles: { allowStacking: true, bogus: true } as never,
      totalGameTime: 999,
      turnTimeLimit: 10,
    });
    expect(rules.allowStacking).toBe(true);
    expect(rules).not.toHaveProperty('bogus');
    expect(rules.totalGameTime).toBe(classicRules.totalGameTime);
    expect(rules.turnTimeLimit).toBe(10);
    expect(rulesFrom(null)).toEqual(classicRules);
  });
});

describe('catch UNO', () => {
  const rules = { ...classicRules, unoCatch: true };

  it('forgetting UNO exposes instead of auto-penalising', () => {
    const r = ok(
      applyAction(three({ rules }), {
        type: 'play',
        playerId: 'a',
        cardId: 'a1',
      }),
    );
    expect(r.state.unoExposed).toBe('a');
    expect(r.state.players[0]!.hand).toHaveLength(1);
  });

  it('anyone else can catch, out of turn; the target draws 2', () => {
    const exposed = ok(
      applyAction(three({ rules }), {
        type: 'play',
        playerId: 'a',
        cardId: 'a1',
      }),
    ).state;
    expect(applyAction(exposed, { type: 'catch', playerId: 'a' }).ok).toBe(
      false,
    );
    const r = ok(applyAction(exposed, { type: 'catch', playerId: 'c' }));
    expect(r.state.players[0]!.hand).toHaveLength(3);
    expect(r.state.unoExposed).toBeNull();
    expect(r.state.currentPlayerIndex).toBe(exposed.currentPlayerIndex);
    expect(r.events[0]).toEqual({
      type: 'unoCaught',
      catcherId: 'c',
      targetId: 'a',
      count: 2,
    });
  });

  it('a late call saves you; the next turn action closes the window', () => {
    const exposed = ok(
      applyAction(three({ rules }), {
        type: 'play',
        playerId: 'a',
        cardId: 'a1',
      }),
    ).state;
    const saved = ok(applyAction(exposed, { type: 'callUno', playerId: 'a' }));
    expect(saved.state.unoExposed).toBeNull();
    const moved = ok(
      applyAction(exposed, { type: 'play', playerId: 'b', cardId: 'b1' }),
    );
    expect(moved.state.unoExposed).toBeNull();
    expect(applyAction(moved.state, { type: 'catch', playerId: 'c' }).ok).toBe(
      false,
    );
  });
});

describe('jump-in', () => {
  const rules = { ...classicRules, allowJumpIn: true };

  it('an identical card plays out of turn and the turn continues from there', () => {
    const state = three({ rules });
    expect(canJumpIn(state, state.players[1]!.hand[0]!)).toBe(true);
    const r = ok(
      applyAction(state, { type: 'play', playerId: 'b', cardId: 'b1' }),
    );
    expect(r.events[0]).toEqual({ type: 'jumpIn', playerId: 'b' });
    expect(r.state.currentPlayerIndex).toBe(2);
  });

  it('only exact copies, and only with the rule on', () => {
    const state = three({ rules });
    expect(
      applyAction(state, { type: 'play', playerId: 'b', cardId: 'b2' }).ok,
    ).toBe(false);
    expect(
      applyAction(three(), { type: 'play', playerId: 'b', cardId: 'b1' }).ok,
    ).toBe(false);
  });

  it('bots jump in when they can', () => {
    expect(chooseBotJumpIn(three({ rules }), 'b')).toMatchObject({
      type: 'play',
      cardId: 'b1',
    });
    expect(chooseBotJumpIn(three({ rules }), 'c')).toBeNull();
  });
});

describe('7-0', () => {
  const rules = { ...classicRules, sevenZero: true };

  it('a 7 swaps hands with the chosen player', () => {
    const state = three({ rules });
    state.players[0]!.hand.push(card('a7', 'red', '7'));
    expect(
      applyAction(state, { type: 'play', playerId: 'a', cardId: 'a7' }).ok,
    ).toBe(false);
    const r = ok(
      applyAction(state, {
        type: 'play',
        playerId: 'a',
        cardId: 'a7',
        swapWith: 'b',
      }),
    );
    expect(r.state.players[0]!.hand.map((c) => c.id)).toEqual([
      'b1',
      'b2',
      'b3',
    ]);
    expect(r.state.players[1]!.hand.map((c) => c.id)).toEqual(['a1', 'a2']);
  });

  it('a 0 passes every hand on in play direction', () => {
    const state = three({ rules });
    state.players[0]!.hand.push(card('a0', 'red', '0'));
    const r = ok(
      applyAction(state, { type: 'play', playerId: 'a', cardId: 'a0' }),
    );
    // a's remaining hand went to b, b's to c, c's to a.
    expect(r.state.players[1]!.hand.map((c) => c.id)).toEqual(['a1', 'a2']);
    expect(r.state.players[0]!.hand.map((c) => c.id)).toEqual(['c1', 'c2']);
  });

  it('bots pick the opponent with the fewest cards', () => {
    const state = three({ rules });
    state.players[0]!.hand = [card('a7', 'red', '7'), card('a2', 'blue', '9')];
    state.players[1]!.hand.push(card('b4', 'green', '4'));
    expect(chooseBotAction(state, 'a')).toMatchObject({
      cardId: 'a7',
      swapWith: 'c',
    });
  });
});

describe('special cards', () => {
  it('the deck gains 4 Skip-All and 4 Shuffle cards only with the rule', () => {
    expect(createDeck()).toHaveLength(108);
    const deck = createDeck({ specialCards: true });
    expect(deck).toHaveLength(116);
    expect(deck.filter((c) => c.value === 'skipAll')).toHaveLength(4);
    expect(deck.filter((c) => c.value === 'shuffle')).toHaveLength(4);
    const game = createGame({
      playerIds: ['a', 'b'],
      rules: { ...classicRules, specialCards: true },
      seed: 9,
    });
    expect(game.drawPile.length + 15).toBe(116);
  });

  it('Skip-All gives the same player another turn', () => {
    const state = three({ rules: { ...classicRules, specialCards: true } });
    state.players[0]!.hand.push(card('sa', 'red', 'skipAll'));
    const r = ok(
      applyAction(state, { type: 'play', playerId: 'a', cardId: 'sa' }),
    );
    expect(r.state.currentPlayerIndex).toBe(0);
    expect(r.events.filter((e) => e.type === 'turnSkipped')).toHaveLength(2);
  });

  it('Shuffle re-deals every card evenly and sets the colour', () => {
    const state = three({ rules: { ...classicRules, specialCards: true } });
    state.players[0]!.hand.push(card('sh', null, 'shuffle'));
    const before = state.players.flatMap((p) => p.hand).length - 1;
    const r = ok(
      applyAction(state, {
        type: 'play',
        playerId: 'a',
        cardId: 'sh',
        chosenColor: 'blue',
      }),
    );
    const sizes = r.state.players.map((p) => p.hand.length);
    expect(sizes.reduce((x, y) => x + y)).toBe(before);
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
    expect(r.state.currentColor).toBe('blue');
    expect(r.state.unoExposed).toBeNull();
  });
});
