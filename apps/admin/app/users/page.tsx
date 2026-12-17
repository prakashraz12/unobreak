'use client';

import { useEffect, useState } from 'react';
import { Icon } from '../../components/icons';
import {
  Avatar,
  Badge,
  Card,
  ErrorNote,
  GhostButton,
  PageHeader,
  Segmented,
} from '../../components/ui';
import { useAdmin, type UserPage } from '../../lib/api';
import { flag, fmt, shortDate, timeAgo, winRate } from '../../lib/format';

type Sort = 'newest' | 'active' | 'rating' | 'wins';
const TAKE = 25;

export default function UsersPage() {
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<Sort>('newest');
  const [page, setPage] = useState(0);

  useEffect(() => {
    const id = setTimeout(() => {
      setSearch(input.trim());
      setPage(0);
    }, 300);
    return () => clearTimeout(id);
  }, [input]);

  const qs = new URLSearchParams({
    sort,
    page: String(page),
    take: String(TAKE),
    ...(search && { search }),
  });
  const { data, error, loading } = useAdmin<UserPage>(`/users?${qs}`);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.take)) : 1;

  return (
    <>
      <PageHeader
        title="Users"
        description={
          data
            ? `${fmt(data.total)} ${search ? 'matching' : 'registered'} players`
            : 'Registered players'
        }
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex h-9 w-full max-w-sm items-center gap-2 rounded-full border border-line px-3.5 focus-within:border-ink-3 focus-within:ring-4 focus-within:ring-black/5">
          <Icon name="search" className="size-4 text-ink-3" />
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Search name, email or player ID"
            className="h-full flex-1 bg-transparent text-[13px] outline-none placeholder:text-ink-3"
          />
        </div>
        <Segmented
          value={sort}
          onChange={(v) => {
            setSort(v);
            setPage(0);
          }}
          options={[
            { value: 'newest', label: 'Newest' },
            { value: 'active', label: 'Last active' },
            { value: 'rating', label: 'Rating' },
            { value: 'wins', label: 'Wins' },
          ]}
        />
      </div>

      {error && (
        <div className="mb-4">
          <ErrorNote message={error.message} />
        </div>
      )}

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead>
              <tr className="border-b border-line text-[12px] text-ink-3">
                <th className="py-3 pr-3 pl-5 font-medium">Player</th>
                <th className="px-3 py-3 font-medium">Country</th>
                <th className="px-3 py-3 text-right font-medium">Rating</th>
                <th className="px-3 py-3 text-right font-medium">Games</th>
                <th className="px-3 py-3 text-right font-medium">Win rate</th>
                <th className="px-3 py-3 text-right font-medium">Coins</th>
                <th className="px-3 py-3 font-medium">Last active</th>
                <th className="py-3 pr-5 pl-3 font-medium">Joined</th>
              </tr>
            </thead>
            <tbody className={loading && data ? 'opacity-60' : undefined}>
              {data
                ? data.data.map((u) => (
                    <tr
                      key={u.userId}
                      className="border-b border-line last:border-0 hover:bg-subtle"
                    >
                      <td className="py-3 pr-3 pl-5">
                        <div className="flex items-center gap-3">
                          <Avatar
                            seed={u.userId}
                            name={u.name}
                            image={u.image}
                            online={u.isOnline}
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 font-medium">
                              <span className="truncate">{u.name}</span>
                              {u.isGoogle && <Badge>Google</Badge>}
                            </div>
                            <div className="truncate text-[12px] text-ink-3">
                              {u.email} ·{' '}
                              <span className="font-mono">#{u.userId}</span>
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-ink-2">
                        {u.country ? (
                          <>
                            {flag(u.countryCode)} {u.country}
                          </>
                        ) : (
                          <span className="text-ink-3">—</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums">
                        {fmt(u.rating)}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {fmt(u.matches)}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {u.matches ? `${winRate(u.wins, u.matches)}%` : '—'}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {fmt(u.coins)}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        {u.isOnline ? (
                          <Badge tone="green">
                            <span className="size-1.5 rounded-full bg-emerald-500" />
                            Online
                          </Badge>
                        ) : (
                          <span className="text-ink-2">
                            {timeAgo(u.lastActive)}
                          </span>
                        )}
                      </td>
                      <td className="py-3 pr-5 pl-3 whitespace-nowrap text-ink-2">
                        {shortDate(u.createdAt)}
                      </td>
                    </tr>
                  ))
                : Array.from({ length: 8 }, (_, i) => (
                    <tr key={i} className="border-b border-line last:border-0">
                      <td colSpan={8} className="px-5 py-3.5">
                        <div className="skeleton h-6" />
                      </td>
                    </tr>
                  ))}
              {data?.data.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-14 text-center text-ink-3">
                    No players found{search && ` for “${search}”`}.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between border-t border-line px-5 py-3 text-[12px] text-ink-3">
          <span>
            Page {page + 1} of {pages}
          </span>
          <div className="flex gap-2">
            <GhostButton
              onClick={() => setPage((p) => p - 1)}
              disabled={page === 0 || loading}
              title="Previous page"
            >
              <Icon name="chevronLeft" className="size-3.5" />
              Prev
            </GhostButton>
            <GhostButton
              onClick={() => setPage((p) => p + 1)}
              disabled={page + 1 >= pages || loading}
              title="Next page"
            >
              Next
              <Icon name="chevronRight" className="size-3.5" />
            </GhostButton>
          </div>
        </div>
      </Card>
    </>
  );
}
