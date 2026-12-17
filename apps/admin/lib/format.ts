import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

const numberFmt = new Intl.NumberFormat('en-US');
export const fmt = (n: number) => numberFmt.format(n);

const compactFmt = new Intl.NumberFormat('en-US', { notation: 'compact' });
export const compact = (n: number) => compactFmt.format(n);

export function timeAgo(iso: string | null): string {
  if (!iso) return '—';
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  const units: [number, string][] = [
    [60 * 60 * 24 * 365, 'y'],
    [60 * 60 * 24 * 30, 'mo'],
    [60 * 60 * 24, 'd'],
    [60 * 60, 'h'],
    [60, 'm'],
  ];
  for (const [size, label] of units) {
    if (s >= size) return `${Math.floor(s / size)}${label} ago`;
  }
  return 'just now';
}

export const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

/** 🇳🇵 from "NP". */
export function flag(code: string | null): string {
  if (!code || !/^[A-Za-z]{2}$/.test(code)) return '';
  return String.fromCodePoint(
    ...[...code.toUpperCase()].map((c) => 0x1f1a5 + c.charCodeAt(0)),
  );
}

export const winRate = (wins: number, matches: number) =>
  matches === 0 ? 0 : Math.round((wins / matches) * 100);
