import { randomInt } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  applyAction,
  canJumpIn,
  canPlayCard,
  createGame,
  expireGame,
  getPlayerView,
  rulesFrom,
  validateAction,
  type ActionResult,
  type GameAction,
  type GameEvent,
  type GameState,
  type PlayerView,
  type UnoRules,
} from '@repo/game-engine';
import { GameSessionStatus, MatchType } from '../../common/constant.ts';
import { creatorIdOf, Match } from '../match/match.entity.ts';
import { User } from '../user/user.entity.ts';
import { GameSession } from './game-session.entity.ts';
import { GameSessionPlayer } from './game-session-player.entity.ts';

/** Everything a client needs to render and act, from that player's seat. */
export interface GameStatePayload {
  sessionId: number;
  view: PlayerView;
  playableCardIds: string[];
  canDraw: boolean;
  canPass: boolean;
  canChallenge: boolean;
  /** Catch-UNO: someone else forgot to call UNO and can be caught. */
  canCatch: boolean;
  /** Catch-UNO: you forgot to call UNO — call it before someone catches you. */
  canCallUnoLate: boolean;
  /** The rules this game runs (house rules drive the UI's options). */
  rules: UnoRules;
  totalGameTime: number | null;
  turnTimeLimit: number | null;
  /** Human seats (engine playerId → identity); bot seats aren't listed. */
  humans: {
    playerId: string;
    name: string;
    avatarId: number;
    image: string | null;
    team: number | null;
    /** Walked out — their seat is bot-played. */
    left: boolean;
  }[];
  /** Events produced by the action that led to this state (empty on load). */
  events: GameEvent[];
  /** Human seats the server is currently playing for (idle takeover). */
  autoPlayed: string[];
  /** Rematch vote after the game: who voted, whose vote is still needed. */
  rematch: { votes: string[]; needed: string[] };
  /** Set when this table is a tournament round (no rematch; back to bracket). */
  tournamentId: string | null;
  /**
   * Monotonic state version. Clients drop any payload older than the one
   * they already rendered, so a late ack or reordered push can't rewind
   * the table.
   */
  version: number;
  /** Server clock at send time (ms) — clients derive their clock offset. */
  serverNow: number;
  /** When the total game clock runs out (server ms); null = untimed. */
  gameEndsAt: number | null;
  /**
   * When the opening deal animation ends (server ms); null on legacy rows.
   * A client that loads the table after this (a rejoin) skips the deal.
   */
  dealEndsAt: number | null;
  /** When the current turn is forfeited (server ms); null = no limit. */
  turnEndsAt: number | null;
}

/**
 * Time the client needs to play the opening deal animation (28 cards at
 * 0.3s plus the dealer hand-off). Turn clocks and bots wait this out so
 * nobody is timed out — or out-played by a bot — while cards are flying.
 */
export const DEAL_GRACE_MS = 10_000;

export interface PayloadOptions {
  events?: GameEvent[];
  autoPlayed?: string[];
  turnEndsAt?: number | null;
  rematch?: { votes: string[]; needed: string[] };
  tournamentId?: string | null;
}

/** Deck seed from a CSPRNG — a guessable seed means a guessable deck. */
const randomSeed = () => randomInt(0, 2 ** 31);

/**
 * What a spectator sees: the table, counts and the discard — never a hand.
 */
export interface SpectatorPayload {
  sessionId: number;
  status: 'playing' | 'finished';
  version: number;
  serverNow: number;
  turnEndsAt: number | null;
  turnTimeLimit: number | null;
  currentPlayerId: string;
  direction: 1 | -1;
  currentColor: string;
  discardTop: GameState['discardPile'][number] | null;
  drawPileCount: number;
  winnerId: string | null;
  winningTeam: number | null;
  rules: UnoRules;
  seats: {
    playerId: string;
    cardCount: number;
    team: number | null;
    human: { name: string; avatarId: number; image: string | null } | null;
  }[];
}

/** Online games without a host's choice: classic plus catch-UNO. */
const DEFAULT_ONLINE_RULES = { toggles: { unoCatch: true } };

/** Finished/abandoned sessions kept warm (restart, late reloads). */
const MAX_CACHED_SESSIONS = 500;

@Injectable()
export class GameSessionService {
  private readonly logger = new Logger(GameSessionService.name);

  /**
   * Per-session promise chains. Every state mutation for a session is
   * enqueued here so concurrent socket actions, timeouts, and bot turns can
   * never interleave load-modify-save cycles — the second action always
   * loads the state the first one persisted. The runtime is single-process
   * (turn timers/bot loops live in memory), so a process-local lock is
   * sufficient; swap for a distributed lock if that ever changes.
   */
  private readonly sessionQueues = new Map<number, Promise<void>>();

  /**
   * Write-through cache of loaded sessions. The runtime is single-process
   * and every mutation runs inside `enqueue`, so the in-memory entity is
   * always the freshest copy — actions skip the 3-join SELECT entirely.
   */
  private readonly cache = new Map<number, GameSession>();
  /** In-flight loads, so concurrent cache misses share one query. */
  private readonly loading = new Map<number, Promise<GameSession | null>>();
  /** sessionId -> state version (see GameStatePayload.version). */
  private readonly versions = new Map<number, number>();
  /** Seeded from the clock so versions keep rising across restarts. */
  private versionSeq = Date.now();
  /** Called once per game that ends (stats, ratings, missions). */
  private readonly finishListeners: ((s: GameSession) => Promise<void>)[] = [];

  /** Subscribe to finished games. Listener failures are logged, not thrown. */
  onFinished(listener: (session: GameSession) => Promise<void>) {
    this.finishListeners.push(listener);
  }

  constructor(
    @InjectRepository(GameSession)
    private readonly sessions: Repository<GameSession>,
    @InjectRepository(GameSessionPlayer)
    private readonly players: Repository<GameSessionPlayer>,
  ) {}

  /** Run `fn` exclusively against `sessionId`'s mutation pipeline. */
  enqueue<T>(sessionId: number, fn: () => Promise<T>): Promise<T> {
    const prev = this.sessionQueues.get(sessionId) ?? Promise.resolve();
    const result = prev.then(fn);
    // The stored tail never rejects so a failed action can't stall the queue.
    const tail = result.then(
      () => {},
      () => {},
    );
    this.sessionQueues.set(sessionId, tail);
    void tail.finally(() => {
      if (this.sessionQueues.get(sessionId) === tail) {
        this.sessionQueues.delete(sessionId);
      }
    });
    return result;
  }

  /**
   * Spawn a session from a match: human players seated in join order, then bot
   * seats (engine-only ids like `bot-1`) filling the table. Only humans get a
   * GameSessionPlayer row — bots have no user.
   */
  async createSession(
    match: Match,
    botIds: string[] = [],
  ): Promise<GameSession> {
    const partner =
      match.type === MatchType.TEAM_2V2 && match.partnerId !== null
        ? match.players.find((p) => p.id === match.partnerId)
        : undefined;
    /** Custom lobby: the host pinned a seat layout on the match. */
    const customSeats =
      match.type === MatchType.PRIVATE_ROOM && Array.isArray(match.seats)
        ? match.seats
        : undefined;
    /**
     * Seat assignment, engine ids in seat order. Team matches put the
     * invited partner at index 2 — across the table from the creator —
     * so teams land as seats 0&2 vs 1&3; gaps get a bot seat.
     */
    const botQueue = [...botIds];
    const playerIds: string[] = [];
    /** users.id -> seat, for the human player rows. */
    const seatOfUser = new Map<number, number>();
    if (customSeats) {
      const byPk = new Map(match.players.map((p) => [p.id, p]));
      // Seat the host's layout; stale ids (players who left) drop to bot.
      customSeats.forEach((pk, seat) => {
        const user = pk === null ? undefined : byPk.get(pk);
        if (user) seatOfUser.set(user.id, seat);
        playerIds[seat] = user ? String(user.id) : '';
      });
      // Players who joined after the layout was set take the first free
      // seats; whatever stays empty becomes a bot.
      for (const user of match.players) {
        if (seatOfUser.has(user.id)) continue;
        const seat = playerIds.indexOf('');
        if (seat === -1) break;
        seatOfUser.set(user.id, seat);
        playerIds[seat] = String(user.id);
      }
      for (let i = 0; i < playerIds.length; i++) {
        if (playerIds[i] === '') playerIds[i] = botQueue.shift()!;
      }
      for (const bot of botQueue) playerIds.push(bot);
    } else if (match.type === MatchType.TEAM_2V2) {
      // Team A = creator + invited partner (seats 0 & 2); everyone else —
      // e.g. a merged rival pair — is Team B (seats 1 & 3). Seating the
      // rest by join order used to split a rival pair across both teams
      // whenever the host had no partner yet.
      const creatorPk = creatorIdOf(match);
      const creator = match.players.find((p) => p.id === creatorPk);
      const rivals = match.players.filter(
        (p) => p.id !== creator?.id && p.id !== partner?.id,
      );
      const seatHuman = (seat: number, user: User | undefined) => {
        if (user) seatOfUser.set(user.id, seat);
        playerIds[seat] = user ? String(user.id) : botQueue.shift()!;
      };
      seatHuman(0, creator);
      seatHuman(1, rivals[0]);
      seatHuman(2, partner);
      seatHuman(3, rivals[1]);
      for (const bot of botQueue) playerIds.push(bot);
    } else {
      for (const user of match.players) {
        seatOfUser.set(user.id, playerIds.length);
        playerIds.push(String(user.id));
      }
      playerIds.push(...botQueue);
    }
    // 2v2 and 4-seat custom layouts seat partners across the table:
    // seats 0&2 vs 1&3. Free-for-all and 1v1 layouts have no teams.
    const teamed =
      match.type === MatchType.TEAM_2V2 || customSeats?.length === 4;
    const teams = teamed ? playerIds.map((_, seat) => seat % 2) : undefined;
    // Custom lobbies use the host's house rules; every other online game
    // plays classic rules plus catch-UNO.
    const rules = rulesFrom(
      match.type === MatchType.PRIVATE_ROOM && match.houseRules
        ? match.houseRules
        : DEFAULT_ONLINE_RULES,
    );
    const state = createGame({ playerIds, teams, rules, seed: randomSeed() });
    const session = this.sessions.create({
      match,
      startedAt: new Date(),
      seed: state.seed,
      state,
      status: GameSessionStatus.ACTIVE,
      players: match.players.map((user) =>
        this.players.create({
          user,
          seat: seatOfUser.get(user.id)!,
          team: teams?.[seatOfUser.get(user.id)!] ?? null,
        }),
      ),
    });
    const saved = await this.sessions.save(session);
    this.remember(saved);
    this.bumpVersion(saved.id);
    return saved;
  }

  /** Live session for a match, if one was already started. */
  async findActiveByMatch(matchId: number): Promise<GameSession | null> {
    const row = await this.sessions.findOne({
      where: { match: { id: matchId }, status: GameSessionStatus.ACTIVE },
      relations: { match: true, players: { user: true } },
    });
    if (!row) return null;
    // Hand back the cached instance so callers never fork the state.
    return this.cache.get(row.id) ?? this.remember(row);
  }

  findById(id: number): Promise<GameSession | null> {
    const cached = this.cache.get(id);
    if (cached) return Promise.resolve(cached);
    const pending = this.loading.get(id);
    if (pending) return pending;
    const load = this.sessions
      .findOne({
        where: { id },
        relations: { match: true, players: { user: true } },
      })
      .then((row) => (row ? (this.cache.get(id) ?? this.remember(row)) : null))
      .finally(() => this.loading.delete(id));
    this.loading.set(id, load);
    return load;
  }

  /** Drop a session from memory (abandoned / no longer needed). */
  evict(id: number) {
    this.cache.delete(id);
    this.versions.delete(id);
  }

  private remember(session: GameSession): GameSession {
    this.cache.set(session.id, session);
    if (this.cache.size > MAX_CACHED_SESSIONS) {
      // Oldest finished games go first; live ones are never evicted.
      for (const [id, s] of this.cache) {
        if (this.cache.size <= MAX_CACHED_SESSIONS) break;
        if (s.status !== GameSessionStatus.ACTIVE) this.evict(id);
      }
    }
    return session;
  }

  private bumpVersion(id: number) {
    this.versionSeq += 1;
    this.versions.set(id, this.versionSeq);
  }

  versionOf(id: number): number {
    if (!this.versions.has(id)) this.bumpVersion(id);
    return this.versions.get(id)!;
  }

  isPlayer(session: GameSession, userPk: number): boolean {
    return session.players.some((p) => p.user.id === userPk);
  }

  /** Hidden-information view plus the set of legal moves for one player. */
  payloadFor(
    session: GameSession,
    userPk: number,
    opts: PayloadOptions = {},
  ): GameStatePayload {
    const { events = [], autoPlayed = [], turnEndsAt = null } = opts;
    const state = session.state;
    const playerId = String(userPk);
    const view = getPlayerView(state, playerId);
    const can = (type: 'draw' | 'pass' | 'challenge') =>
      view.isYourTurn && validateAction(state, { type, playerId }) === null;
    const active = session.status === GameSessionStatus.ACTIVE;
    const exposed = active ? view.unoExposed : null;
    return {
      sessionId: session.id,
      view,
      // Out of turn, exact copies of the top card are playable (jump-in).
      playableCardIds: !active
        ? []
        : view.isYourTurn
          ? view.hand.filter((c) => canPlayCard(state, c)).map((c) => c.id)
          : view.hand.filter((c) => canJumpIn(state, c)).map((c) => c.id),
      canDraw: can('draw'),
      canPass: can('pass'),
      canChallenge: can('challenge'),
      canCatch: exposed !== null && exposed !== playerId,
      canCallUnoLate: exposed === playerId,
      rules: state.rules,
      totalGameTime: state.rules.totalGameTime,
      turnTimeLimit: state.rules.turnTimeLimit,
      humans: session.players.map((p) => ({
        playerId: String(p.user.id),
        name: p.user.name,
        avatarId: p.user.avatarId,
        image: p.user.customProfileImage,
        team: p.team,
        left: p.leftAt !== null,
      })),
      events,
      autoPlayed,
      rematch: opts.rematch ?? { votes: [], needed: [] },
      tournamentId: opts.tournamentId ?? null,
      version: this.versionOf(session.id),
      serverNow: Date.now(),
      gameEndsAt: this.gameEndsAt(session),
      dealEndsAt: this.dealEndsAt(session),
      turnEndsAt: active ? turnEndsAt : null,
    };
  }

  /** Spectator view of a session (no hidden information). */
  spectatorPayload(
    session: GameSession,
    turnEndsAt: number | null = null,
  ): SpectatorPayload {
    const state = session.state;
    const humans = new Map(
      session.players.map((p) => [String(p.user.id), p.user]),
    );
    return {
      sessionId: session.id,
      status: state.status,
      version: this.versionOf(session.id),
      serverNow: Date.now(),
      turnEndsAt:
        session.status === GameSessionStatus.ACTIVE ? turnEndsAt : null,
      turnTimeLimit: state.rules.turnTimeLimit,
      currentPlayerId: this.currentPlayerId(state),
      direction: state.direction,
      currentColor: state.currentColor,
      discardTop: state.discardPile[state.discardPile.length - 1] ?? null,
      drawPileCount: state.drawPile.length,
      winnerId: state.winnerId,
      winningTeam: state.winningTeam,
      rules: state.rules,
      seats: state.players.map((p, i) => {
        const user = humans.get(p.id);
        return {
          playerId: p.id,
          cardCount: p.hand.length,
          team: state.teams?.[i] ?? null,
          human: user
            ? {
                name: user.name,
                avatarId: user.avatarId,
                image: user.customProfileImage,
              }
            : null,
        };
      }),
    };
  }

  /** The live session a user (public userId) is still seated in, if any. */
  async findLiveSessionIdOf(userId: number): Promise<number | null> {
    const [row] = (await this.sessions.query(
      `SELECT gs."id" FROM "game_sessions" gs
         JOIN "game_session_players" gsp ON gsp."sessionId" = gs."id"
         JOIN "users" u ON u."id" = gsp."userId"
        WHERE u."userId" = $1 AND gs."status" = 'ACTIVE' AND gsp."leftAt" IS NULL
        ORDER BY gs."id" DESC LIMIT 1`,
      [userId],
    )) as { id: number }[];
    return row?.id ?? null;
  }

  /** End of the opening deal animation (ms), or null on legacy rows. */
  dealEndsAt(session: GameSession): number | null {
    return session.startedAt
      ? session.startedAt.getTime() + DEAL_GRACE_MS
      : null;
  }

  /** Total-clock deadline (ms), or null when untimed / legacy. */
  gameEndsAt(session: GameSession): number | null {
    const total = session.state.rules.totalGameTime;
    const dealEnd = this.dealEndsAt(session);
    return total === null || dealEnd === null ? null : dealEnd + total * 1000;
  }

  /**
   * The total clock ran out: end the game with the fewest-cards winner and
   * persist it like any other result. Caller must hold the session queue.
   */
  async expire(session: GameSession): Promise<ActionResult> {
    if (session.status !== GameSessionStatus.ACTIVE) {
      return { ok: false, error: 'Game session is not active' };
    }
    const result = expireGame(session.state);
    if (result.ok) await this.commit(session, result, 'expire');
    return result;
  }

  /**
   * Validate and apply a player action against an already-loaded session
   * entity, persist the new state on it, and close the session when the
   * engine reports a winner. Callers must hold the session queue
   * (`enqueue`) so no other action can interleave.
   */
  async applyAction(
    session: GameSession,
    action: GameAction,
  ): Promise<ActionResult> {
    if (session.status !== GameSessionStatus.ACTIVE) {
      return { ok: false, error: 'Game session is not active' };
    }

    const engineStart = performance.now();
    const result = applyAction(session.state, action);
    const engineMs = performance.now() - engineStart;
    if (!result.ok) {
      this.logger.debug(
        `session ${session.id} action ${action.type} rejected (${result.error}) engine=${engineMs.toFixed(1)}ms`,
      );
      return result;
    }

    await this.commit(session, result, action.type, engineMs);
    return result;
  }

  /**
   * Persist an engine result. Builds the change first and applies it to the
   * cached entity only after the write lands — a failed UPDATE leaves memory
   * on the last good state.
   */
  private async commit(
    session: GameSession,
    result: Extract<ActionResult, { ok: true }>,
    label: string,
    engineMs = 0,
  ): Promise<void> {
    const finished = result.state.status === 'finished';
    const patch: Pick<
      GameSession,
      'state' | 'status' | 'finishedAt' | 'winner'
    > = {
      state: result.state,
      status: finished ? GameSessionStatus.FINISHED : session.status,
      finishedAt: finished ? new Date() : session.finishedAt,
      winner: session.winner,
    };
    const placements = new Map<number, number>();
    if (finished) {
      if (result.state.winnerId !== null) {
        // Bot seats have non-numeric ids — only humans resolve to a User row.
        const winnerPk = Number(result.state.winnerId);
        if (Number.isInteger(winnerPk)) {
          patch.winner =
            session.players.find((p) => p.user.id === winnerPk)?.user ?? null;
        }
      }
      if (result.state.winningTeam !== null) {
        // Team games: every human on the winning team places first.
        for (const player of session.players) {
          placements.set(
            player.id,
            player.team === result.state.winningTeam ? 1 : 2,
          );
        }
      } else if (patch.winner) {
        for (const player of session.players) {
          if (player.user.id === patch.winner.id) placements.set(player.id, 1);
        }
      }
    }
    const saveStart = performance.now();
    // One targeted UPDATE — `save` would re-SELECT the row and its cascaded
    // players just to diff them, on every single move.
    await this.sessions.update(session.id, {
      state: patch.state,
      status: patch.status,
      finishedAt: patch.finishedAt,
      winner: patch.winner ? { id: patch.winner.id } : null,
    } as never);
    if (placements.size > 0) {
      await Promise.all(
        [...placements].map(([id, placement]) =>
          this.players.update(id, { placement }),
        ),
      );
    }
    Object.assign(session, patch);
    for (const player of session.players) {
      const placement = placements.get(player.id);
      if (placement !== undefined) player.placement = placement;
    }
    this.bumpVersion(session.id);
    if (finished) {
      // Detached: stats must never block or fail the move that ended a game.
      for (const listener of this.finishListeners) {
        void listener(session).catch((err) =>
          this.logger.error(`Finish listener failed for ${session.id}`, err),
        );
      }
    }
    this.logger.debug(
      `session ${session.id} action ${label} engine=${engineMs.toFixed(1)}ms save=${(performance.now() - saveStart).toFixed(1)}ms`,
    );
  }

  /** Same player order, fresh deal, new seed. */
  async restart(session: GameSession): Promise<GameSession> {
    session.state = createGame({
      playerIds: session.state.players.map((p) => p.id),
      teams: session.state.teams ?? undefined,
      rules: session.state.rules,
      seed: randomSeed(),
    });
    session.status = GameSessionStatus.ACTIVE;
    session.startedAt = new Date();
    session.finishedAt = null;
    session.winner = null;
    for (const player of session.players) player.placement = null;
    const saved = await this.sessions.save(session);
    this.remember(saved);
    this.bumpVersion(saved.id);
    return saved;
  }

  /** Mark a player as having left the session (forfeit/disconnect). */
  async markLeft(sessionId: number, userPk: number): Promise<void> {
    const leftAt = new Date();
    await this.players.update(
      { session: { id: sessionId }, user: { id: userPk } },
      { leftAt },
    );
    // Keep the cached copy in step, or a later cascade save would write
    // the stale null back.
    const player = this.cache
      .get(sessionId)
      ?.players.find((p) => p.user.id === userPk);
    if (player) player.leftAt = leftAt;
  }

  /**
   * Termination policy: every human has left — abandon the session so bot
   * loops, turn timers, and rejoin attempts all stop.
   */
  async abandon(session: GameSession): Promise<void> {
    const finishedAt = new Date();
    await this.sessions.update(session.id, {
      status: GameSessionStatus.ABANDONED,
      finishedAt,
    });
    session.status = GameSessionStatus.ABANDONED;
    session.finishedAt = finishedAt;
    this.evict(session.id);
  }

  /** Convenience for the gateway: current turn belongs to a bot seat. */
  currentPlayerId(state: GameState): string {
    return state.players[state.currentPlayerIndex]!.id;
  }
}
