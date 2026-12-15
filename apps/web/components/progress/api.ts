'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queriesFetch } from '../../services/queries-fetcher';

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

export interface Mission {
  id: string;
  title: string;
  goal: number;
  progress: number;
  reward: number;
  claimed: boolean;
}

export type BoardScope = 'rating' | 'weekly';

const get = <T>(url: string, queryParams: Record<string, string> = {}) =>
  queriesFetch<T, unknown, undefined, {}, Record<string, string>, {}>({
    url,
    method: 'get',
    queryParams,
  });

export const useMyStats = () =>
  useQuery({
    queryKey: ['progress', 'me'],
    queryFn: () => get<PlayerStats>('/progress/me/stats'),
  });

export const useLeaderboard = (scope: BoardScope) =>
  useQuery({
    queryKey: ['progress', 'leaderboard', scope],
    queryFn: () => get<LeaderboardRow[]>('/progress/leaderboard', { scope }),
  });

export const useMissions = () =>
  useQuery({
    queryKey: ['progress', 'missions'],
    queryFn: () =>
      get<{ day: string; resetsAt: string; missions: Mission[] }>(
        '/progress/missions',
      ),
  });

export const useClaimMission = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      queriesFetch<{ coins: number }, unknown, undefined, {}, {}, {}>({
        url: `/progress/missions/${encodeURIComponent(id)}/claim`,
        method: 'post',
      }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['progress'] });
    },
  });
};
