'use client';

import Link from 'next/link';
import TrendChart from '../components/trend-chart';
import { Icon } from '../components/icons';
import {
  Avatar,
  Card,
  CardHeader,
  Delta,
  ErrorNote,
  GhostButton,
  PageHeader,
  StatCard,
} from '../components/ui';
import { useAdmin, type LeaderboardEntry, type Overview } from '../lib/api';
import { compact, flag, fmt } from '../lib/format';

export default function OverviewPage() {
  const { data, error, loading, refresh } = useAdmin<Overview>(
    '/overview',
    30_000,
  );
  const top = useAdmin<LeaderboardEntry[]>('/leaderboard?scope=rating');
  const u = data?.users;
  const g = data?.games;
  const signups30 = data?.signups.reduce((s, d) => s + d.count, 0) ?? 0;
  const games30 = data?.gamesDaily.reduce((s, d) => s + d.count, 0) ?? 0;
  const maxCountry = Math.max(
    1,
    ...(data?.countries.map((c) => c.users) ?? []),
  );

  return (
    <>
      <PageHeader
        title="Overview"
        description="Players and games across UnoBreak. Refreshes every 30 seconds."
        actions={
          <GhostButton onClick={refresh} disabled={loading}>
            <Icon name="refresh" className="size-3.5" />
            Refresh
          </GhostButton>
        }
      />

      {error && (
        <div className="mb-6">
          <ErrorNote message={error.message} />
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="Total users"
          icon="users"
          loading={!u}
          value={u && fmt(u.total)}
          sub={u && <>{fmt(u.played)} have played a game</>}
        />
        <StatCard
          label="Online now"
          icon="pulse"
          loading={!u}
          value={u && fmt(u.online)}
          sub={u && <>{fmt(u.active24h)} active in the last 24h</>}
        />
        <StatCard
          label="New this week"
          icon="arrowUp"
          loading={!u}
          value={u && fmt(u.newWeek)}
          sub={
            u && (
              <>
                <Delta now={u.newWeek} before={u.newPrevWeek} /> vs previous
                week · {fmt(u.newToday)} today
              </>
            )
          }
        />
        <StatCard
          label="Games played"
          icon="game"
          loading={!g}
          value={g && compact(g.finished)}
          sub={
            g && (
              <>
                {fmt(g.finished24h)} in 24h · {fmt(g.live)} live now
              </>
            )
          }
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader
            title="New users"
            hint={`${fmt(signups30)} sign-ups in the last 30 days`}
          />
          <div className="px-3 pt-4 pb-3">
            {data ? (
              <TrendChart data={data.signups} variant="area" unit="sign-ups" />
            ) : (
              <div className="skeleton mx-2 h-[220px]" />
            )}
          </div>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader
            title="Games finished"
            hint={`${fmt(games30)} games in the last 30 days`}
          />
          <div className="px-3 pt-4 pb-3">
            {data ? (
              <TrendChart data={data.gamesDaily} variant="bar" unit="games" />
            ) : (
              <div className="skeleton mx-2 h-[220px]" />
            )}
          </div>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader
            title="Top players"
            hint="By ranked rating"
            right={
              <Link
                href="/leaderboard"
                className="text-[13px] font-medium text-ink-2 hover:text-ink"
              >
                View all →
              </Link>
            }
          />
          <ul className="mt-3 px-2 pb-2">
            {top.data
              ? top.data.slice(0, 5).map((p, i) => (
                  <li
                    key={p.userId}
                    className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-subtle"
                  >
                    <span className="w-4 text-[13px] text-ink-3 tabular-nums">
                      {i + 1}
                    </span>
                    <Avatar
                      seed={p.userId}
                      name={p.name}
                      image={p.image}
                      online={p.isOnline}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{p.name}</div>
                      <div className="text-[12px] text-ink-3">
                        {fmt(p.wins)} wins · {fmt(p.matches)} games
                      </div>
                    </div>
                    <span className="font-mono text-[13px] font-medium tabular-nums">
                      {fmt(p.value)}
                    </span>
                  </li>
                ))
              : Array.from({ length: 5 }, (_, i) => (
                  <li key={i} className="flex items-center gap-3 px-3 py-3">
                    <div className="skeleton size-8 rounded-full" />
                    <div className="skeleton h-4 flex-1" />
                  </li>
                ))}
            {top.data?.length === 0 && (
              <li className="px-3 py-6 text-center text-ink-3">
                No ranked players yet.
              </li>
            )}
          </ul>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title="Top countries" hint="Where players sign up from" />
          <ul className="mt-4 space-y-3.5 px-5 pb-5">
            {data
              ? data.countries.map((c) => (
                  <li key={`${c.country}-${c.countryCode}`}>
                    <div className="flex items-center justify-between text-[13px]">
                      <span className="flex items-center gap-2">
                        <span className="w-5">
                          {flag(c.countryCode) || '🌐'}
                        </span>
                        {c.country}
                      </span>
                      <span className="text-ink-2 tabular-nums">
                        {fmt(c.users)}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-ink"
                        style={{ width: `${(c.users / maxCountry) * 100}%` }}
                      />
                    </div>
                  </li>
                ))
              : Array.from({ length: 5 }, (_, i) => (
                  <li key={i} className="skeleton h-7" />
                ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
