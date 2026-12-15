/** What a day of play adds up to, for one user (UTC day). */
export interface DayTally {
  played: number;
  wins: number;
  wild4Wins: number;
  teamWins: number;
}

export interface MissionDef {
  id: string;
  title: string;
  goal: number;
  reward: number;
  metric: keyof DayTally;
}

/** Daily missions — the same set every day, progress resets at UTC midnight. */
export const MISSIONS: readonly MissionDef[] = [
  { id: 'play3', title: 'Play 3 games', goal: 3, reward: 30, metric: 'played' },
  { id: 'win1', title: 'Win a game', goal: 1, reward: 40, metric: 'wins' },
  { id: 'win3', title: 'Win 3 games', goal: 3, reward: 120, metric: 'wins' },
  {
    id: 'wild4',
    title: 'Win with a +4 as your last card',
    goal: 1,
    reward: 100,
    metric: 'wild4Wins',
  },
  {
    id: 'team',
    title: 'Win a team game',
    goal: 1,
    reward: 60,
    metric: 'teamWins',
  },
];

/** Standard Elo: rating change for A after a game against B. */
export function eloDelta(
  ratingA: number,
  ratingB: number,
  scoreA: 0 | 1,
  k = 32,
): number {
  const expected = 1 / (1 + 10 ** ((ratingB - ratingA) / 400));
  return Math.round(k * (scoreA - expected));
}

/** Current and best run of consecutive wins, newest result first. */
export function streaks(resultsNewestFirst: boolean[]): {
  current: number;
  best: number;
} {
  let current = 0;
  while (current < resultsNewestFirst.length && resultsNewestFirst[current]) {
    current++;
  }
  let best = 0;
  let run = 0;
  for (const won of resultsNewestFirst) {
    run = won ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return { current, best };
}

export const utcDay = (d = new Date()) => d.toISOString().slice(0, 10);
