'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { useFriendRequests } from '../../../providers/friend-request-provider';
import UserAvatar from '../../avatars/user-avatar';

/**
 * Slide-in "Invite a friend" drawer shared by the custom lobby and the
 * tournament lobby. Friends must be online; the caller decides who has
 * already joined and whether the lobby is full.
 */
const FriendPickerDrawer = ({
  open,
  onClose,
  onInvite,
  isJoined,
  full,
  invitedIds,
  secondsLeft,
}: {
  open: boolean;
  onClose: () => void;
  onInvite: (userId: number) => void;
  isJoined: (userId: number) => boolean;
  full: boolean;
  invitedIds: ReadonlySet<number>;
  secondsLeft: (userId: number) => number;
}) => {
  const { friends } = useFriendRequests();
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 bg-black/60"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => onClose()}
        >
          <motion.div
            className="absolute inset-y-0 right-0 flex w-80 max-w-[85vw] flex-col overflow-hidden border-l-[3px] border-[#6b2f00] bg-linear-to-b from-[#f0a000] to-[#c46a00] shadow-[-8px_0_24px_rgba(0,0,0,0.5)]"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 340, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between bg-[radial-gradient(80%_80%_at_50%_30%,#fff48a_0%,#ffd61f_45%,#f5a300_100%)] px-4 py-3">
              <span className="font-display text-sm font-black uppercase italic tracking-wide text-white [-webkit-text-stroke:3px_#6b2f00] [paint-order:stroke_fill]">
                Invite a friend
              </span>
              <button
                type="button"
                aria-label="Close"
                onClick={() => onClose()}
                className="cursor-pointer rounded-lg border-2 border-[#6b2f00] bg-black/25 p-1 text-white transition-transform hover:scale-110 active:scale-95"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="size-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={3.5}
                  strokeLinecap="round"
                >
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>

            <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3">
              {friends.length === 0 ? (
                <p className="py-6 text-center text-sm font-bold uppercase tracking-wide text-white/70">
                  No friends yet — add some first!
                </p>
              ) : (
                friends.map((f) => {
                  const invited = invitedIds.has(f.user.userId);
                  const cooling = secondsLeft(f.user.userId);
                  const joined = isJoined(f.user.userId);
                  const online = f.user.activity?.isOnline ?? false;
                  return (
                    <div
                      key={f.friendshipId}
                      className="flex items-center gap-3 rounded-lg border-2 border-[#6b2f00] bg-[radial-gradient(80%_80%_at_50%_30%,#fff48a_0%,#ffd61f_45%,#f5a300_100%)] px-3 py-2"
                    >
                      <UserAvatar
                        avatarId={f.user.avatarId}
                        image={f.user.customProfileImage}
                        className="size-10 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-black uppercase italic text-white [-webkit-text-stroke:2px_#6b2f00] [paint-order:stroke_fill]">
                          {f.user.name}
                        </p>
                        <span className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wide text-[#6b2f00]/80">
                          <span
                            className={`size-2 rounded-full ${
                              online ? 'bg-[#2fa52a]' : 'bg-[#8a8a8a]'
                            }`}
                          />
                          {online ? 'Online' : 'Offline'}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={cooling > 0 || joined || !online || full}
                        onClick={() => onInvite(f.user.userId)}
                        className="shrink-0 cursor-pointer rounded-lg border-2 border-[#14540f] bg-linear-to-b from-[#7be05a] to-[#2fa52a] px-3 py-1.5 text-[10px] font-black uppercase italic tracking-wide text-white shadow-[0_2px_0_#14540f] [-webkit-text-stroke:2px_#14540f] [paint-order:stroke_fill] transition-transform hover:scale-[1.04] active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50 disabled:grayscale"
                      >
                        {joined
                          ? 'Joined'
                          : cooling > 0
                            ? `Invited ${cooling}s`
                            : invited
                              ? 'Invite again'
                              : 'Invite'}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default FriendPickerDrawer;
