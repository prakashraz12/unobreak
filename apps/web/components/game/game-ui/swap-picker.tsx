'use client';

import UserAvatar from '../../avatars/user-avatar';
import { STROKE_TEXT } from '../../ui/game-kit';

export interface SwapTarget {
  id: string;
  name: string;
  avatarId: number;
  image?: string | null;
  cardCount: number;
}

/**
 * 7-0 rule: pick whose hand to swap with after playing a 7. Same overlay
 * and layout language as the colour picker.
 */
const SwapPicker = ({
  targets,
  onPick,
  onCancel,
}: {
  targets: SwapTarget[];
  onPick: (playerId: string) => void;
  onCancel: () => void;
}) => (
  <div
    className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    onClick={onCancel}
    role="presentation"
  >
    <div
      className="flex flex-col items-center gap-8"
      onClick={(e) => e.stopPropagation()}
      role="dialog"
      aria-label="Swap hands with"
    >
      <p className="font-display text-xl font-black uppercase text-white drop-shadow-[0_2px_0_rgba(0,0,0,0.5)]">
        Swap hands with
      </p>
      <div className="flex flex-wrap justify-center gap-6">
        {targets.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onPick(t.id)}
            aria-label={`Swap with ${t.name}, ${t.cardCount} cards`}
            className="group flex cursor-pointer flex-col items-center gap-2 outline-none transition-transform duration-150 hover:-translate-y-2 focus-visible:-translate-y-2 active:translate-y-0.5"
          >
            <UserAvatar
              avatarId={t.avatarId}
              image={t.image ?? null}
              className="size-20 transition-shadow group-hover:shadow-[0_0_24px_rgba(255,255,255,0.6)]"
            />
            <span
              className={`max-w-28 truncate text-sm [-webkit-text-stroke:3px_#6b2f00] ${STROKE_TEXT}`}
            >
              {t.name}
            </span>
            <span className="rounded-full border-2 border-[#6b2f00] bg-linear-to-b from-[#ffd61f] to-[#f5a300] px-2.5 py-0.5 text-xs font-black text-[#6b2f00]">
              {t.cardCount} cards
            </span>
          </button>
        ))}
      </div>
    </div>
  </div>
);

export default SwapPicker;
