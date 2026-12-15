import { describe, expect, it, vi } from 'vitest';
import { createGame } from '@repo/game-engine';
import { GameRuntimeService } from './game-runtime.service.ts';
import { GameSessionStatus } from '../../common/constant.ts';
import type { GameSession } from '../game-session/game-session.entity.ts';

/**
 * Session-service stub: enqueue runs inline (callers are already
 * serialized in tests), findById hands back the live session object.
 */
const makeRuntime = (session: GameSession) => {
  const applied: string[] = [];
  const sessionService = {
    enqueue: <T>(_id: number, fn: () => Promise<T>) => fn(),
    findById: async () => session,
    currentPlayerId: (state: GameSession['state']) =>
      state.players[state.currentPlayerIndex]!.id,
    applyAction: vi.fn(async (s: GameSession, action: { type: string }) => {
      applied.push(action.type);
      return { ok: true as const, state: s.state, events: [] };
    }),
    payloadFor: () => ({}),
    dealEndsAt: vi.fn((_s: GameSession): number | null => null),
    gameEndsAt: vi.fn((_s: GameSession): number | null => null),
    expire: vi.fn(async (s: GameSession) => {
      s.status = GameSessionStatus.FINISHED;
      return { ok: true as const, state: s.state, events: [] };
    }),
  };
  const runtime = new GameRuntimeService(sessionService as never);
  const emits: string[] = [];
  runtime.server = {
    to: () => ({ emit: (e: string) => emits.push(e) }),
    sockets: { adapter: { rooms: new Map() } },
  } as never;
  return { runtime, sessionService, applied, emits };
};

/**
 * Real engine state so chooseBotAction can pick a legal move. `firstId`
 * controls whose turn it is (seat 0 starts).
 */
const makeSession = (
  firstId = 'bot-1',
  status = GameSessionStatus.ACTIVE,
): GameSession =>
  ({
    id: 1,
    status,
    state: createGame({
      playerIds: [firstId, firstId === '9' ? 'bot-1' : '9'],
      seed: 7,
    }),
    players: [{ user: { id: 9 }, seat: 1, team: null, leftAt: null }],
  }) as unknown as GameSession;

describe('GameRuntimeService.processAction', () => {
  it('drops stale turn-timeout callbacks once the turn advanced', async () => {
    const session = makeSession('9'); // seat 9 is current now
    const { runtime, sessionService } = makeRuntime(session);
    const result = await runtime.processAction(
      1,
      { type: 'timeout', playerId: 'bot-1' },
      { expectedCurrentId: 'bot-1' },
    );
    expect(result).toEqual({ ok: false, error: 'Turn already advanced' });
    expect(sessionService.applyAction).not.toHaveBeenCalled();
  });

  it('applies the timeout while the expected seat is still current', async () => {
    const session = makeSession('bot-1');
    const { runtime, sessionService } = makeRuntime(session);
    const result = await runtime.processAction(
      1,
      { type: 'timeout', playerId: 'bot-1' },
      { expectedCurrentId: 'bot-1' },
    );
    expect(result.ok).toBe(true);
    expect(sessionService.applyAction).toHaveBeenCalledTimes(1);
  });
});

describe('GameRuntimeService.runBots', () => {
  it('a second runBots call does not start a parallel loop', async () => {
    // Bot acts once, then the game finishes — one loop, one action.
    const session = makeSession('bot-1');
    const { runtime, sessionService } = makeRuntime(session);
    sessionService.applyAction.mockImplementationOnce(async (s) => {
      s.state.status = 'finished';
      s.status = GameSessionStatus.FINISHED;
      return { ok: true as const, state: s.state, events: [] };
    });
    const first = runtime.runBots(1);
    const second = runtime.runBots(1);
    await Promise.all([first, second]);
    // Exactly one bot action ran — no duplicate loops, no double turns.
    expect(sessionService.applyAction).toHaveBeenCalledTimes(1);
  });

  it('bots never act for a human seat', async () => {
    const session = makeSession('9'); // human's turn
    const { runtime, sessionService } = makeRuntime(session);
    await runtime.runBots(1);
    expect(sessionService.applyAction).not.toHaveBeenCalled();
  });

  it('clearSession is safe to call on finished sessions', async () => {
    const session = makeSession('bot-1', GameSessionStatus.FINISHED);
    const { runtime } = makeRuntime(session);
    expect(() => runtime.clearSession(1)).not.toThrow();
    await runtime.runBots(1); // loop exits immediately on status check
  });
});

describe('GameRuntimeService idle takeover', () => {
  it('hands an idle human seat to the bot after 15s and back on resume', async () => {
    vi.useFakeTimers();
    try {
      const session = makeSession('9');
      const { runtime, sessionService } = makeRuntime(session);
      // Bot move finishes the game so the loop stops after one action.
      sessionService.applyAction.mockImplementationOnce(async (s) => {
        s.status = GameSessionStatus.FINISHED;
        return { ok: true as const, state: s.state, events: [] };
      });
      await runtime.broadcastViews(session);

      await vi.advanceTimersByTimeAsync(14_000);
      expect(runtime.autoPlayedIn(1)).toEqual([]);

      await vi.advanceTimersByTimeAsync(1_000);
      expect(runtime.autoPlayedIn(1)).toEqual(['9']);

      await vi.advanceTimersByTimeAsync(1_000);
      expect(sessionService.applyAction).toHaveBeenCalledTimes(1);

      await runtime.resumeControl(1, '9');
      expect(runtime.autoPlayedIn(1)).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('GameRuntimeService.leave / restart', () => {
  const withLifecycle = (session: GameSession) => {
    const ctx = makeRuntime(session);
    Object.assign(ctx.sessionService, {
      isPlayer: (s: GameSession, pk: number) =>
        s.players.some((p) => p.user.id === pk),
      markLeft: vi.fn(async (_id: number, pk: number) => {
        const p = session.players.find((q) => q.user.id === pk);
        if (p) p.leftAt = new Date();
      }),
      abandon: vi.fn(async (s: GameSession) => {
        s.status = GameSessionStatus.ABANDONED;
      }),
      restart: vi.fn(async (s: GameSession) => {
        s.status = GameSessionStatus.ACTIVE;
        return s;
      }),
    });
    return ctx;
  };

  it('a leaving player is handed to the bot immediately', async () => {
    const session = makeSession('9');
    session.players.push({
      user: { id: 10 },
      seat: 2,
      team: null,
      leftAt: null,
    } as never);
    const { runtime } = withLifecycle(session);
    await runtime.leave(1, 9);
    expect(runtime.autoPlayedIn(1)).toEqual(['9']);
    expect(session.status).toBe(GameSessionStatus.ACTIVE);
    runtime.clearSession(1);
  });

  it('the last human out abandons the session', async () => {
    const session = makeSession('9');
    const { runtime, sessionService } = withLifecycle(session);
    await runtime.leave(1, 9);
    expect(
      (sessionService as unknown as { abandon: ReturnType<typeof vi.fn> })
        .abandon,
    ).toHaveBeenCalledTimes(1);
    expect(runtime.autoPlayedIn(1)).toEqual([]);
  });

  it('an active game cannot be restarted', async () => {
    const session = makeSession('9');
    const { runtime, sessionService } = withLifecycle(session);
    await expect(runtime.restart(1, 9)).rejects.toThrow(
      'Only a finished game can be restarted',
    );
    expect(
      (sessionService as unknown as { restart: ReturnType<typeof vi.fn> })
        .restart,
    ).not.toHaveBeenCalled();
  });

  it('a finished game restarts with departed players still bot-played', async () => {
    const session = makeSession('9', GameSessionStatus.FINISHED);
    session.players[0]!.leftAt = new Date();
    const { runtime } = withLifecycle(session);
    await runtime.restart(1, 9);
    expect(runtime.autoPlayedIn(1)).toEqual(['9']);
    runtime.clearSession(1);
  });
});

describe('GameRuntimeService clocks', () => {
  it('the server ends the game when the total clock runs out', async () => {
    vi.useFakeTimers();
    try {
      const session = makeSession('9');
      const { runtime, sessionService } = makeRuntime(session);
      const endsAt = Date.now() + 5_000;
      sessionService.gameEndsAt.mockImplementation(() => endsAt);
      await runtime.broadcastViews(session);

      await vi.advanceTimersByTimeAsync(4_000);
      expect(sessionService.expire).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1_000);
      expect(sessionService.expire).toHaveBeenCalledTimes(1);
      expect(session.status).toBe(GameSessionStatus.FINISHED);
    } finally {
      vi.useRealTimers();
    }
  });

  it('no idle takeover or bot move while the deal animation plays', async () => {
    vi.useFakeTimers();
    try {
      const session = makeSession('9');
      const { runtime, sessionService } = makeRuntime(session);
      const dealEnd = Date.now() + 10_000;
      sessionService.dealEndsAt.mockImplementation(() => dealEnd);
      await runtime.broadcastViews(session);

      // 15s idle window starts after the 10s deal, not at launch.
      await vi.advanceTimersByTimeAsync(20_000);
      expect(runtime.autoPlayedIn(1)).toEqual([]);
      await vi.advanceTimersByTimeAsync(5_000);
      expect(runtime.autoPlayedIn(1)).toEqual(['9']);
      runtime.clearSession(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('a bot seat waits out the deal before its first move', async () => {
    vi.useFakeTimers();
    try {
      const session = makeSession('bot-1');
      const { runtime, sessionService } = makeRuntime(session);
      const dealEnd = Date.now() + 10_000;
      sessionService.dealEndsAt.mockImplementation(() => dealEnd);
      sessionService.applyAction.mockImplementationOnce(async (s) => {
        s.status = GameSessionStatus.FINISHED;
        return { ok: true as const, state: s.state, events: [] };
      });
      void runtime.runBots(1);
      await vi.advanceTimersByTimeAsync(9_000);
      expect(sessionService.applyAction).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(3_000);
      expect(sessionService.applyAction).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('re-subscribing after a server restart re-arms clocks and bots', async () => {
    vi.useFakeTimers();
    try {
      const session = makeSession('bot-1');
      const { runtime, sessionService } = makeRuntime(session);
      sessionService.applyAction.mockImplementationOnce(async (s) => {
        s.status = GameSessionStatus.FINISHED;
        return { ok: true as const, state: s.state, events: [] };
      });
      runtime.ensureRunning(session);
      await vi.advanceTimersByTimeAsync(1_000);
      expect(sessionService.applyAction).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('GameRuntimeService bot reactions & rematch', () => {
  it('a bot catches a player who forgot UNO after a short grace', async () => {
    vi.useFakeTimers();
    try {
      const session = makeSession('9');
      session.state.unoExposed = '9';
      const { runtime, sessionService } = makeRuntime(session);
      await runtime.broadcastViews(session);
      await vi.advanceTimersByTimeAsync(1_500);
      expect(sessionService.applyAction).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(2_000);
      expect(sessionService.applyAction).toHaveBeenCalledWith(session, {
        type: 'catch',
        playerId: 'bot-1',
      });
      runtime.clearSession(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('a catch does not reset the current player’s turn clock', async () => {
    vi.useFakeTimers();
    try {
      const session = makeSession('9');
      const { runtime } = makeRuntime(session);
      await runtime.broadcastViews(session);
      await vi.advanceTimersByTimeAsync(10_000);
      await runtime.broadcastViews(session, [
        { type: 'unoCaught', catcherId: 'bot-1', targetId: '9', count: 2 },
      ]);
      // Idle takeover still fires 15s after the turn began, not after the catch.
      await vi.advanceTimersByTimeAsync(5_000);
      expect(runtime.autoPlayedIn(1)).toEqual(['9']);
      runtime.clearSession(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('rematch restarts only once every present human has voted', async () => {
    const session = makeSession('9', GameSessionStatus.FINISHED);
    session.players.push({
      user: { id: 10 },
      seat: 2,
      team: null,
      leftAt: null,
    } as never);
    const { runtime, sessionService } = makeRuntime(session);
    const restart = vi.fn(async (s: GameSession) => {
      s.status = GameSessionStatus.ACTIVE;
      return s;
    });
    Object.assign(sessionService, {
      isPlayer: () => true,
      restart,
    });
    expect(await runtime.voteRematch(1, 9)).toBe(false);
    expect(restart).not.toHaveBeenCalled();
    expect(await runtime.voteRematch(1, 10)).toBe(true);
    expect(restart).toHaveBeenCalledTimes(1);
    runtime.clearSession(1);
  });

  it('players who left do not block a rematch', async () => {
    const session = makeSession('9', GameSessionStatus.FINISHED);
    session.players.push({
      user: { id: 10 },
      seat: 2,
      team: null,
      leftAt: new Date(),
    } as never);
    const { runtime, sessionService } = makeRuntime(session);
    Object.assign(sessionService, {
      isPlayer: () => true,
      restart: async (s: GameSession) => s,
    });
    expect(await runtime.voteRematch(1, 9)).toBe(true);
    runtime.clearSession(1);
  });

  it('tournament tables refuse rematch and restart', async () => {
    const session = makeSession('9', GameSessionStatus.FINISHED);
    const { runtime, sessionService } = makeRuntime(session);
    const restart = vi.fn(async (s: GameSession) => s);
    const payloadFor = vi.fn(() => ({}));
    Object.assign(sessionService, {
      isPlayer: () => true,
      restart,
      payloadFor,
    });
    runtime.tagTournament(1, 't-1');
    await expect(runtime.voteRematch(1, 9)).rejects.toThrow();
    await expect(runtime.restart(1, 9)).rejects.toThrow();
    expect(restart).not.toHaveBeenCalled();
    runtime.payloadFor(session, 9);
    expect(payloadFor).toHaveBeenCalledWith(
      session,
      9,
      expect.objectContaining({ tournamentId: 't-1' }),
    );
    runtime.clearSession(1);
  });
});
