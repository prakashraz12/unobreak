'use client';

import { useState } from 'react';
import {
  Avatar,
  Card,
  ErrorNote,
  PageHeader,
  Segmented,
} from '../../components/ui';
import { useAdmin, type LeaderboardEntry } from '../../lib/api';
import { cn, flag, fmt, timeAgo, winRate } from '../../lib/format';

type Scope = 'rating' | 'wins' | 'weekly';

const SCOPES: Record<Scope, { label: string; value: string; hint: string }> = {
  rating: {
    label: 'Rating',
    value: 'Rating',
    hint: 'Ranked Elo rating from public Solo games',
  },
  wins: { label: 'All-time wins', value: 'Wins', hint: 'Total games won' },
  weekly: {
    label: 'This week',
    value: 'Wins (7d)',
    hint: 'Games won in the last 7 days',
  },
};

const MEDALS = ['#f5c542', '#c9ced6', '#d99a6c'];

export default function LeaderboardPage() {
  const [scope, setScope] = useState<Scope>('rating');
  const { data, error } = useAdmin<LeaderboardEntry[]>(
    `/leaderboard?scope=${scope}`,
  );
  const meta = SCOPES[scope];
  const podium = data?.slice(0, 3) ?? [];

  return (
    <>
      <PageHeader
        title="Leaderboard"
        description={`${meta.hint} · top 100`}
        actions={
          <Segmented
            value={scope}
            onChange={setScope}
            options={(Object.keys(SCOPES) as Scope[]).map((s) => ({
              value: s,
              label: SCOPES[s].label,
            }))}
          />
        }
      />

      {error && (
        <div className="mb-4">
          <ErrorNote message={error.message} />
        </div>
      )}

      <div className="mb-4 grid gap-4 sm:grid-cols-3">
        {(data ? podium : [null, null, null]).map((p, i) => (
          <Card key={p?.userId ?? i} className="relative overflow-hidden p-5">
            <div
              className="pointer-events-none absolute -top-16 -right-16 size-44 rounded-full opacity-40 blur-2xl"
              style={{ background: MEDALS[i] }}
            />
            {p ? (
              <div className="relative">
                <div className="flex items-center justify-between">
                  <Avatar
                    seed={p.userId}
                    name={p.name}
                    image={p.image}
                    size={44}
                    online={p.isOnline}
                  />
                  <span
                    className="grid size-7 place-items-center rounded-full text-[12px] font-semibold text-black/70"
                    style={{ background: MEDALS[i] }}
                  >
                    {i + 1}
                  </span>
                </div>
                <div className="mt-4 truncate text-[15px] font-semibold">
                  {p.name}
                </div>
                <div className="text-[12px] text-ink-3">
                  {flag(p.countryCode)} {p.country ?? 'Unknown'} ·{' '}
                  <span className="font-mono">#{p.userId}</span>
                </div>
                <div className="mt-4 flex items-baseline gap-1.5">
                  <span className="text-[28px] leading-none font-semibold tracking-[-0.03em] tabular-nums">
                    {fmt(p.value)}
                  </span>
                  <span className="text-[12px] text-ink-3">{meta.value}</span>
                </div>
              </div>
            ) : (
              <div className="relative space-y-3">
                <div className="skeleton size-11 rounded-full" />
                <div className="skeleton h-4 w-32" />
                <div className="skeleton h-7 w-20" />
              </div>
            )}
          </Card>
        ))}
      </div>

      <Card className="overflow-hidden">
        <table className="w-full text-left text-[13px]">
          <thead>
            <tr className="border-b border-line text-[12px] text-ink-3">
              <th className="w-16 py-3 pl-5 font-medium">Rank</th>
              <th className="px-3 py-3 font-medium">Player</th>
              <th className="px-3 py-3 text-right font-medium">Games</th>
              <th className="px-3 py-3 text-right font-medium">Wins</th>
              <th className="px-3 py-3 text-right font-medium">Win rate</th>
              <th className="px-3 py-3 font-medium">Last active</th>
              <th className="py-3 pr-5 pl-3 text-right font-medium">
                {meta.value}
              </th>
            </tr>
          </thead>
          <tbody>
            {data
              ? data.map((p, i) => (
                  <tr
                    key={p.userId}
                    className="border-b border-line last:border-0 hover:bg-subtle"
                  >
                    <td className="py-3 pl-5">
                      <span
                        className={cn(
                          'inline-grid size-6 place-items-center rounded-full text-[12px] tabular-nums',
                          i < 3 ? 'font-semibold text-black/70' : 'text-ink-3',
                        )}
                        style={i < 3 ? { background: MEDALS[i] } : undefined}
                      >
                        {i + 1}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar
                          seed={p.userId}
                          name={p.name}
                          image={p.image}
                          online={p.isOnline}
                        />
                        <div className="min-w-0">
                          <div className="truncate font-medium">{p.name}</div>
                          <div className="text-[12px] text-ink-3">
                            {flag(p.countryCode)} {p.country ?? 'Unknown'}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      {fmt(p.matches)}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      {fmt(p.wins)}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      {p.matches ? `${winRate(p.wins, p.matches)}%` : '—'}
                    </td>
                    <td className="px-3 py-3 text-ink-2">
                      {p.isOnline ? 'Online' : timeAgo(p.lastActive)}
                    </td>
                    <td className="py-3 pr-5 pl-3 text-right font-mono font-medium tabular-nums">
                      {fmt(p.value)}
                    </td>
                  </tr>
                ))
              : Array.from({ length: 8 }, (_, i) => (
                  <tr key={i} className="border-b border-line last:border-0">
                    <td colSpan={7} className="px-5 py-3.5">
                      <div className="skeleton h-6" />
                    </td>
                  </tr>
                ))}
            {data?.length === 0 && (
              <tr>
                <td colSpan={7} className="py-14 text-center text-ink-3">
                  No players on this board yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
    </>
  );
}
