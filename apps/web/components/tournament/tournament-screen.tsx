'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import type { HouseRules } from '@repo/game-engine';
import BackButton from '@repo/ui/back-button';
import { useLoggedInUser } from '../../providers/loggedin-user';
import WinterWorld from '../floors/winter-world';
import UserAvatar from '../avatars/user-avatar';
import Avatar from '../avatars/avatar';
import AvatarFrame from '../avatars/avatar-frame';
import { AVATARS } from '../avatars/presets';
import { NamePill } from '../game/game-ui/matchmaking-screen';
import FriendPickerDrawer from '../game/game-ui/friend-picker-drawer';
import HouseRulesPanel, {
  DEFAULT_HOUSE_RULES,
  HouseRuleTags,
} from '../game/game-type/custom-match/house-rules-panel';
import LandscapeGuard from '../game/landscape-guard';
import FullScreenLoader from '../full-screen-loader';
import useInviteCooldown from '../../hooks/use-invite-cooldown';
import { GOLD_SURFACE, KitButton, STROKE_TEXT, Tag } from '../ui/game-kit';
import useTournament, {
  type TableSeat,
  type Tournament,
  type TournamentTable,
} from './use-tournament';

const TITLE = `${STROKE_TEXT} text-3xl [-webkit-text-stroke:5px_#6b2f00] drop-shadow-[0_4px_0_rgba(107,47,0,0.9)]`;
const HINT =
  'text-sm font-bold text-white drop-shadow-[0_2px_0_rgba(0,0,0,0.4)]';

const BotFace = ({ className }: { className: string }) => (
  <AvatarFrame className={className} windowClassName="bg-[#2b3a5e]">
    <Avatar
      avatar={AVATARS[1]!}
      className="size-full translate-y-[8%] scale-[1.55] opacity-60"
    />
  </AvatarFrame>
);

const STATUS_LABEL: Record<Tournament['status'], string> = {
  lobby: 'Lobby',
  semis: 'Semi-finals',
  final: 'Final',
  finished: 'Finished',
  cancelled: 'Cancelled',
};

const TournamentScreen = ({ id }: { id: string }) => {
  const router = useRouter();
  const { user } = useLoggedInUser();
  const { tournament, missing, starting, invite, setRules, start, leave } =
    useTournament(id);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [draftRules, setDraftRules] = useState<HouseRules | null>(null);
  const [invitedIds, setInvitedIds] = useState<ReadonlySet<number>>(new Set());
  const { secondsLeft, startCooldown } = useInviteCooldown();

  if (missing) {
    return (
      <Shell onBack={() => router.push('/menu')}>
        <h1 className={TITLE}>Tournament</h1>
        <p className={HINT}>This tournament is over or no longer open.</p>
        <KitButton size="md" onClick={() => router.push('/menu')}>
          Menu
        </KitButton>
      </Shell>
    );
  }
  if (!tournament) return <FullScreenLoader />;

  const isHost = tournament.hostId === user.id;
  const houseRules = draftRules ?? tournament.houseRules ?? DEFAULT_HOUSE_RULES;
  const full = tournament.entrants.length >= tournament.size;

  const saveRules = (next: HouseRules) => {
    setDraftRules(next);
    void setRules(next)?.then(() => setDraftRules(null));
  };

  const sendInvite = async (userId: number) => {
    const ok = await invite(userId);
    if (ok !== undefined) {
      setInvitedIds((prev) => new Set(prev).add(userId));
      startCooldown(userId);
    }
  };

  const onBack = () => {
    if (tournament.status === 'lobby') leave();
    router.push('/menu');
  };

  return (
    <Shell onBack={onBack}>
      <div className="flex flex-col items-center gap-2">
        <h1 className={TITLE}>Tournament</h1>
        <Tag>{STATUS_LABEL[tournament.status]}</Tag>
      </div>

      {tournament.status === 'lobby' ? (
        <>
          <LobbyGrid
            tournament={tournament}
            meId={user.id}
            onInvite={isHost && !full ? () => setPickerOpen(true) : undefined}
          />
          <div className="flex flex-col items-center gap-3">
            <HouseRuleTags rules={houseRules} />
            {isHost ? (
              <>
                <KitButton
                  variant="gold"
                  size="xs"
                  onClick={() => setRulesOpen(true)}
                >
                  House rules
                </KitButton>
                <KitButton
                  size="md"
                  onClick={() => void start()}
                  disabled={tournament.entrants.length < 2}
                >
                  Start
                </KitButton>
                <p className={HINT}>
                  {tournament.entrants.length < 2
                    ? 'Invite at least one friend to start.'
                    : 'Two tables of 4 — empty seats become bots. Table winners meet in a 1v1 final.'}
                </p>
              </>
            ) : (
              <p className={HINT}>Waiting for the host to start…</p>
            )}
          </div>
        </>
      ) : (
        <Bracket tournament={tournament} meId={user.id} />
      )}

      <HouseRulesPanel
        open={rulesOpen && isHost && tournament.status === 'lobby'}
        rules={houseRules}
        onChange={saveRules}
        onClose={() => setRulesOpen(false)}
      />

      <FriendPickerDrawer
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onInvite={(userId) => void sendInvite(userId)}
        isJoined={(userId) =>
          tournament.entrants.some((e) => e.userId === userId)
        }
        full={full}
        invitedIds={invitedIds}
        secondsLeft={secondsLeft}
      />

      <AnimatePresence>
        {starting !== null && (
          <motion.div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
          >
            <motion.span
              className="font-display text-4xl font-black italic text-white [-webkit-text-stroke:2px_#6b2f00]"
              initial={{ scale: 0.7, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 260, damping: 20 }}
            >
              {tournament.status === 'final' ? 'FINAL!' : 'GO!'}
            </motion.span>
          </motion.div>
        )}
      </AnimatePresence>
    </Shell>
  );
};

const Shell = ({
  children,
  onBack,
}: {
  children: React.ReactNode;
  onBack: () => void;
}) => (
  <LandscapeGuard>
    <div className="relative h-dvh w-full overflow-hidden">
      <WinterWorld />
      <div className="relative z-10 flex h-full flex-col items-center justify-center gap-6 overflow-y-auto px-4 py-6">
        {children}
        <BackButton onClick={onBack} className="absolute left-[3%] top-[3%]" />
      </div>
    </div>
  </LandscapeGuard>
);

/** 8 slots in two rows: joined entrants, then invite / bot seats. */
const LobbyGrid = ({
  tournament,
  meId,
  onInvite,
}: {
  tournament: Tournament;
  meId: number;
  onInvite?: () => void;
}) => (
  <div className="grid grid-cols-4 gap-x-10 gap-y-2">
    {Array.from({ length: tournament.size }, (_, i) => {
      const e = tournament.entrants[i];
      if (e) {
        return (
          <span key={e.id} className="flex flex-col items-center">
            <UserAvatar
              avatarId={e.avatarId}
              image={e.image}
              className="size-14 sm:size-16"
            />
            <NamePill
              name={e.id === tournament.hostId ? `${e.name} ★` : e.name}
              tone={e.id === meId ? 'you' : 'bot'}
            />
          </span>
        );
      }
      return onInvite ? (
        <button
          key={`e${i}`}
          type="button"
          onClick={onInvite}
          className="mx-auto mb-9 flex size-14 cursor-pointer items-center justify-center rounded-xl border-[3px] border-white bg-[#2b3a5e] text-3xl font-black text-white/70 shadow-[0_4px_10px_rgba(0,0,0,0.35)] transition-transform hover:scale-105 sm:size-16"
          aria-label="Invite a friend"
        >
          +
        </button>
      ) : (
        <span key={`e${i}`} className="flex flex-col items-center">
          <BotFace className="size-14 sm:size-16" />
          <NamePill name="Bot" tone="ghost" />
        </span>
      );
    })}
  </div>
);

/** Two semi-final tables feeding the final, plus the champion. */
const Bracket = ({
  tournament,
  meId,
}: {
  tournament: Tournament;
  meId: number;
}) => {
  const router = useRouter();
  const [a, b] = tournament.semis;
  const tables = [a, b, tournament.final].filter(
    (t): t is TournamentTable => !!t,
  );
  const mine = tables.find(
    (t) =>
      t.sessionId !== null &&
      t.winnerId === null &&
      t.seats.some((s) => s.entrant?.id === meId),
  );
  const champion = tournament.champion;

  return (
    <div className="flex flex-col items-center gap-5">
      <div className="flex items-center gap-4">
        {a && <TableCard table={a} meId={meId} />}
        <Connector />
        <FinalCard tournament={tournament} meId={meId} />
        <Connector flip />
        {b && <TableCard table={b} meId={meId} />}
      </div>

      {champion && (
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 260, damping: 18 }}
          className={`${GOLD_SURFACE} flex items-center gap-3 px-5 py-2`}
        >
          <span className="text-2xl" aria-hidden="true">
            🏆
          </span>
          <span
            className={`${STROKE_TEXT} text-lg [-webkit-text-stroke:3px_#6b2f00]`}
          >
            {champion.entrant?.id === meId
              ? 'You are the champion!'
              : `${champion.entrant?.name ?? 'A bot'} wins the tournament`}
          </span>
        </motion.div>
      )}

      {tournament.status === 'cancelled' && (
        <p className={HINT}>The tournament was cancelled.</p>
      )}

      <div className="flex gap-3">
        {mine ? (
          <KitButton
            size="md"
            onClick={() => router.push(`/play/${mine.sessionId}`)}
          >
            Go to my table
          </KitButton>
        ) : tournament.status === 'final' && !tournament.final?.sessionId ? (
          <p className={HINT}>Dealing the final…</p>
        ) : null}
        {(tournament.status === 'finished' ||
          tournament.status === 'cancelled') && (
          <KitButton
            variant="gold"
            size="md"
            onClick={() => router.push('/menu')}
          >
            Menu
          </KitButton>
        )}
      </div>
    </div>
  );
};

const Connector = ({ flip = false }: { flip?: boolean }) => (
  <svg
    viewBox="0 0 40 120"
    className={`h-28 w-8 shrink-0 ${flip ? '-scale-x-100' : ''}`}
    aria-hidden="true"
  >
    <path
      d="M0 20 H20 V100 H0 M20 60 H40"
      fill="none"
      stroke="#6b2f00"
      strokeWidth={5}
      strokeLinejoin="round"
    />
    <path
      d="M0 20 H20 V100 H0 M20 60 H40"
      fill="none"
      stroke="#ffd61f"
      strokeWidth={2.5}
      strokeLinejoin="round"
    />
  </svg>
);

const SeatRow = ({
  seat,
  meId,
  winner,
  out,
}: {
  seat: TableSeat;
  meId: number;
  winner: boolean;
  out: boolean;
}) => (
  <div
    className={`flex items-center gap-2 rounded-lg px-1.5 py-1 ${
      winner ? 'bg-[#2fa52a]/90 shadow-[0_2px_0_#14540f]' : ''
    } ${out ? 'opacity-55' : ''}`}
  >
    {seat.entrant ? (
      <UserAvatar
        avatarId={seat.entrant.avatarId}
        image={seat.entrant.image}
        className="size-8 shrink-0"
      />
    ) : (
      <BotFace className="size-8 shrink-0" />
    )}
    <span
      className={`${STROKE_TEXT} min-w-0 flex-1 truncate text-xs [-webkit-text-stroke:2px_#6b2f00]`}
    >
      {seat.entrant
        ? seat.entrant.id === meId
          ? 'You'
          : seat.entrant.name
        : 'Bot'}
    </span>
    {winner && (
      <span className="text-sm" aria-label="Winner">
        👑
      </span>
    )}
  </div>
);

const TableCard = ({
  table,
  meId,
}: {
  table: TournamentTable;
  meId: number;
}) => {
  const router = useRouter();
  const live = table.sessionId !== null && table.winnerId === null;
  const seated = table.seats.some((s) => s.entrant?.id === meId);
  return (
    <div className={`${GOLD_SURFACE} flex w-44 flex-col gap-1 p-2`}>
      <div className="flex items-center justify-between">
        <span
          className={`${STROKE_TEXT} text-sm [-webkit-text-stroke:3px_#6b2f00]`}
        >
          Table {table.key}
        </span>
        <span className="text-[10px] font-black uppercase tracking-wide text-[#6b2f00]/80">
          {live ? 'Playing' : table.winnerId ? 'Done' : 'Waiting'}
        </span>
      </div>
      {table.seats.map((s) => (
        <SeatRow
          key={s.playerId}
          seat={s}
          meId={meId}
          winner={table.winnerId === s.playerId}
          out={table.winnerId !== null && table.winnerId !== s.playerId}
        />
      ))}
      {live && !seated && (
        <KitButton
          variant="blue"
          size="xs"
          className="mt-1"
          onClick={() => router.push(`/watch/${table.sessionId}`)}
        >
          Watch
        </KitButton>
      )}
    </div>
  );
};

const FinalCard = ({
  tournament,
  meId,
}: {
  tournament: Tournament;
  meId: number;
}) => {
  const final = tournament.final;
  return (
    <div className="flex flex-col items-center gap-2">
      <Tag className="text-sm">Final</Tag>
      <div className={`${GOLD_SURFACE} flex w-44 flex-col gap-1 p-2`}>
        {final ? (
          final.seats.map((s, i) => (
            <div key={s.playerId} className="flex flex-col">
              {i > 0 && (
                <span
                  className={`${STROKE_TEXT} text-center text-xs [-webkit-text-stroke:2px_#6b2f00]`}
                >
                  VS
                </span>
              )}
              <SeatRow
                seat={s}
                meId={meId}
                winner={final.winnerId === s.playerId}
                out={final.winnerId !== null && final.winnerId !== s.playerId}
              />
            </div>
          ))
        ) : (
          <p className="py-5 text-center text-[11px] font-black uppercase tracking-wide text-[#6b2f00]/80">
            Table winners meet here
          </p>
        )}
      </div>
    </div>
  );
};

export default TournamentScreen;
