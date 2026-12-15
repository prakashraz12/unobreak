import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import type { GameState } from '@repo/game-engine';
import type { GameSession } from '../game-session/game-session.entity.ts';
import type { User } from '../user/user.entity.ts';
import {
  FINAL_DELAY_MS,
  splitTables,
  tableWinner,
  TournamentService,
  type Entrant,
} from './tournament.service.ts';

const user = (id: number): User =>
  ({
    id,
    userId: 1000 + id,
    name: `P${id}`,
    avatarId: 1,
    customProfileImage: null,
  }) as User;

const entrant = (id: number): Entrant => ({
  id,
  userId: 1000 + id,
  name: `P${id}`,
  avatarId: 1,
  image: null,
});

const identity = <T>(xs: T[]) => xs;

describe('splitTables', () => {
  it('splits humans evenly and fills bots', () => {
    const [a, b] = splitTables([1, 2, 3, 4, 5].map(entrant), identity);
    expect(a.filter((s) => s.entrant)).toHaveLength(3);
    expect(b.filter((s) => s.entrant)).toHaveLength(2);
    expect(a).toHaveLength(4);
    expect(b).toHaveLength(4);
    const ids = [...a, ...b].map((s) => s.playerId);
    expect(new Set(ids).size).toBe(8);
  });

  it('seats eight humans with no bots', () => {
    const [a, b] = splitTables([1, 2, 3, 4, 5, 6, 7, 8].map(entrant), identity);
    expect([...a, ...b].every((s) => s.entrant)).toBe(true);
  });
});

describe('tableWinner', () => {
  const hand = (n: number) => Array.from({ length: n }, () => ({}));
  it('uses the engine winner', () => {
    expect(
      tableWinner({ winnerId: 'x', players: [] } as unknown as GameState),
    ).toBe('x');
  });
  it('falls back to the fewest cards, earliest seat on ties', () => {
    const state = {
      winnerId: null,
      players: [
        { id: 'a', hand: hand(3) },
        { id: 'b', hand: hand(2) },
        { id: 'c', hand: hand(2) },
      ],
    } as unknown as GameState;
    expect(tableWinner(state)).toBe('b');
  });
});

describe('TournamentService', () => {
  let finished: (s: GameSession) => Promise<void>;
  let sessionSeq = 0;
  const emitted: { pk: number; event: string; payload: unknown }[] = [];
  const created: { botIds: string[]; seats: unknown; players: number[] }[] = [];

  const sessionService = {
    onFinished: (fn: typeof finished) => (finished = fn),
    createSession: vi.fn(
      async (
        match: { players: User[]; seats: (number | null)[] | null },
        botIds: string[],
      ) => {
        const playerIds = match.seats
          ? (() => {
              const q = [...botIds];
              return match.seats.map((pk) =>
                pk === null ? q.shift()! : String(pk),
              );
            })()
          : [...match.players.map((p) => String(p.id)), ...botIds];
        return {
          id: ++sessionSeq,
          state: { players: playerIds.map((id) => ({ id, hand: [] })) },
        } as unknown as GameSession;
      },
    ),
  };
  const matchService = {
    createTableMatch: vi.fn(
      async (o: { playerPks: number[]; seats: (number | null)[] | null }) => {
        created.push({ botIds: [], seats: o.seats, players: o.playerPks });
        return { players: o.playerPks.map(user), seats: o.seats };
      },
    ),
  };
  const runtime = {
    onAbandoned: vi.fn(),
    tagTournament: vi.fn(),
    untagTournament: vi.fn(),
    broadcastViews: vi.fn(async () => {}),
    runBots: vi.fn(async () => {}),
  };
  const realtime = {
    toUserIfOnline: (pk: number, event: string, payload: unknown) => {
      emitted.push({ pk, event, payload });
      return true;
    },
  };

  let svc: TournamentService;
  beforeEach(() => {
    vi.useFakeTimers();
    sessionSeq = 0;
    emitted.length = 0;
    created.length = 0;
    svc = new TournamentService(
      sessionService as never,
      matchService as never,
      runtime as never,
      realtime as never,
    );
    svc.onModuleInit();
  });
  afterEach(() => {
    svc.onModuleDestroy();
    vi.useRealTimers();
  });

  const lobbyOf = (n: number) => {
    const t = svc.create(user(1), null);
    for (let i = 2; i <= n; i++) {
      svc.invite(t.id, 1, user(i));
      svc.join(t.id, user(i));
    }
    return t;
  };

  it('needs an invite to join', () => {
    const t = svc.create(user(1), null);
    expect(() => svc.join(t.id, user(2))).toThrow();
    svc.invite(t.id, 1, user(2));
    expect(svc.join(t.id, user(2)).entrants).toHaveLength(2);
    expect(
      emitted.some((e) => e.pk === 2 && e.event === 'tournament:invite'),
    ).toBe(true);
  });

  it('only the host can start, and needs two entrants', async () => {
    const t = svc.create(user(1), null);
    await expect(svc.start(t.id, 1)).rejects.toThrow();
    svc.invite(t.id, 1, user(2));
    svc.join(t.id, user(2));
    await expect(svc.start(t.id, 2)).rejects.toThrow();
  });

  it('runs two semis then a 1v1 final between the winners', async () => {
    const t = lobbyOf(5);
    await svc.start(t.id, 1);
    expect(t.status).toBe('semis');
    expect(t.semis.map((s) => s.sessionId)).toEqual([1, 2]);
    // Semis seat in order (no teamed layout).
    expect(created.every((c) => c.seats === null)).toBe(true);

    const winA = t.semis[0]!.seats.find((s) => s.entrant)!.playerId;
    await finished({
      id: 1,
      state: { winnerId: winA, players: [] },
    } as unknown as GameSession);
    expect(t.status).toBe('semis');
    const winB = t.semis[1]!.seats.find((s) => !s.entrant)!.playerId;
    await finished({
      id: 2,
      state: { winnerId: winB, players: [] },
    } as unknown as GameSession);
    expect(t.status).toBe('final');

    await vi.advanceTimersByTimeAsync(FINAL_DELAY_MS);
    expect(t.final!.sessionId).toBe(3);
    // Final pins the two seats: the human winner and a bot.
    expect(created[2]!.seats).toEqual([Number(winA), null]);
    expect(t.final!.seats.map((s) => s.playerId)).toEqual([winA, winB]);

    await finished({
      id: 3,
      state: { winnerId: winA, players: [] },
    } as unknown as GameSession);
    expect(t.status).toBe('finished');
    expect(t.champion?.entrant?.id).toBe(Number(winA));
    // Everyone is free to join another tournament.
    expect(svc.currentOf(1)).toBeNull();
  });

  it('ignores a duplicate finish for the same table', async () => {
    const t = lobbyOf(2);
    await svc.start(t.id, 1);
    const s = { id: 1, state: { winnerId: 'bot-a2', players: [] } };
    await finished(s as unknown as GameSession);
    await finished(s as unknown as GameSession);
    expect(t.semis[0]!.winnerId).toBe('bot-a2');
    expect(t.semis[1]!.winnerId).toBeNull();
  });

  it('host leaving the lobby cancels it', () => {
    const t = lobbyOf(3);
    svc.leave(t.id, 1);
    expect(t.status).toBe('cancelled');
    expect(svc.currentOf(2)).toBeNull();
  });
});
