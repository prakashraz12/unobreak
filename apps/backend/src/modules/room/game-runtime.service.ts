import { Injectable, Logger } from '@nestjs/common';
import { WsException } from '@nestjs/websockets';
import { Server } from 'socket.io';
import {
  chooseBotAction,
  chooseBotJumpIn,
  type ActionResult,
  type GameAction,
  type GameEvent,
} from '@repo/game-engine';
import { GameSessionStatus } from '../../common/constant.ts';
import { GameSession } from '../game-session/game-session.entity.ts';
import { GameSessionService } from '../game-session/game-session.service.ts';
import { userRoom, watchRoom } from './socket-helpers.ts';

const BOT_DELAY_MS = 900;
/** A human who doesn't act within this window is taken over by the bot. */
const IDLE_TAKEOVER_MS = 15_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const between = (min: number, max: number) =>
  min + Math.floor(Math.random() * (max - min));
/** Bots give humans this long to call UNO late before they catch them. */
const BOT_CATCH_MS: [number, number] = [1800, 3200];
const BOT_JUMP_IN_MS: [number, number] = [700, 1400];
const BOT_JUMP_IN_CHANCE = 0.5;
/** Events that leave the turn where it was (no clock reset). */
const TURN_NEUTRAL = new Set<GameEvent['type']>([
  'unoCaught',
  'unoPenalty',
  'unoCalled',
]);

/**
 * Server-side game runtime shared by both gateways: pushes per-player views,
 * plays bot seats on a delay, and enforces the authoritative turn clock.
 * `server` is bound by GameGateway during afterInit — both gateways share the
 * same namespace, so emitting here reaches every client.
 */
@Injectable()
export class GameRuntimeService {
  private readonly logger = new Logger(GameRuntimeService.name);

  server!: Server;

  /** Sessions currently running their bot-turn loop — one loop each. */
  private readonly botLoops = new Set<number>();
  /** Per-session turn deadline enforced server-side. */
  private readonly turnTimers = new Map<number, NodeJS.Timeout>();
  /** Per-session idle clock that hands a stalled human seat to the bot. */
  private readonly idleTimers = new Map<number, NodeJS.Timeout>();
  /** Per-session total-game clock (ends the game on the deadline). */
  private readonly gameTimers = new Map<number, NodeJS.Timeout>();
  /** Current turn's forfeit deadline (server ms), sent to clients. */
  private readonly turnDeadlines = new Map<number, number>();
  /** Human seats currently being played by the bot, per session. */
  private readonly autoPlay = new Map<number, Set<string>>();
  /** Pending out-of-turn bot reactions (catch / jump-in), per session. */
  private readonly reactions = new Map<number, Set<NodeJS.Timeout>>();
  /** Rematch votes on a finished game, per session. */
  private readonly rematchVotes = new Map<number, Set<string>>();
  /** Tournament tables: sessionId -> tournament id (no rematch/restart). */
  private readonly tournamentTags = new Map<number, string>();
  /** Called when every human walked out and the session was abandoned. */
  private readonly abandonListeners: ((s: GameSession) => void)[] = [];

  tagTournament(sessionId: number, tournamentId: string) {
    this.tournamentTags.set(sessionId, tournamentId);
  }

  untagTournament(sessionId: number) {
    this.tournamentTags.delete(sessionId);
  }

  tournamentOf(sessionId: number): string | null {
    return this.tournamentTags.get(sessionId) ?? null;
  }

  onAbandoned(listener: (session: GameSession) => void) {
    this.abandonListeners.push(listener);
  }

  constructor(private readonly sessionService: GameSessionService) {}

  /**
   * The single action pipeline — human plays, bot turns, and server-side
   * timeouts all flow through here. One SELECT, one UPDATE, serialized per
   * session by `enqueue` so a racing action always sees the freshest state.
   *
   * `opts.userPk` — when set, the caller must be seated (gateway check).
   * `opts.expectedCurrentId` — when set, the action is dropped unless that
   * seat is still current when the lock is held (timeout arming).
   */
  async processAction(
    sessionId: number,
    action: GameAction,
    opts: { userPk?: number; expectedCurrentId?: string } = {},
  ): Promise<ActionResult> {
    const started = performance.now();
    return this.sessionService.enqueue(sessionId, async () => {
      const loadStart = performance.now();
      const session = await this.sessionService.findById(sessionId);
      const loadMs = performance.now() - loadStart;
      if (!session) {
        if (opts.userPk === undefined) {
          return { ok: false, error: 'Game session not found' };
        }
        throw new WsException(`Game session ${sessionId} not found`);
      }
      if (opts.userPk !== undefined) {
        const validStart = performance.now();
        const isPlayer = this.sessionService.isPlayer(session, opts.userPk);
        this.logger.debug(
          `session ${sessionId} validate=${(performance.now() - validStart).toFixed(1)}ms`,
        );
        if (!isPlayer) {
          throw new WsException(`Game session ${sessionId} not found`);
        }
      }
      if (
        opts.expectedCurrentId !== undefined &&
        this.sessionService.currentPlayerId(session.state) !==
          opts.expectedCurrentId
      ) {
        return { ok: false, error: 'Turn already advanced' };
      }
      const result = await this.sessionService.applyAction(session, action);
      let broadcastMs = 0;
      if (result.ok) {
        if (result.state.status === 'finished') this.autoPlay.delete(sessionId);
        const broadcastStart = performance.now();
        await this.broadcastViews(session, result.events);
        broadcastMs = performance.now() - broadcastStart;
      }
      this.logger.debug(
        `session ${sessionId} action ${action.type} load=${loadMs.toFixed(1)}ms broadcast=${broadcastMs.toFixed(1)}ms total=${(performance.now() - started).toFixed(1)}ms`,
      );
      return result;
    });
  }

  /**
   * Send each human player their own hidden-information state payload.
   * Uses the entity the action pipeline just saved — no re-fetch, so a
   * broadcast can never race a stale snapshot either.
   */
  async broadcastViews(session: GameSession, events: GameEvent[] = []) {
    // Arm first: the payload carries the turn deadline just computed. A
    // catch or late UNO call leaves the turn where it was — re-arming then
    // would hand the current player a fresh clock.
    const turnNeutral =
      events.length > 0 && events.every((e) => TURN_NEUTRAL.has(e.type));
    if (!turnNeutral || !this.turnTimers.has(session.id)) {
      this.armClocks(session);
    }
    this.scheduleReactions(session);
    const viewStart = performance.now();
    const payloads = session.players.map((player) => ({
      userId: player.user.id,
      payload: this.payloadFor(session, player.user.id, events),
    }));
    const viewMs = performance.now() - viewStart;
    const emitStart = performance.now();
    for (const { userId, payload } of payloads) {
      this.server.to(userRoom(userId)).emit('game:state', payload);
    }
    // Spectators only cost anything when someone is actually watching.
    if (this.server.sockets.adapter.rooms.has(watchRoom(session.id))) {
      this.server
        .to(watchRoom(session.id))
        .emit('game:watch', this.spectatorPayload(session));
    }
    this.logger.debug(
      `session ${session.id} views=${viewMs.toFixed(1)}ms emit=${(performance.now() - emitStart).toFixed(1)}ms`,
    );
  }

  /** One player's payload, with the runtime's auto-play and turn clock. */
  payloadFor(session: GameSession, userPk: number, events: GameEvent[] = []) {
    return this.sessionService.payloadFor(session, userPk, {
      events,
      autoPlayed: this.autoPlayedIn(session.id),
      turnEndsAt: this.turnDeadlines.get(session.id) ?? null,
      rematch: this.rematchOf(session),
      tournamentId: this.tournamentOf(session.id),
    });
  }

  spectatorPayload(session: GameSession) {
    return this.sessionService.spectatorPayload(
      session,
      this.turnDeadlines.get(session.id) ?? null,
    );
  }

  private rematchOf(session: GameSession) {
    const votes = this.rematchVotes.get(session.id) ?? new Set<string>();
    return {
      votes: [...votes],
      needed: session.players
        .filter((p) => p.leftAt === null)
        .map((p) => String(p.user.id))
        .filter((id) => !votes.has(id)),
    };
  }

  /**
   * Rematch vote on a finished game. Once every human still at the table
   * has voted, the same seats get a fresh deal. Returns true when it
   * restarted.
   */
  async voteRematch(sessionId: number, userPk: number): Promise<boolean> {
    const restarted = await this.sessionService.enqueue(sessionId, async () => {
      const session = await this.sessionService.findById(sessionId);
      if (!session || !this.sessionService.isPlayer(session, userPk)) {
        throw new WsException(`Game session ${sessionId} not found`);
      }
      if (session.status !== GameSessionStatus.FINISHED) {
        throw new WsException('The game is not over yet');
      }
      if (this.tournamentTags.has(sessionId)) {
        throw new WsException('Tournament games have no rematch');
      }
      const votes = this.rematchVotes.get(sessionId) ?? new Set<string>();
      votes.add(String(userPk));
      this.rematchVotes.set(sessionId, votes);
      if (this.rematchOf(session).needed.length > 0) {
        await this.broadcastViews(session);
        return false;
      }
      await this.restartLocked(session);
      return true;
    });
    if (restarted) void this.runBots(sessionId);
    return restarted;
  }

  /**
   * Schedule out-of-turn bot reactions after a state change: a bot seat
   * catches a player who forgot UNO (after giving them a moment to call it
   * late), and may jump in with an exact copy of the top card.
   */
  private scheduleReactions(session: GameSession) {
    if (session.status !== GameSessionStatus.ACTIVE) return;
    if (this.dealWait(session) > 0) return;
    const state = session.state;
    const currentId = this.sessionService.currentPlayerId(state);
    const bots = state.players
      .map((p) => p.id)
      .filter((id) => this.isAutoSeat(session.id, id));
    const exposed = state.unoExposed ?? null;
    if (exposed !== null) {
      const catchers = bots.filter((id) => id !== exposed);
      if (catchers.length > 0) {
        const catcher = catchers[between(0, catchers.length)]!;
        this.react(session.id, between(...BOT_CATCH_MS), () => ({
          type: 'catch',
          playerId: catcher,
        }));
      }
    }
    if (state.rules.allowJumpIn) {
      const jumper = bots.find(
        (id) => id !== currentId && chooseBotJumpIn(state, id) !== null,
      );
      if (jumper && Math.random() < BOT_JUMP_IN_CHANCE) {
        this.react(session.id, between(...BOT_JUMP_IN_MS), (fresh) =>
          chooseBotJumpIn(fresh.state, jumper),
        );
      }
    }
  }

  /** Run one bot reaction later, re-deciding against the then-fresh state. */
  private react(
    sessionId: number,
    delay: number,
    decide: (session: GameSession) => GameAction | null,
  ) {
    const timers = this.reactions.get(sessionId) ?? new Set();
    this.reactions.set(sessionId, timers);
    const timer = setTimeout(() => {
      timers.delete(timer);
      void this.sessionService
        .enqueue(sessionId, async () => {
          const session = await this.sessionService.findById(sessionId);
          if (!session || session.status !== GameSessionStatus.ACTIVE) {
            return false;
          }
          const action = decide(session);
          if (!action) return false;
          const result = await this.sessionService.applyAction(session, action);
          if (!result.ok) return false;
          if (result.state.status === 'finished') {
            this.autoPlay.delete(sessionId);
          }
          await this.broadcastViews(session, result.events);
          return true;
        })
        .then((acted) => {
          if (acted) void this.runBots(sessionId);
        })
        .catch((err) =>
          this.logger.error(`Bot reaction failed for ${sessionId}:`, err),
        );
    }, delay);
    timers.add(timer);
  }

  /**
   * Make sure a live session's clocks and bots are running. Timers live in
   * memory, so after a server restart (deploy, Render waking up) an active
   * game had no turn clock and a bot seat to move would never move. The
   * first client to re-subscribe kicks it back into motion.
   */
  ensureRunning(session: GameSession) {
    if (session.status !== GameSessionStatus.ACTIVE) return;
    if (!this.turnTimers.has(session.id) && !this.gameTimers.has(session.id)) {
      this.armClocks(session);
    }
    void this.runBots(session.id);
  }

  private armClocks(session: GameSession) {
    this.armTurnTimer(session);
    this.armIdleTimer(session);
    this.armGameClock(session);
  }

  /** Milliseconds left in the opening deal animation (0 once it's over). */
  private dealWait(session: GameSession): number {
    const dealEnd = this.sessionService.dealEndsAt(session);
    return dealEnd === null ? 0 : Math.max(0, dealEnd - Date.now());
  }

  /**
   * While it's a bot seat's turn, pick its action after a delay, persist, and
   * push fresh views — the same pacing the client-side bots use. The delay
   * sits outside the session queue; only the mutate step is serialized.
   */
  async runBots(sessionId: number) {
    if (this.botLoops.has(sessionId)) return;
    this.botLoops.add(sessionId);
    try {
      for (;;) {
        await sleep(BOT_DELAY_MS);
        const step = await this.sessionService
          .enqueue(sessionId, async () => {
            const session = await this.sessionService.findById(sessionId);
            if (!session || session.status !== GameSessionStatus.ACTIVE) {
              return { done: true };
            }
            const currentId = this.sessionService.currentPlayerId(
              session.state,
            );
            if (!this.isAutoSeat(sessionId, currentId)) return { done: true };
            // Bots hold their first card until the deal animation is over.
            const wait = this.dealWait(session);
            if (wait > 0) return { done: false, wait };
            const result = await this.sessionService.applyAction(
              session,
              chooseBotAction(session.state, currentId),
            );
            if (!result.ok) return { done: true };
            if (result.state.status === 'finished') {
              this.autoPlay.delete(sessionId);
            }
            await this.broadcastViews(session, result.events);
            return { done: result.state.status === 'finished', wait: 0 };
          })
          .catch((err) => {
            // Runs detached via void — never let a transient failure crash the
            // process; the next player action re-enters the loop anyway.
            this.logger.error(`Bot loop failed for session ${sessionId}:`, err);
            return { done: true };
          });
        if (step.done) break;
        if ('wait' in step && step.wait) await sleep(step.wait);
      }
    } finally {
      this.botLoops.delete(sessionId);
    }
  }

  /**
   * Tear down a session's timers: pending turn clock and the bot-loop flag.
   * Called when a session finishes, restarts, or is abandoned.
   */
  clearSession(sessionId: number) {
    this.turnDeadlines.delete(sessionId);
    for (const timers of [this.turnTimers, this.idleTimers, this.gameTimers]) {
      const timer = timers.get(sessionId);
      if (timer) clearTimeout(timer);
      timers.delete(sessionId);
    }
    this.botLoops.delete(sessionId);
    this.autoPlay.delete(sessionId);
    this.rematchVotes.delete(sessionId);
    for (const timer of this.reactions.get(sessionId) ?? []) {
      clearTimeout(timer);
    }
    this.reactions.delete(sessionId);
  }

  /**
   * A player walked out. Serialized with actions so an in-flight move can't
   * write the session back over the leave. The seat goes to the bot at
   * once — the table no longer stalls a full idle window on every turn of
   * a player who is gone. The last human out abandons the session.
   */
  async leave(sessionId: number, userPk: number) {
    const handOff = await this.sessionService.enqueue(sessionId, async () => {
      const session = await this.sessionService.findById(sessionId);
      if (!session || !this.sessionService.isPlayer(session, userPk)) {
        return false;
      }
      await this.sessionService.markLeft(sessionId, userPk);
      if (session.status !== GameSessionStatus.ACTIVE) return false;
      if (session.players.every((p) => p.leftAt !== null)) {
        await this.sessionService.abandon(session);
        this.clearSession(sessionId);
        for (const listener of this.abandonListeners) {
          try {
            listener(session);
          } catch (err) {
            this.logger.error(`Abandon listener failed for ${sessionId}`, err);
          }
        }
        return false;
      }
      const seats = this.autoPlay.get(sessionId) ?? new Set<string>();
      seats.add(String(userPk));
      this.autoPlay.set(sessionId, seats);
      await this.broadcastViews(session);
      return true;
    });
    if (handOff) void this.runBots(sessionId);
  }

  /**
   * Deal a fresh game in the same seats. Only a finished game can be
   * restarted — mid-game this would let a losing player reshuffle the
   * table. Players who already left stay bot-played.
   */
  async restart(sessionId: number, userPk: number) {
    const fresh = await this.sessionService.enqueue(sessionId, async () => {
      const session = await this.sessionService.findById(sessionId);
      if (!session || !this.sessionService.isPlayer(session, userPk)) {
        throw new WsException(`Game session ${sessionId} not found`);
      }
      if (session.status !== GameSessionStatus.FINISHED) {
        throw new WsException('Only a finished game can be restarted');
      }
      if (this.tournamentTags.has(sessionId)) {
        throw new WsException('Tournament games cannot be restarted');
      }
      return this.restartLocked(session);
    });
    void this.runBots(sessionId);
    return fresh;
  }

  /** Fresh deal in the same seats. Caller must hold the session queue. */
  private async restartLocked(session: GameSession) {
    const restarted = await this.sessionService.restart(session);
    this.clearSession(session.id);
    const gone = restarted.players
      .filter((p) => p.leftAt !== null)
      .map((p) => String(p.user.id));
    if (gone.length) this.autoPlay.set(session.id, new Set(gone));
    await this.broadcastViews(restarted);
    return restarted;
  }

  autoPlayedIn(sessionId: number): string[] {
    return [...(this.autoPlay.get(sessionId) ?? [])];
  }

  /**
   * The player pressed Cancel on "Played by Computer": hand the seat back
   * and push fresh views, which re-arms the idle clock for their turn.
   */
  async resumeControl(sessionId: number, playerId: string) {
    await this.sessionService.enqueue(sessionId, async () => {
      if (!this.autoPlay.get(sessionId)?.delete(playerId)) return;
      const session = await this.sessionService.findById(sessionId);
      if (session) await this.broadcastViews(session);
    });
  }

  private isAutoSeat(sessionId: number, playerId: string) {
    return (
      playerId.startsWith('bot-') ||
      (this.autoPlay.get(sessionId)?.has(playerId) ?? false)
    );
  }

  /**
   * If a human seat sits idle past IDLE_TAKEOVER_MS (or the turn limit, when
   * shorter), the bot takes the seat over until the player cancels.
   */
  private armIdleTimer(session: GameSession) {
    const existing = this.idleTimers.get(session.id);
    if (existing) clearTimeout(existing);
    this.idleTimers.delete(session.id);
    if (session.status !== GameSessionStatus.ACTIVE) return;
    const expectedId = this.sessionService.currentPlayerId(session.state);
    if (this.isAutoSeat(session.id, expectedId)) return;
    const limit = session.state.rules.turnTimeLimit;
    const delay =
      this.dealWait(session) +
      (limit === null
        ? IDLE_TAKEOVER_MS
        : Math.min(IDLE_TAKEOVER_MS, limit * 1000));
    const timer = setTimeout(() => {
      void this.sessionService
        .enqueue(session.id, async () => {
          const fresh = await this.sessionService.findById(session.id);
          if (
            !fresh ||
            fresh.status !== GameSessionStatus.ACTIVE ||
            this.sessionService.currentPlayerId(fresh.state) !== expectedId
          ) {
            return false;
          }
          const seats = this.autoPlay.get(session.id) ?? new Set<string>();
          seats.add(expectedId);
          this.autoPlay.set(session.id, seats);
          await this.broadcastViews(fresh);
          return true;
        })
        .then((took) => {
          if (took) void this.runBots(session.id);
        })
        .catch((err) =>
          this.logger.error(
            `Idle takeover failed for session ${session.id}:`,
            err,
          ),
        );
    }, delay);
    this.idleTimers.set(session.id, timer);
  }

  /**
   * Authoritative turn clock: if the seat that was current when this armed is
   * still current when it fires, the server forfeits their turn itself — a
   * closed or stalled client can no longer freeze the table. The re-check
   * happens inside the session queue, so it can't race a just-applied move.
   */
  private armTurnTimer(session: GameSession) {
    const existing = this.turnTimers.get(session.id);
    if (existing) clearTimeout(existing);
    this.turnTimers.delete(session.id);
    this.turnDeadlines.delete(session.id);
    if (session.status !== GameSessionStatus.ACTIVE) return;
    const limit = session.state.rules.turnTimeLimit;
    if (limit === null) return;
    const expectedId = this.sessionService.currentPlayerId(session.state);
    const turnMs = this.dealWait(session) + limit * 1000;
    this.turnDeadlines.set(session.id, Date.now() + turnMs);
    const timer = setTimeout(
      () => {
        void this.processAction(
          session.id,
          {
            type: 'timeout',
            playerId: expectedId,
          },
          { expectedCurrentId: expectedId },
        )
          .then((result) => {
            if (result.ok) void this.runBots(session.id);
          })
          .catch((err) =>
            this.logger.error(
              `Turn timeout failed for session ${session.id}:`,
              err,
            ),
          );
      },
      // Small grace past the displayed deadline for in-flight moves.
      turnMs + 500,
    );
    this.turnTimers.set(session.id, timer);
  }

  /**
   * Authoritative total-game clock. The client used to decide the winner
   * on its own when its local countdown hit zero — every client picked one
   * independently and the server game kept going. Now the server ends the
   * game at the deadline (fewest cards wins) and everyone sees the result.
   */
  private armGameClock(session: GameSession) {
    const existing = this.gameTimers.get(session.id);
    if (existing) clearTimeout(existing);
    this.gameTimers.delete(session.id);
    if (session.status !== GameSessionStatus.ACTIVE) return;
    const endsAt = this.sessionService.gameEndsAt(session);
    if (endsAt === null) return;
    const timer = setTimeout(
      () => {
        void this.sessionService
          .enqueue(session.id, async () => {
            this.gameTimers.delete(session.id);
            const fresh = await this.sessionService.findById(session.id);
            if (!fresh || fresh.status !== GameSessionStatus.ACTIVE) return;
            // A restart moved the deadline — the new clock owns it.
            const deadline = this.sessionService.gameEndsAt(fresh);
            if (deadline === null || deadline > Date.now()) return;
            const result = await this.sessionService.expire(fresh);
            if (!result.ok) return;
            this.autoPlay.delete(session.id);
            await this.broadcastViews(fresh, result.events);
          })
          .catch((err) =>
            this.logger.error(
              `Game clock failed for session ${session.id}:`,
              err,
            ),
          );
      },
      Math.max(0, endsAt - Date.now()),
    );
    this.gameTimers.set(session.id, timer);
  }
}
