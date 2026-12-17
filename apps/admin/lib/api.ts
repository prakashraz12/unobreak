'use client';

import { useCallback, useEffect, useState } from 'react';

const BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:3001';
const KEY_STORAGE = 'unobreak-admin-key';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export const adminKey = {
  get: () =>
    typeof window === 'undefined' ? null : sessionStorage.getItem(KEY_STORAGE),
  set: (key: string) => sessionStorage.setItem(KEY_STORAGE, key),
  clear: () => sessionStorage.removeItem(KEY_STORAGE),
};

export async function adminFetch<T>(
  path: string,
  key = adminKey.get(),
): Promise<T> {
  const res = await fetch(`${BASE_URL}/admin${path}`, {
    headers: { 'x-admin-key': key ?? '' },
    cache: 'no-store',
  });
  if (!res.ok) {
    let message = res.statusText;
    try {
      const body = (await res.json()) as { message?: string };
      if (body.message) message = body.message;
    } catch {
      // Non-JSON error body; keep the status text.
    }
    throw new ApiError(message, res.status);
  }
  return res.json() as Promise<T>;
}

/** Fetch on mount and whenever `path` changes; optional polling. */
export function useAdmin<T>(path: string, pollMs?: number) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    adminFetch<T>(path)
      .then((d) => {
        if (cancelled) return;
        setData(d);
        setError(null);
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        const err =
          e instanceof ApiError ? e : new ApiError('Network error', 0);
        if (err.status === 401) {
          adminKey.clear();
          window.dispatchEvent(new Event('admin-key-changed'));
        }
        setError(err);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [path, tick]);

  useEffect(() => {
    if (!pollMs) return;
    const id = setInterval(refresh, pollMs);
    return () => clearInterval(id);
  }, [pollMs, refresh]);

  return { data, error, loading, refresh };
}

export interface AdminUser {
  userId: number;
  name: string;
  email: string;
  avatarId: number;
  image: string | null;
  country: string | null;
  countryCode: string | null;
  rating: number;
  coins: number;
  matches: number;
  wins: number;
  isOnline: boolean;
  lastActive: string | null;
  isGoogle: boolean;
  isEmailVerified: boolean;
  createdAt: string;
}

export interface LeaderboardEntry extends AdminUser {
  value: number;
}

export interface DayCount {
  day: string;
  count: number;
}

export interface Overview {
  users: {
    total: number;
    online: number;
    newToday: number;
    newWeek: number;
    newPrevWeek: number;
    active24h: number;
    played: number;
  };
  games: { finished: number; live: number; finished24h: number };
  signups: DayCount[];
  gamesDaily: DayCount[];
  countries: { country: string; countryCode: string | null; users: number }[];
}

export interface UserPage {
  data: AdminUser[];
  page: number;
  take: number;
  total: number;
}
