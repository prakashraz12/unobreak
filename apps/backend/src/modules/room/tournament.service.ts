import { randomUUID } from 'node:crypto';
import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { WsException } from '@nestjs/websockets';
import type { GameState, HouseRules } from '@repo/game-engine';
import { GameSession } from '../game-session/game-session.entity.ts';
import { GameSessionService } from '../game-session/game-session.service.ts';
import { cleanHouseRules, MatchService } from '../match/match.service.ts';
import { User } from '../user/user.entity.ts';
import { GameRuntimeService } from './game-runtime.service.ts';
import { RealtimeService } from './realtime.service.ts';

export const TOURNAMENT_SIZE = 8;
export const TABLE_SIZE = 4;
export const MIN_ENTRANTS = 2;
/** Invites expire so a stale one can't be accepted hours later. */
export const TOURNAMENT_INVITE_TTL_MS = 60_000;
/** Pause between the last semi-final ending and the final's deal. */
export const FINAL_DELAY_MS = 8_000;
/** Ended tournaments stay readable this long (late bracket reloads). */
const ENDED_TTL_MS = 30 * 60_000;

export type TournamentStatus =
  'lobby' | 'semis' | 'final' | 'finished' | 'cancelled';

export interface Entrant {
  /** users.id */
  id: number;
  userId: number;
  name: string;
  avatarId: number;
  image: string | null;
}

/** One seat at a table: a human entrant or a bot. */
export interface TableSeat {
  playerId: string;
  entrant: Entrant | null;
}

export interface TournamentTable {
  /** 'A' | 'B' (semi-finals) or 'F' (final). */
  key: 'A' | 'B' | 'F';
  sessionId: number | null;
  seats: TableSeat[];
  /** Engine id of the table winner, once decided. */
  winnerId: string | null;
}

export interface Tournament {
  id: string;
  hostId: number;
  status: TournamentStatus;
  entrants: Entrant[];
  /** users.id -> invite expiry (ms). */
  invited: Map<number, number>;
  houseRules: HouseRules | null;
  semis: TournamentTable[];
  final: TournamentTable | null;
  /** The champion's seat (a human entrant or a bot). */
  champion: TableSeat | null;
  endedAt: number | null;
}

/** What clients get — no invite map, plain JSON. */
export interface TournamentView {
  id: string;
  hostId: number;
  status: TournamentStatus;
  entrants: Entrant[];
  houseRules: HouseRules | null;
  semis: TournamentTable[];
  final: TournamentTable | null;
  champion: TableSeat | null;
  size: number;
}

const toEntrant = (u: User): Entrant => ({
  id: u.id,
  userId: u.userId,
  name: u.name,
  avatarId: u.avatarId,
  image: u.customProfileImage,
});

/**
 * Split entrants across the two semi-final tables as evenly as possible
 * (5 humans → 3 + 2) and fill the rest with bots. Exported for tests.
 */
export const splitTables = (
  entrants: Entrant[],
  shuffle: <T>(xs: T[]) => T[] = fisherYates,
): [TableSeat[], TableSeat[]] => {
  const order = shuffle([...entrants]);
  const half = Math.ceil(order.length / 2);
  const build = (humans: Entrant[], tag: string): TableSeat[] =>
    Array.from({ length: TABLE_SIZE }, (_, i) => {
      const entrant = humans[i];
      return entrant
        ? { playerId: String(entrant.id), entrant }
        : { playerId: `bot-${tag}${i + 1}`, entrant: null };
    });
  return [build(order.slice(0, half), 'a'), build(order.slice(half), 'b')];
};

function fisherYates<T>(xs: T[]): T[] {
  for (let i = xs.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [xs[i], xs[j]] = [xs[j]!, xs[i]!];
  }
  return xs;
}

/**
 * Who takes a table: the engine winner, or — for a table everyone walked
 * out of — the seat holding the fewest cards (earliest seat on ties).
 */
export const tableWinner = (state: GameState): string => {
  if (state.winnerId) return state.winnerId;
  let best = state.players[0]!;
  for (const p of state.players) {
    if (p.hand.length < best.hand.length) best = p;
  }
  return best.id;
};

/**
 * Eight-player knockout: two 4-seat semi-finals (bots fill empty seats),
 * then the two table winners meet in a 1v1 final.
 *
 * In memory like the rest of the realtime runtime (single process): a
 * server restart drops open tournaments, but games already dealt keep
 * running as ordinary custom games.
 */
@Injectable()
export class TournamentService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TournamentService.name);
  private readonly tournaments = new Map<string, Tournament>();
  /** users.id -> the unfinished tournament they're in. */
  private readonly byUser = new Map<number, string>();
  /** sessionId -> tournament id, for finish hooks. */
  private readonly bySession = new Map<number, string>();
  private sweeper: NodeJS.Timeout | null = null;

  constructor(
    private readonly sessionService: GameSessionService,
    private readonly matchService: MatchService,
    private readonly runtime: GameRuntimeService,
    private readonly realtime: RealtimeService,
  ) {}

  onModuleInit() {
    this.sessionService.onFinished((s) => this.tableEnded(s));
    this.runtime.onAbandoned((s) => void this.tableEnded(s));
    this.sweeper = setInterval(() => this.sweep(), 60_000);
    this.sweeper.unref?.();
  }

  onModuleDestroy() {
    if (this.sweeper) clearInterval(this.sweeper);
  }

  view(t: Tournament): TournamentView {
    return {
      id: t.id,
      hostId: t.hostId,
      status: t.status,
      entrants: t.entrants,
      houseRules: t.houseRules,
      semis: t.semis,
      final: t.final,
      champion: t.champion,
      size: TOURNAMENT_SIZE,
    };
  }

  /** Read access: entrants, and invitees still deciding. */
  get(id: string, userPk: number): Tournament {
    const t = this.tournaments.get(id);
    if (
      !t ||
      !(t.entrants.some((e) => e.id === userPk) || this.isInvited(t, userPk))
    ) {
      throw new WsException('Tournament not found');
    }
    return t;
  }

  currentOf(userPk: number): Tournament | null {
    const id = this.byUser.get(userPk);
    return id ? (this.tournaments.get(id) ?? null) : null;
  }

  create(host: User, houseRules: HouseRules | null): Tournament {
    const open = this.currentOf(host.id);
    if (open) {
      if (open.status === 'lobby' && open.hostId === host.id) return open;
      throw new WsException('You are already in a tournament');
    }
    const t: Tournament = {
      id: randomUUID(),
      hostId: host.id,
      status: 'lobby',
      entrants: [toEntrant(host)],
      invited: new Map(),
      houseRules: houseRules ? cleanHouseRules(houseRules) : null,
      semis: [],
      final: null,
      champion: null,
      endedAt: null,
    };
    this.tournaments.set(t.id, t);
    this.byUser.set(host.id, t.id);
    return t;
  }

  /** Host only, lobby only; friendship is checked by the gateway. */
  invite(id: string, hostPk: number, target: User): Tournament {
    const t = this.requireHostLobby(id, hostPk);
    if (t.entrants.some((e) => e.id === target.id)) {
      throw new WsException('Already in this tournament');
    }
    if (t.entrants.length >= TOURNAMENT_SIZE) {
      throw new WsException('The tournament is full');
    }
    t.invited.set(target.id, Date.now() + TOURNAMENT_INVITE_TTL_MS);
    const host = t.entrants.find((e) => e.id === hostPk)!;
    this.realtime.toUserIfOnline(target.id, 'tournament:invite', {
      tournamentId: t.id,
      from: { name: host.name, userId: host.userId },
      expiresAt: t.invited.get(target.id),
    });
    return t;
  }

  /** Host only, lobby only: the rules every table of this run plays. */
  setRules(id: string, hostPk: number, house: HouseRules): Tournament {
    const t = this.requireHostLobby(id, hostPk);
    t.houseRules = cleanHouseRules(house);
    this.broadcast(t);
    return t;
  }

  join(id: string, user: User): Tournament {
    const t = this.tournaments.get(id);
    if (!t) throw new WsException('Tournament not found');
    if (t.entrants.some((e) => e.id === user.id)) return t;
    if (!this.isInvited(t, user.id)) {
      throw new WsException('This invite has expired');
    }
    if (t.status !== 'lobby') {
      throw new WsException('The tournament has already started');
    }
    if (t.entrants.length >= TOURNAMENT_SIZE) {
      throw new WsException('The tournament is full');
    }
    if (this.currentOf(user.id)) {
      throw new WsException('You are already in a tournament');
    }
    t.invited.delete(user.id);
    t.entrants.push(toEntrant(user));
    this.byUser.set(user.id, t.id);
    this.broadcast(t);
    return t;
  }

  decline(id: string, userPk: number) {
    const t = this.tournaments.get(id);
    if (t?.invited.delete(userPk)) this.broadcast(t);
  }

  /**
   * Leave the lobby. The host leaving cancels it for everyone. Once the
   * games are dealt, leaving is done at the table (the seat is bot-played).
   */
  leave(id: string, userPk: number) {
    const t = this.tournaments.get(id);
    if (!t || !t.entrants.some((e) => e.id === userPk)) return;
    if (t.status !== 'lobby') {
      throw new WsException('Leave from your table instead');
    }
    if (t.hostId === userPk) {
      this.end(t, 'cancelled');
      return;
    }
    t.entrants = t.entrants.filter((e) => e.id !== userPk);
    this.byUser.delete(userPk);
    this.broadcast(t);
  }

  async start(id: string, hostPk: number): Promise<Tournament> {
    const t = this.requireHostLobby(id, hostPk);
    if (t.entrants.length < MIN_ENTRANTS) {
      throw new WsException(`Invite at least ${MIN_ENTRANTS - 1} friend`);
    }
    t.status = 'semis';
    t.invited.clear();
    const [a, b] = splitTables(t.entrants);
    t.semis = [
      { key: 'A', sessionId: null, seats: a, winnerId: null },
      { key: 'B', sessionId: null, seats: b, winnerId: null },
    ];
    try {
      for (const table of t.semis) await this.deal(t, table);
    } catch (err) {
      this.logger.error(`Tournament ${t.id} failed to start`, err);
      this.end(t, 'cancelled');
      throw new WsException('Could not start the tournament');
    }
    this.broadcast(t);
    return t;
  }

  private requireHostLobby(id: string, hostPk: number): Tournament {
    const t = this.tournaments.get(id);
    if (!t || t.hostId !== hostPk) throw new WsException('Not your tournament');
    if (t.status !== 'lobby') {
      throw new WsException('The tournament has already started');
    }
    return t;
  }

  private isInvited(t: Tournament, userPk: number): boolean {
    const until = t.invited.get(userPk);
    return until !== undefined && until > Date.now();
  }

  /** Create the table's match + session and send its humans in. */
  private async deal(t: Tournament, table: TournamentTable) {
    const humans = table.seats.flatMap((s) => (s.entrant ? [s.entrant] : []));
    // 4-seat custom layouts are teamed, so semis seat in order instead
    // (humans first, bots after); the 1v1 final pins its two seats.
    const final = table.key === 'F';
    const match = await this.matchService.createTableMatch({
      playerPks: humans.map((h) => h.id),
      creatorId: t.hostId,
      seats: final ? table.seats.map((s) => s.entrant?.id ?? null) : null,
      houseRules: t.houseRules,
    });
    const bots = table.seats.filter((s) => !s.entrant).map((s) => s.playerId);
    const session = await this.sessionService.createSession(match, bots);
    // Engine ids are what the session actually seated (bot ids may differ
    // from the planned ones in a pinned layout) — record them.
    table.seats = session.state.players.map((p) => ({
      playerId: p.id,
      entrant: humans.find((h) => String(h.id) === p.id) ?? null,
    }));
    table.sessionId = session.id;
    this.bySession.set(session.id, t.id);
    this.runtime.tagTournament(session.id, t.id);
    for (const h of humans) {
      this.realtime.toUserIfOnline(h.id, 'game:started', {
        sessionId: session.id,
      });
    }
    await this.runtime.broadcastViews(session);
    void this.runtime.runBots(session.id);
  }

  /** A tournament table finished (or was abandoned): advance the bracket. */
  private async tableEnded(session: GameSession) {
    const id = this.bySession.get(session.id);
    const t = id ? this.tournaments.get(id) : undefined;
    if (!t) return;
    this.bySession.delete(session.id);
    const table = [...t.semis, t.final].find(
      (x) => x?.sessionId === session.id,
    );
    if (!table || table.winnerId) return;
    table.winnerId = tableWinner(session.state);
    if (table.key === 'F') {
      t.champion = table.seats.find((s) => s.playerId === table.winnerId)!;
      this.end(t, 'finished');
      return;
    }
    if (t.semis.some((s) => !s.winnerId)) {
      this.broadcast(t);
      return;
    }
    const finalists = t.semis.map((s) =>
      s.seats.find((x) => x.playerId === s.winnerId)!,
    );
    if (finalists.every((f) => !f.entrant)) {
      // Bots took both tables: no human left to play for — call it.
      t.champion = finalists[Math.floor(Math.random() * 2)]!;
      this.end(t, 'finished');
      return;
    }
    t.status = 'final';
    t.final = {
      key: 'F',
      sessionId: null,
      seats: finalists,
      winnerId: null,
    };
    this.broadcast(t);
    // Let finalists see the result screen for a moment before re-dealing.
    setTimeout(() => {
      void this.deal(t, t.final!)
        .then(() => this.broadcast(t))
        .catch((err) => {
          this.logger.error(`Tournament ${t.id} final failed`, err);
          this.end(t, 'cancelled');
        });
    }, FINAL_DELAY_MS).unref?.();
  }

  private end(t: Tournament, status: 'finished' | 'cancelled') {
    t.status = status;
    t.endedAt = Date.now();
    t.invited.clear();
    for (const e of t.entrants) {
      if (this.byUser.get(e.id) === t.id) this.byUser.delete(e.id);
    }
    this.broadcast(t);
  }

  private broadcast(t: Tournament) {
    const view = this.view(t);
    for (const e of t.entrants) {
      this.realtime.toUserIfOnline(e.id, 'tournament:updated', view);
    }
  }

  private sweep() {
    const now = Date.now();
    for (const [id, t] of this.tournaments) {
      if (t.endedAt !== null && now - t.endedAt > ENDED_TTL_MS) {
        this.tournaments.delete(id);
        for (const table of [...t.semis, t.final]) {
          if (table?.sessionId) this.runtime.untagTournament(table.sessionId);
        }
      }
    }
  }
}
