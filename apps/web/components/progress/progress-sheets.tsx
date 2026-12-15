'use client';

import { useState } from 'react';
import {
  SheetBody,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@repo/ui/sheet';
import UserAvatar from '../avatars/user-avatar';
import { useLoggedInUser } from '../../providers/loggedin-user';
import { usePopUpToaster } from '../pop-up-toaster';
import {
  Coin,
  GOLD_SURFACE,
  KitButton,
  ProgressBar,
  ROW_LABEL,
  ROW_SURFACE,
  Segmented,
  STROKE_TEXT,
} from '../ui/game-kit';
import {
  useClaimMission,
  useLeaderboard,
  useMissions,
  useMyStats,
  type BoardScope,
} from './api';

const Loading = () => (
  <p className="py-6 text-center text-sm font-bold uppercase tracking-wide text-white/70">
    Loading…
  </p>
);

const Failed = ({ retry }: { retry: () => void }) => (
  <div className="flex flex-col items-center gap-2 py-6">
    <p className="text-sm font-bold uppercase tracking-wide text-white/70">
      Couldn&apos;t load this right now.
    </p>
    <KitButton variant="gold" size="xs" onClick={retry}>
      Try again
    </KitButton>
  </div>
);

const StatTile = ({ label, value }: { label: string; value: string }) => (
  <div className={`flex flex-col items-center px-2 py-2 ${ROW_SURFACE}`}>
    <span
      className={`text-xl [-webkit-text-stroke:3px_#6b2f00] ${STROKE_TEXT}`}
    >
      {value}
    </span>
    <span className="text-[10px] font-black uppercase tracking-wide text-white/75">
      {label}
    </span>
  </div>
);

/** Your stats card — top of the leaderboard sheet. */
const MyStats = () => {
  const stats = useMyStats();
  if (stats.isPending) return <Loading />;
  if (stats.isError) return <Failed retry={() => void stats.refetch()} />;
  const s = stats.data;
  return (
    <div className="grid grid-cols-3 gap-2">
      <StatTile label="Rating" value={String(s.rating)} />
      <StatTile label="Rank" value={s.rank ? `#${s.rank}` : '—'} />
      <StatTile label="Win rate" value={`${s.winRate}%`} />
      <StatTile label="Games" value={String(s.gamesPlayed)} />
      <StatTile label="Streak" value={String(s.currentStreak)} />
      <StatTile label="Best streak" value={String(s.bestStreak)} />
    </div>
  );
};

const SCOPES = [
  { label: 'Rating', value: 'rating' },
  { label: 'This week', value: 'weekly' },
] as const;

export const LeaderboardSheet = () => {
  const { user } = useLoggedInUser();
  const [scope, setScope] = useState<BoardScope>('rating');
  const board = useLeaderboard(scope);

  return (
    <>
      <SheetHeader>
        <SheetTitle>Leaderboard</SheetTitle>
        <SheetDescription>
          Ranked = public Solo games against other players.
        </SheetDescription>
      </SheetHeader>
      <SheetBody className="flex flex-col gap-4">
        <MyStats />
        <Segmented options={SCOPES} value={scope} onChange={setScope} />
        {board.isPending ? (
          <Loading />
        ) : board.isError ? (
          <Failed retry={() => void board.refetch()} />
        ) : board.data.length === 0 ? (
          <p className="py-6 text-center text-sm font-bold uppercase tracking-wide text-white/70">
            No games yet — be the first!
          </p>
        ) : (
          <ol className="flex flex-col gap-2">
            {board.data.map((row, i) => {
              const me = row.userId === user.userId;
              return (
                <li
                  key={row.userId}
                  className={`flex items-center gap-3 px-3 py-2 ${GOLD_SURFACE} ${
                    me ? 'ring-4 ring-white/70' : ''
                  }`}
                >
                  <span
                    className={`w-8 text-center text-lg [-webkit-text-stroke:3px_#6b2f00] ${STROKE_TEXT}`}
                  >
                    {i + 1}
                  </span>
                  <UserAvatar
                    avatarId={row.avatarId}
                    image={row.image}
                    className="size-10 shrink-0"
                  />
                  <span
                    className={`min-w-0 flex-1 truncate text-sm [-webkit-text-stroke:2px_#6b2f00] ${STROKE_TEXT}`}
                  >
                    {me ? 'You' : row.name}
                  </span>
                  <span className="text-sm font-black text-[#6b2f00]">
                    {scope === 'rating' ? row.value : `${row.value} wins`}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </SheetBody>
    </>
  );
};

const untilReset = (iso: string) => {
  const ms = Date.parse(iso) - Date.now();
  const h = Math.max(0, Math.floor(ms / 3_600_000));
  const m = Math.max(0, Math.floor((ms % 3_600_000) / 60_000));
  return `${h}h ${m}m`;
};

export const MissionsSheet = () => {
  const missions = useMissions();
  const stats = useMyStats();
  const claim = useClaimMission();
  const { triggerToast } = usePopUpToaster();

  return (
    <>
      <SheetHeader>
        <SheetTitle>Daily missions</SheetTitle>
        <SheetDescription>
          {missions.data
            ? `New missions in ${untilReset(missions.data.resetsAt)}`
            : 'Finish missions to earn coins.'}
        </SheetDescription>
      </SheetHeader>
      <SheetBody className="flex flex-col gap-3">
        <div
          className={`flex items-center justify-between px-4 py-3 ${ROW_SURFACE}`}
        >
          <span className={ROW_LABEL}>Your coins</span>
          <span className="flex items-center gap-1.5">
            <Coin className="size-5" />
            <span
              className={`text-lg [-webkit-text-stroke:3px_#6b2f00] ${STROKE_TEXT}`}
            >
              {stats.data?.coins ?? '—'}
            </span>
          </span>
        </div>
        {missions.isPending ? (
          <Loading />
        ) : missions.isError ? (
          <Failed retry={() => void missions.refetch()} />
        ) : (
          missions.data.missions.map((m) => {
            const done = m.progress >= m.goal;
            return (
              <div
                key={m.id}
                className={`flex flex-col gap-2 px-3 py-2.5 ${GOLD_SURFACE}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`min-w-0 flex-1 text-sm [-webkit-text-stroke:2px_#6b2f00] ${STROKE_TEXT}`}
                  >
                    {m.title}
                  </span>
                  <span className="flex shrink-0 items-center gap-1 text-sm font-black text-[#6b2f00]">
                    <Coin />
                    {m.reward}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <ProgressBar value={m.progress} max={m.goal} />
                  <span className="w-10 shrink-0 text-right text-xs font-black text-[#6b2f00]">
                    {m.progress}/{m.goal}
                  </span>
                  <KitButton
                    size="xs"
                    variant={m.claimed ? 'ghost' : 'green'}
                    disabled={!done || m.claimed || claim.isPending}
                    onClick={() =>
                      claim.mutate(m.id, {
                        onSuccess: () =>
                          triggerToast(`+${m.reward} coins!`, {
                            type: 'success',
                          }),
                        onError: () =>
                          triggerToast('Could not claim that reward', {
                            type: 'error',
                          }),
                      })
                    }
                    className="shrink-0"
                  >
                    {m.claimed ? 'Claimed' : 'Claim'}
                  </KitButton>
                </div>
              </div>
            );
          })
        )}
      </SheetBody>
    </>
  );
};
