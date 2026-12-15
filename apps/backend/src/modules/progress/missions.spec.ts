import { describe, expect, it } from 'vitest';
import { eloDelta, MISSIONS, streaks } from './missions.ts';

describe('eloDelta', () => {
  it('even match moves 16 each way', () => {
    expect(eloDelta(1000, 1000, 1)).toBe(16);
    expect(eloDelta(1000, 1000, 0)).toBe(-16);
  });
  it('beating a stronger player pays more', () => {
    expect(eloDelta(1000, 1400, 1)).toBeGreaterThan(eloDelta(1400, 1000, 1));
  });
});

describe('streaks', () => {
  it('counts the current run and the best run', () => {
    expect(streaks([true, true, false, true, true, true])).toEqual({
      current: 2,
      best: 3,
    });
    expect(streaks([])).toEqual({ current: 0, best: 0 });
  });
});

describe('MISSIONS', () => {
  it('ids are unique and fit the column', () => {
    const ids = MISSIONS.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id.length).toBeLessThanOrEqual(32);
  });
});
