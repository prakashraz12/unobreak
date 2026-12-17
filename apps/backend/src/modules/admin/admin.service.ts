import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../user/user.entity.ts';
import { clampPageSize } from '../../common/dto/pagination.dto.ts';

/** A player won if they placed first, or (legacy rows) were the winner. */
const WON_SQL = `(gsp.placement = 1 OR gs."winnerId" = gsp."userId")`;
const SERIES_DAYS = 30;
const BOARD_SIZE = 100;

export type UserSort = 'newest' | 'rating' | 'wins' | 'active';
export type BoardScope = 'rating' | 'wins' | 'weekly';

const USER_ORDER: Record<UserSort, string> = {
  newest: `u."createdAt" DESC`,
  rating: `u."rating" DESC`,
  wins: `COALESCE((u."stats"->>'totalWins')::int, 0) DESC`,
  active: `(u."activity"->>'lastActive')::timestamptz DESC NULLS LAST`,
};

/** Columns safe to show in the backoffice: never password, OTP or Google id. */
const USER_COLUMNS = `
  u."userId", u."name", u."email", u."avatarId",
  u."customProfileImage" AS image,
  NULLIF(u."geoData"->>'country', '') AS country,
  NULLIF(u."geoData"->>'countryCode', '') AS "countryCode",
  u."rating", u."coins",
  COALESCE((u."stats"->>'totalMatches')::int, 0) AS matches,
  COALESCE((u."stats"->>'totalWins')::int, 0) AS wins,
  COALESCE((u."activity"->>'isOnline')::boolean, false) AS "isOnline",
  u."activity"->>'lastActive' AS "lastActive",
  u."googleId" IS NOT NULL AS "isGoogle",
  u."isEmailVerified", u."createdAt"`;

/** Read-only queries behind the backoffice dashboard. */
@Injectable()
export class AdminService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  async overview() {
    const [[users], [games], signups, gamesDaily, countries] =
      await Promise.all([
        this.users.query(
          `SELECT COUNT(*)::int AS total,
                  COUNT(*) FILTER (WHERE COALESCE(("activity"->>'isOnline')::boolean, false))::int AS online,
                  COUNT(*) FILTER (WHERE "createdAt" >= date_trunc('day', now()))::int AS "newToday",
                  COUNT(*) FILTER (WHERE "createdAt" >= now() - interval '7 days')::int AS "newWeek",
                  COUNT(*) FILTER (WHERE "createdAt" >= now() - interval '14 days'
                                     AND "createdAt" < now() - interval '7 days')::int AS "newPrevWeek",
                  COUNT(*) FILTER (WHERE ("activity"->>'lastActive')::timestamptz >= now() - interval '1 day')::int AS "active24h",
                  COUNT(*) FILTER (WHERE COALESCE(("stats"->>'totalMatches')::int, 0) > 0)::int AS "played"
             FROM "users"`,
        ),
        this.users.query(
          `SELECT COUNT(*) FILTER (WHERE "status" = 'FINISHED')::int AS finished,
                  COUNT(*) FILTER (WHERE "status" = 'ACTIVE')::int AS live,
                  COUNT(*) FILTER (WHERE "status" = 'FINISHED'
                                     AND "finishedAt" >= now() - interval '1 day')::int AS "finished24h"
             FROM "game_sessions"`,
        ),
        this.dailySeries(`"users"`, `"createdAt"`),
        this.dailySeries(
          `"game_sessions"`,
          `"finishedAt"`,
          `"status" = 'FINISHED'`,
        ),
        this.users.query(
          `SELECT COALESCE(NULLIF("geoData"->>'country', ''), 'Unknown') AS country,
                  NULLIF("geoData"->>'countryCode', '') AS "countryCode",
                  COUNT(*)::int AS users
             FROM "users"
            GROUP BY 1, 2
            ORDER BY users DESC
            LIMIT 6`,
        ),
      ]);
    return { users, games, signups, gamesDaily, countries };
  }

  /** One row per day for the last SERIES_DAYS days, zero-filled. */
  private dailySeries(
    table: string,
    column: string,
    where = 'TRUE',
  ): Promise<{ day: string; count: number }[]> {
    return this.users.query(
      `SELECT to_char(d.day, 'YYYY-MM-DD') AS day, COUNT(t.*)::int AS count
         FROM generate_series(
                date_trunc('day', now()) - interval '${SERIES_DAYS - 1} days',
                date_trunc('day', now()),
                interval '1 day'
              ) AS d(day)
         LEFT JOIN ${table} t
           ON ${where}
          AND t.${column} >= d.day
          AND t.${column} < d.day + interval '1 day'
        GROUP BY d.day
        ORDER BY d.day`,
    );
  }

  async listUsers(opts: {
    search?: string;
    sort?: UserSort;
    page?: number;
    take?: number;
  }) {
    const take = clampPageSize(opts.take);
    const page = Math.max(Math.trunc(opts.page ?? 0) || 0, 0);
    const search = opts.search?.trim();
    const params: unknown[] = [];
    let where = 'TRUE';
    if (search) {
      params.push(`%${search.replace(/[\\%_]/g, (c) => `\\${c}`)}%`, search);
      where = `(u."name" ILIKE $1 OR u."email" ILIKE $1 OR u."userId"::text = $2)`;
    }
    const order = USER_ORDER[opts.sort ?? 'newest'];
    const [rows, [{ total }]] = await Promise.all([
      this.users.query(
        `SELECT ${USER_COLUMNS} FROM "users" u
          WHERE ${where}
          ORDER BY ${order}, u."id" DESC
          LIMIT ${take} OFFSET ${page * take}`,
        params,
      ),
      this.users.query(
        `SELECT COUNT(*)::int AS total FROM "users" u WHERE ${where}`,
        params,
      ),
    ]);
    return { data: rows, page, take, total };
  }

  /** Top players by rating, all-time wins, or wins in the last 7 days. */
  async leaderboard(scope: BoardScope) {
    if (scope === 'weekly') {
      return this.users.query(
        `SELECT ${USER_COLUMNS}, COUNT(*)::int AS value
           FROM "game_session_players" gsp
           JOIN "game_sessions" gs ON gs."id" = gsp."sessionId"
           JOIN "users" u ON u."id" = gsp."userId"
          WHERE gs."status" = 'FINISHED'
            AND gs."finishedAt" > now() - interval '7 days'
            AND ${WON_SQL}
          GROUP BY u."id"
          ORDER BY value DESC, u."id" ASC
          LIMIT ${BOARD_SIZE}`,
      );
    }
    const value =
      scope === 'rating'
        ? `u."rating"`
        : `COALESCE((u."stats"->>'totalWins')::int, 0)`;
    return this.users.query(
      `SELECT ${USER_COLUMNS}, ${value} AS value
         FROM "users" u
        WHERE COALESCE((u."stats"->>'totalMatches')::int, 0) > 0
        ORDER BY value DESC, u."id" ASC
        LIMIT ${BOARD_SIZE}`,
    );
  }
}
