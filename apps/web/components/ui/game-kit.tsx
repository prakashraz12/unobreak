'use client';

import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '../../lib/utils';

/**
 * Shared building blocks for the game's chunky, outlined look. New screens
 * use these instead of re-typing the class strings, so buttons, panels and
 * labels stay identical everywhere.
 */

/** Outlined italic display text (titles, labels on coloured surfaces). */
export const STROKE_TEXT =
  'font-display font-black uppercase italic tracking-wide text-white [paint-order:stroke_fill]';

export const ROW_LABEL =
  'font-display text-sm font-black uppercase italic tracking-wide text-white [text-shadow:0_2px_0_rgba(0,0,0,0.4)]';

/** Dark inset row used inside sheets (settings, rules, stats). */
export const ROW_SURFACE =
  'rounded-xl border-2 border-[#6b2f00] bg-black/25 shadow-[inset_0_2px_0_rgba(255,255,255,0.08)]';

/** Golden card surface (friend rows, mission rows, leaderboard rows). */
export const GOLD_SURFACE =
  'rounded-lg border-2 border-[#6b2f00] bg-[radial-gradient(80%_80%_at_50%_30%,#fff48a_0%,#ffd61f_45%,#f5a300_100%)]';

const VARIANTS = {
  green:
    'border-[#14540f] bg-linear-to-b from-[#7be05a] to-[#2fa52a] shadow-[0_3px_0_#14540f] [-webkit-text-stroke:2px_#14540f]',
  red: 'border-[#7a1a08] bg-linear-to-b from-[#ff9b8a] to-[#e8590c] shadow-[0_3px_0_#7a1a08] [-webkit-text-stroke:2px_#7a1a08]',
  blue: 'border-[#0e4a9e] bg-linear-to-b from-[#4fb0ff] to-[#1769d6] shadow-[0_3px_0_#0e4a9e] [-webkit-text-stroke:2px_#0e4a9e]',
  gold: 'border-[#6b2f00] bg-linear-to-b from-[#ffd61f] to-[#f5a300] shadow-[0_3px_0_#6b2f00] [-webkit-text-stroke:2px_#6b2f00]',
  ghost: 'border-[#6b2f00] bg-black/30 shadow-[0_3px_0_#6b2f00]',
} as const;

const SIZES = {
  xs: 'rounded-lg px-3 py-1.5 text-[10px]',
  sm: 'rounded-xl px-5 py-1.5 text-sm',
  md: 'rounded-xl px-8 py-2.5 text-lg',
} as const;

export interface KitButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
}

/** The lobby-style pill button (Start, Invite, mode tabs, Catch!…). */
export const KitButton = ({
  variant = 'green',
  size = 'sm',
  className,
  type = 'button',
  ...props
}: KitButtonProps) => (
  <button
    type={type}
    className={cn(
      'cursor-pointer border-2 font-black uppercase italic tracking-wide text-white transition-transform [paint-order:stroke_fill] hover:scale-105 active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50 disabled:grayscale disabled:hover:scale-100',
      VARIANTS[variant],
      SIZES[size],
      className,
    )}
    {...props}
  />
);

/** Small gold tag ("Team A", "House rules"…). */
export const Tag = ({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) => (
  <span
    className={cn(
      'rounded-lg border-2 border-[#6b2f00] bg-linear-to-b from-[#ffd61f] to-[#f5a300] px-3 py-1 text-xs shadow-[0_2px_0_#6b2f00] [-webkit-text-stroke:2px_#6b2f00]',
      STROKE_TEXT,
      className,
    )}
  >
    {children}
  </span>
);

/** Chunky on/off switch inside a labelled row (settings, house rules). */
export const ToggleRow = ({
  label,
  hint,
  value,
  onChange,
  disabled = false,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onChange?: (next: boolean) => void;
  disabled?: boolean;
}) => (
  <div
    className={cn(
      'flex items-center justify-between gap-3 px-4 py-3',
      ROW_SURFACE,
    )}
  >
    <span className="flex min-w-0 flex-col">
      <span className={ROW_LABEL}>{label}</span>
      {hint && (
        <span className="mt-0.5 text-[11px] font-bold leading-tight text-white/70">
          {hint}
        </span>
      )}
    </span>
    <button
      type="button"
      role="switch"
      aria-checked={value}
      aria-label={label}
      disabled={disabled || !onChange}
      onClick={() => onChange?.(!value)}
      className="group relative h-9 w-20 shrink-0 cursor-pointer rounded-xl outline-none transition-transform duration-150 hover:scale-105 focus-visible:ring-4 focus-visible:ring-white/70 active:translate-y-0.5 disabled:cursor-default disabled:hover:scale-100"
    >
      <span className="absolute inset-0 rounded-xl border-[3px] border-[#6b2f00] bg-linear-to-b from-[#f0a000] to-[#c46a00] p-0.75 shadow-[0_3px_0_#6b2f00]">
        <span
          className={cn(
            'relative block size-full overflow-hidden rounded-[7px] transition-all duration-200',
            value
              ? 'bg-[radial-gradient(80%_80%_at_50%_30%,#a5f27a_0%,#59c93e_55%,#2fa52a_100%)]'
              : 'bg-[radial-gradient(80%_80%_at_50%_30%,#cfcfcf_0%,#9a9a9a_55%,#6e6e6e_100%)]',
          )}
        >
          <span
            className="pointer-events-none absolute inset-x-1 top-0 h-1/3 rounded-t-md bg-linear-to-b from-white/70 to-transparent"
            aria-hidden="true"
          />
        </span>
      </span>
      <span
        className={cn(
          'absolute top-1/2 h-11 w-9 -translate-y-1/2 rounded-lg border-[3px] border-[#6b2f00] bg-[radial-gradient(65%_65%_at_50%_35%,#fff48a_0%,#ffd61f_45%,#f5a300_100%)] shadow-[0_3px_0_#6b2f00,0_4px_6px_rgba(0,0,0,0.4)] transition-all duration-200',
          value ? 'left-[calc(100%-2rem)]' : '-left-1',
        )}
      >
        <span
          className="pointer-events-none absolute inset-x-1.5 top-1 h-1/3 rounded-t-md bg-linear-to-b from-white/85 to-transparent"
          aria-hidden="true"
        />
      </span>
    </button>
  </div>
);

/** Segmented choice (game length, turn time, leaderboard scope…). */
export const Segmented = <T extends string | number>({
  options,
  value,
  onChange,
  disabled = false,
}: {
  options: readonly { label: string; value: T }[];
  value: T;
  onChange?: (v: T) => void;
  disabled?: boolean;
}) => (
  <div className="flex gap-2">
    {options.map((o) => (
      <KitButton
        key={String(o.value)}
        size="xs"
        variant={o.value === value ? 'green' : 'ghost'}
        disabled={disabled && o.value !== value}
        onClick={() => onChange?.(o.value)}
        className={!onChange ? 'pointer-events-none' : undefined}
      >
        {o.label}
      </KitButton>
    ))}
  </div>
);

/** Thick progress bar (missions). */
export const ProgressBar = ({ value, max }: { value: number; max: number }) => (
  <div className="h-3 w-full overflow-hidden rounded-full border-2 border-[#6b2f00] bg-black/30">
    <div
      className="h-full rounded-full bg-linear-to-b from-[#7be05a] to-[#2fa52a] transition-[width] duration-300"
      style={{ width: `${Math.min(100, (value / Math.max(1, max)) * 100)}%` }}
    />
  </div>
);

/** Coin glyph used for mission rewards and the coin balance. */
export const Coin = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={cn('size-4', className)} aria-hidden>
    <circle
      cx={12}
      cy={12}
      r={10}
      fill="#ffd61f"
      stroke="#6b2f00"
      strokeWidth={2.5}
    />
    <circle
      cx={12}
      cy={12}
      r={5.5}
      fill="none"
      stroke="#c46a00"
      strokeWidth={2}
    />
  </svg>
);
