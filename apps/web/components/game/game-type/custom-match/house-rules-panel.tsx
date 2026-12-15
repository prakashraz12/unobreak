'use client';

import { AnimatePresence, motion } from 'framer-motion';
import {
  GAME_TIME_OPTIONS,
  TURN_TIME_OPTIONS,
  type HouseRuleKey,
  type HouseRules,
} from '@repo/game-engine';
import {
  ROW_LABEL,
  ROW_SURFACE,
  Segmented,
  STROKE_TEXT,
  Tag,
  ToggleRow,
} from '../../../ui/game-kit';

export const RULE_INFO: { key: HouseRuleKey; label: string; hint: string }[] = [
  {
    key: 'unoCatch',
    label: 'Catch UNO',
    hint: 'Forget to call UNO and others can catch you for +2.',
  },
  {
    key: 'allowStacking',
    label: 'Stacking',
    hint: 'Answer a +2 with a +2 (or +4 with +4) to pass it on.',
  },
  {
    key: 'allowJumpIn',
    label: 'Jump-in',
    hint: 'Play an exact copy of the top card out of turn.',
  },
  {
    key: 'sevenZero',
    label: '7-0',
    hint: '7 swaps hands with a player, 0 passes every hand on.',
  },
  {
    key: 'allowDrawUntilPlayable',
    label: 'Draw till play',
    hint: 'Keep drawing until you get a card you can play.',
  },
  {
    key: 'drawAfterPlayableCard',
    label: 'Free draw',
    hint: 'You may draw even when you could play — bluff!',
  },
  {
    key: 'specialCards',
    label: 'Special cards',
    hint: 'Adds Skip-All and Shuffle-Hands cards to the deck.',
  },
];

/** What the lobby shows when no house rules were picked yet. */
export const DEFAULT_HOUSE_RULES: HouseRules = {
  toggles: { unoCatch: true },
  totalGameTime: 300,
  turnTimeLimit: 15,
};

const minutes = (s: number) => `${s / 60} min`;

/** Read-only summary for everyone in the lobby. */
export const HouseRuleTags = ({ rules }: { rules: HouseRules }) => {
  const on = RULE_INFO.filter((r) => rules.toggles?.[r.key]);
  return (
    <div className="flex max-w-xl flex-wrap justify-center gap-1.5">
      {on.length === 0 ? (
        <Tag className="text-[10px]">Classic rules</Tag>
      ) : (
        on.map((r) => (
          <Tag key={r.key} className="text-[10px]">
            {r.label}
          </Tag>
        ))
      )}
      <Tag className="text-[10px]">
        {minutes(rules.totalGameTime ?? 300)} · {rules.turnTimeLimit ?? 15}s
        turns
      </Tag>
    </div>
  );
};

/** Host-only slide-in panel; every change is saved right away. */
const HouseRulesPanel = ({
  open,
  rules,
  onChange,
  onClose,
}: {
  open: boolean;
  rules: HouseRules;
  onChange: (next: HouseRules) => void;
  onClose: () => void;
}) => (
  <AnimatePresence>
    {open && (
      <motion.div
        className="fixed inset-0 z-50 bg-black/60"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
      >
        <motion.div
          className="absolute inset-y-0 right-0 flex w-96 max-w-[90vw] flex-col overflow-hidden border-l-[3px] border-[#6b2f00] bg-linear-to-b from-[#f0a000] to-[#c46a00] shadow-[-8px_0_24px_rgba(0,0,0,0.5)]"
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={{ type: 'spring', stiffness: 340, damping: 32 }}
          onClick={(e) => e.stopPropagation()}
          role="dialog"
          aria-label="House rules"
        >
          <div className="flex items-center justify-between bg-[radial-gradient(80%_80%_at_50%_30%,#fff48a_0%,#ffd61f_45%,#f5a300_100%)] px-4 py-3">
            <span
              className={`text-sm [-webkit-text-stroke:3px_#6b2f00] ${STROKE_TEXT}`}
            >
              House rules
            </span>
            <button
              type="button"
              aria-label="Close"
              onClick={onClose}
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
            <div className={`flex flex-col gap-2 px-4 py-3 ${ROW_SURFACE}`}>
              <span className={ROW_LABEL}>Game length</span>
              <Segmented
                options={GAME_TIME_OPTIONS.map((v) => ({
                  label: minutes(v),
                  value: v,
                }))}
                value={rules.totalGameTime ?? 300}
                onChange={(totalGameTime) =>
                  onChange({ ...rules, totalGameTime })
                }
              />
            </div>
            <div className={`flex flex-col gap-2 px-4 py-3 ${ROW_SURFACE}`}>
              <span className={ROW_LABEL}>Turn time</span>
              <Segmented
                options={TURN_TIME_OPTIONS.map((v) => ({
                  label: `${v}s`,
                  value: v,
                }))}
                value={rules.turnTimeLimit ?? 15}
                onChange={(turnTimeLimit) =>
                  onChange({ ...rules, turnTimeLimit })
                }
              />
            </div>
            {RULE_INFO.map((r) => (
              <ToggleRow
                key={r.key}
                label={r.label}
                hint={r.hint}
                value={rules.toggles?.[r.key] === true}
                onChange={(on) =>
                  onChange({
                    ...rules,
                    toggles: { ...rules.toggles, [r.key]: on },
                  })
                }
              />
            ))}
          </div>
        </motion.div>
      </motion.div>
    )}
  </AnimatePresence>
);

export default HouseRulesPanel;
