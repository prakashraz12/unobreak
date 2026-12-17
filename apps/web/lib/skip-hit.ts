/** A Skip card landed: who threw it and whose turn(s) it cost. */
export interface SkipHit {
  fromId: string;
  targetIds: string[];
  key: number;
}

type LooseEvent = {
  type: string;
  playerId?: string;
  card?: { value: string };
};

/**
 * Reads one action's events for a Skip (or Skip-all) play and the
 * `turnSkipped` events it produced. Returns null when nobody was skipped.
 */
export const skipHitFrom = (events: readonly LooseEvent[]): SkipHit | null => {
  let fromId: string | null = null;
  const targetIds: string[] = [];
  for (const event of events) {
    if (
      event.type === 'cardPlayed' &&
      (event.card?.value === 'skip' || event.card?.value === 'skipAll')
    ) {
      fromId = event.playerId ?? null;
    }
    if (event.type === 'turnSkipped' && event.playerId && fromId) {
      targetIds.push(event.playerId);
    }
  }
  return fromId && targetIds.length
    ? { fromId, targetIds, key: Date.now() }
    : null;
};
