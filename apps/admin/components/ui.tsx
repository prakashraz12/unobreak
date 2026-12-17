'use client';

import type { ReactNode } from 'react';
import { cn } from '../lib/format';
import { Icon, type IconName } from './icons';

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-8 flex items-end justify-between gap-6">
      <div>
        <h1 className="text-[26px] font-semibold tracking-[-0.02em]">
          {title}
        </h1>
        {description && (
          <p className="mt-1 text-[14px] text-ink-3">{description}</p>
        )}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Card({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('rounded-2xl border border-line bg-canvas', className)}>
      {children}
    </div>
  );
}

export function CardHeader({
  title,
  hint,
  right,
}: {
  title: string;
  hint?: string;
  right?: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4 px-5 pt-5">
      <div>
        <div className="text-[14px] font-medium">{title}</div>
        {hint && <div className="mt-0.5 text-[12px] text-ink-3">{hint}</div>}
      </div>
      {right}
    </div>
  );
}

export function StatCard({
  label,
  value,
  icon,
  sub,
  loading,
}: {
  label: string;
  value: ReactNode;
  icon: IconName;
  sub?: ReactNode;
  loading?: boolean;
}) {
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between text-[13px] text-ink-2">
        {label}
        <span className="grid size-7 place-items-center rounded-lg bg-muted text-ink-2">
          <Icon name={icon} className="size-3.5" />
        </span>
      </div>
      {loading ? (
        <div className="skeleton mt-3 h-8 w-24" />
      ) : (
        <div className="mt-3 text-[30px] leading-none font-semibold tracking-[-0.03em] tabular-nums">
          {value}
        </div>
      )}
      <div className="mt-2.5 min-h-4.5 text-[12px] text-ink-3">{sub}</div>
    </Card>
  );
}

/** Week-over-week style change, with an arrow so it is not color alone. */
export function Delta({ now, before }: { now: number; before: number }) {
  if (before === 0 && now === 0) return <span>No change</span>;
  const pct = before === 0 ? 100 : Math.round(((now - before) / before) * 100);
  const up = pct >= 0;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-0.5 font-medium',
        up ? 'text-emerald-700' : 'text-red-700',
      )}
    >
      <Icon name={up ? 'arrowUp' : 'arrowDown'} className="size-3" />
      {Math.abs(pct)}%
    </span>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="inline-flex rounded-full bg-muted p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'h-8 rounded-full px-3.5 text-[13px] font-medium transition-all',
            o.value === value
              ? 'bg-canvas text-ink shadow-[0_1px_2px_rgba(0,0,0,0.08),0_0_0_1px_rgba(0,0,0,0.04)]'
              : 'text-ink-3 hover:text-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function GhostButton({
  children,
  onClick,
  disabled,
  title,
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  title?: string;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3.5 text-[13px] font-medium text-ink-2 transition-colors hover:bg-subtle hover:text-ink disabled:pointer-events-none disabled:opacity-40"
    >
      {children}
    </button>
  );
}

/** Soft gradient orb per player, seeded from their id. */
const ORBS = [
  ['#c7d2fe', '#f0abfc'],
  ['#a7f3d0', '#93c5fd'],
  ['#fde68a', '#fca5a5'],
  ['#bae6fd', '#c4b5fd'],
  ['#fbcfe8', '#fdba74'],
  ['#d9f99d', '#67e8f9'],
  ['#e9d5ff', '#fecaca'],
  ['#99f6e4', '#fef08a'],
];

export function Avatar({
  seed,
  name,
  image,
  size = 32,
  online,
}: {
  seed: number;
  name: string;
  image?: string | null;
  size?: number;
  online?: boolean;
}) {
  const [a, b] = ORBS[Math.abs(seed) % ORBS.length]!;
  return (
    <span
      className="relative inline-block shrink-0"
      style={{ width: size, height: size }}
    >
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={image}
          alt=""
          referrerPolicy="no-referrer"
          className="size-full rounded-full object-cover ring-1 ring-black/5"
        />
      ) : (
        <span
          className="grid size-full place-items-center rounded-full text-[11px] font-semibold text-black/55 ring-1 ring-black/5"
          style={{
            background: `radial-gradient(circle at 30% 25%, #fff 0%, ${a} 45%, ${b} 100%)`,
          }}
        >
          {name.trim().charAt(0).toUpperCase()}
        </span>
      )}
      {online && (
        <span
          title="Online"
          className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full bg-emerald-500 ring-2 ring-canvas"
        />
      )}
    </span>
  );
}

export function Badge({
  children,
  tone = 'neutral',
}: {
  children: ReactNode;
  tone?: 'neutral' | 'green';
}) {
  return (
    <span
      className={cn(
        'inline-flex h-5.5 items-center gap-1 rounded-full px-2 text-[11px] font-medium',
        tone === 'green'
          ? 'bg-emerald-50 text-emerald-700'
          : 'bg-muted text-ink-2',
      )}
    >
      {children}
    </span>
  );
}

export function ErrorNote({ message }: { message: string }) {
  return (
    <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700">
      {message}
    </div>
  );
}
