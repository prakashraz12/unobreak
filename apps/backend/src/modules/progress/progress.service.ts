import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';
import { GameSessionStatus, MatchType } from '../../common/constant.ts';
import type { GameSession } from '../game-session/game-session.entity.ts';
import { GameSessionService } from '../game-session/game-session.service.ts';
import { User } from '../user/user.entity.ts';
import { MissionClaim } from './mission-claim.entity.ts';
import {
  eloDelta,
  MISSIONS,
  streaks,
  utcDay,
  type DayTally,
} from './missions.ts';

const PG_UNIQUE_VIOLATION = '23505';
/** How far back streaks look (most recent games). */
const STREAK_WINDOW = 500;
const BOARD_SIZE = 50;

/** A player won if they placed first, or (legacy rows) were the winner. */
const WON_SQL = `(gsp.placement = 1 OR gs."winnerId" = gsp."userId")`;

export interface PlayerStats {
  gamesPlayed: number;
  wins: number;
  winRate: number;
  currentStreak: number;
  bestStreak: number;
  rating: number;
  rank: number | null;
  coins: number;
}

export interface LeaderboardRow {
  userId: number;
  name: string;
  avatarId: number;
  image: string | null;
  value: number;
}

export interface MissionView {
  id: string;
  title: string;
  goal: number;
  progress: number;
  reward: number;
  claimed: boolean;
}

/**
 * Player progress: lifetime stats, ranked rating, leaderboards and daily
 * missions. Results are recorded from the game-finished hook, so the game
 * pipeline never waits on (or fails because of) any of this.
 */
@Injectable()
export class ProgressService implements OnModuleInit {
  private readonly logger = new Logger(ProgressService.name);

  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(MissionClaim)
    private readonly claims: Repository<MissionClaim>,
    private readonly sessions: GameSessionService,
  ) {}

  onModuleInit() {
    this.sessions.onFinished((session) => this.recordResult(session));
  }

  /** Lifetime stats for every human, then ratings for ranked games. */
  async recordResult(session: GameSession): Promise<void> {
    if (session.status !== GameSessionStatus.FINISHED) return;
    const won = (pk: number) => {
      const p = session.players.find((x) => x.user.id === pk);
      return p?.placement === 1 || session.winner?.id === pk;
    };
    for (const p of session.players) {
      const w = won(p.user.id) ? 1 : 0;
      await this.users.query(
        `UPDATE "users" SET "stats" = jsonb_build_object(
           'totalMatches', COALESCE(("stats"->>'totalMatches')::int, 0) + 1,
           'totalWins', COALESCE(("stats"->>'totalWins')::int, 0) + $2,
           'totalLosses', COALESCE(("stats"->>'totalLosses')::int, 0) + $3
         ) WHERE "id" = $1`,
        [p.user.id, w, 1 - w],
      );
    }
    await this.updateRatings(session, won);
  }

  /**
   * Ranked = public Solo games with at least two humans and a human winner.
   * The winner plays an Elo match against each other human.
   */
  private async updateRatings(
    session: GameSession,
    won: (pk: number) => boolean,
  ) {
    if (session.match?.type !== MatchType.SOLO) return;
    const pks = session.players.map((p) => p.user.id);
    if (pks.length < 2) return;
    const winnerPk = pks.find(won);
    if (winnerPk === undefined) return;
    const rows = await this.users.find({
      where: pks.map((id) => ({ id })),
      select: { id: true, rating: true },
    });
    const rating = new Map(rows.map((u) => [u.id, u.rating]));
    const deltas = new Map<number, number>(pks.map((pk) => [pk, 0]));
    for (const loser of pks.filter((pk) => pk !== winnerPk)) {
      const w = rating.get(winnerPk) ?? 1000;
      const l = rating.get(loser) ?? 1000;
      deltas.set(winnerPk, deltas.get(winnerPk)! + eloDelta(w, l, 1));
      deltas.set(loser, deltas.get(loser)! + eloDelta(l, w, 0));
    }
    for (const [pk, delta] of deltas) {
      if (delta === 0) continue;
      // Relative update: concurrent games can't overwrite each other.
      await this.users.query(
        `UPDATE "users" SET "rating" = GREATEST(0, "rating" + $2) WHERE "id" = $1`,
        [pk, delta],
      );
    }
  }

  async statsFor(userId: number): Promise<PlayerStats> {
    const user = await this.users.findOne({
      where: { userId },
      select: { id: true, rating: true, coins: true, stats: true },
    });
    if (!user) throw new NotFoundException(`User ${userId} not found`);
    const [totals] = (await this.users.query(
      `SELECT COUNT(*)::int AS played,
              COUNT(*) FILTER (WHERE ${WON_SQL})::int AS wins
         FROM "game_session_players" gsp
         JOIN "game_sessions" gs ON gs."id" = gsp."sessionId"
        WHERE gsp."userId" = $1 AND gs."status" = 'FINISHED'`,
      [user.id],
    )) as { played: number; wins: number }[];
    const recent = (await this.users.query(
      `SELECT ${WON_SQL} AS won
         FROM "game_session_players" gsp
         JOIN "game_sessions" gs ON gs."id" = gsp."sessionId"
        WHERE gsp."userId" = $1 AND gs."status" = 'FINISHED'
        ORDER BY gs."finishedAt" DESC
        LIMIT ${STREAK_WINDOW}`,
      [user.id],
    )) as { won: boolean }[];
    const { current, best } = streaks(recent.map((r) => r.won));
    const played = totals?.played ?? 0;
    const wins = totals?.wins ?? 0;
    const ranked = (user.stats?.totalMatches ?? 0) > 0;
    const [above] = ranked
      ? ((await this.users.query(
          `SELECT COUNT(*)::int AS n FROM "users"
            WHERE "rating" > $1 AND COALESCE(("stats"->>'totalMatches')::int, 0) > 0`,
          [user.rating],
        )) as { n: number }[])
      : [];
    return {
      gamesPlayed: played,
      wins,
      winRate: played === 0 ? 0 : Math.round((wins / played) * 100),
      currentStreak: current,
      bestStreak: best,
      rating: user.rating,
      rank: above ? above.n + 1 : null,
      coins: user.coins,
    };
  }

  /** Top players by rating, or by wins in the last 7 days. */
  async leaderboard(scope: 'rating' | 'weekly'): Promise<LeaderboardRow[]> {
    const rows = (await (scope === 'rating'
      ? this.users.query(
          `SELECT "userId", "name", "avatarId", "customProfileImage" AS image,
                  "rating" AS value
             FROM "users"
            WHERE COALESCE(("stats"->>'totalMatches')::int, 0) > 0
            ORDER BY "rating" DESC, "id" ASC
            LIMIT ${BOARD_SIZE}`,
        )
      : this.users.query(
          `SELECT u."userId", u."name", u."avatarId",
                  u."customProfileImage" AS image, COUNT(*)::int AS value
             FROM "game_session_players" gsp
             JOIN "game_sessions" gs ON gs."id" = gsp."sessionId"
             JOIN "users" u ON u."id" = gsp."userId"
            WHERE gs."status" = 'FINISHED'
              AND gs."finishedAt" > now() - interval '7 days'
              AND ${WON_SQL}
            GROUP BY u."id"
            ORDER BY value DESC, u."id" ASC
            LIMIT ${BOARD_SIZE}`,
        ))) as LeaderboardRow[];
    return rows;
  }

  /** Today's tally for one user (UTC day). */
  private async tallyToday(userPk: number): Promise<DayTally> {
    const rows = (await this.users.query(
      `SELECT ${WON_SQL} AS won,
              gsp."team" IS NOT NULL AS teamed,
              gs."state"->>'winnerId' = $2 AND
                gs."state"->'discardPile'->-1->>'value' = 'wild4' AS wild4
         FROM "game_session_players" gsp
         JOIN "game_sessions" gs ON gs."id" = gsp."sessionId"
        WHERE gsp."userId" = $1 AND gs."status" = 'FINISHED'
          AND gs."finishedAt" >= date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'`,
      [userPk, String(userPk)],
    )) as { won: boolean; teamed: boolean; wild4: boolean }[];
    return {
      played: rows.length,
      wins: rows.filter((r) => r.won).length,
      wild4Wins: rows.filter((r) => r.won && r.wild4).length,
      teamWins: rows.filter((r) => r.won && r.teamed).length,
    };
  }

  private async userPkOf(userId: number) {
    const user = await this.users.findOne({
      where: { userId },
      select: { id: true },
    });
    if (!user) throw new NotFoundException(`User ${userId} not found`);
    return user.id;
  }

  async missions(userId: number): Promise<{
    day: string;
    resetsAt: string;
    missions: MissionView[];
  }> {
    const pk = await this.userPkOf(userId);
    const day = utcDay();
    const [tally, claimed] = await Promise.all([
      this.tallyToday(pk),
      this.claims.find({ where: { user: { id: pk }, day } }),
    ]);
    const done = new Set(claimed.map((c) => c.missionId));
    const tomorrow = new Date(`${day}T00:00:00.000Z`);
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    return {
      day,
      resetsAt: tomorrow.toISOString(),
      missions: MISSIONS.map((m) => ({
        id: m.id,
        title: m.title,
        goal: m.goal,
        progress: Math.min(m.goal, tally[m.metric]),
        reward: m.reward,
        claimed: done.has(m.id),
      })),
    };
  }

  /** Claim a completed mission's coins — once per mission per day. */
  async claim(userId: number, missionId: string): Promise<{ coins: number }> {
    const mission = MISSIONS.find((m) => m.id === missionId);
    if (!mission) throw new NotFoundException(`Mission ${missionId} not found`);
    const pk = await this.userPkOf(userId);
    const tally = await this.tallyToday(pk);
    if (tally[mission.metric] < mission.goal) {
      throw new BadRequestException('Mission not complete yet');
    }
    try {
      return await this.users.manager.transaction(async (manager) => {
        await manager.insert(MissionClaim, {
          user: { id: pk },
          missionId,
          day: utcDay(),
          reward: mission.reward,
        });
        const [row] = (await manager.query(
          `UPDATE "users" SET "coins" = "coins" + $2 WHERE "id" = $1 RETURNING "coins"`,
          [pk, mission.reward],
        )) as [{ coins: number }[], number];
        return { coins: row[0]!.coins };
      });
    } catch (err) {
      if (
        err instanceof QueryFailedError &&
        (err.driverError as { code?: string }).code === PG_UNIQUE_VIOLATION
      ) {
        throw new BadRequestException('Already claimed today');
      }
      throw err;
    }
  }
}
