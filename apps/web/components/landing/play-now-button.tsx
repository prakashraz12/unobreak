import Link from 'next/link';
import { Icicles, SnowCap } from '@repo/ui/frost';

interface Props {
  size?: 'sm' | 'lg';
  variant?: 'gold' | 'ice';
  className?: string;
}

const COLORS = {
  gold: {
    face: 'border-[#6b2f00] from-[#fff48a] via-[#ffd61f] to-[#f5a300] [text-shadow:0_3px_0_#6b2f00]',
    lg: 'shadow-[inset_0_-6px_0_#c46a00,inset_0_2px_0_#fff6b0,0_5px_0_#6b2f00,0_10px_14px_rgba(0,0,0,0.4)] [-webkit-text-stroke:6px_#6b2f00]',
    sm: 'shadow-[inset_0_-5px_0_#c46a00,inset_0_2px_0_#fff6b0,0_4px_0_#6b2f00,0_8px_10px_rgba(0,0,0,0.35)] [-webkit-text-stroke:5px_#6b2f00]',
  },
  ice: {
    face: 'border-[#0b4a7a] from-[#effcff] via-[#8fdcfa] to-[#3ba6e4] [text-shadow:0_3px_0_#0b4a7a]',
    lg: 'shadow-[inset_0_-6px_0_#1f78bd,inset_0_2px_0_#fff,0_5px_0_#0b4a7a,0_10px_14px_rgba(0,0,0,0.4)] [-webkit-text-stroke:6px_#0b4a7a]',
    sm: 'shadow-[inset_0_-5px_0_#1f78bd,inset_0_2px_0_#fff,0_4px_0_#0b4a7a,0_8px_10px_rgba(0,0,0,0.35)] [-webkit-text-stroke:5px_#0b4a7a]',
  },
};

export default function PlayNowButton({
  size = 'sm',
  variant = 'gold',
  className = '',
}: Props) {
  const color = COLORS[variant];
  const sizing =
    size === 'lg'
      ? `h-16 px-12 pb-1 text-3xl before:inset-x-6 ${color.lg}`
      : `h-12 px-6 pb-0.5 text-lg before:inset-x-4 sm:h-14 sm:px-8 sm:text-2xl ${color.sm}`;
  return (
    <Link
      href="/menu"
      className={`relative isolate inline-flex shrink-0 items-center justify-center rounded-xl border-4 bg-linear-to-b font-display font-black uppercase italic tracking-wide text-white outline-none transition-transform duration-150 [paint-order:stroke_fill] before:absolute before:top-1 before:-z-10 before:h-2/5 before:rounded-xl before:bg-linear-to-b before:from-white/85 before:to-white/0 hover:scale-105 focus-visible:ring-4 focus-visible:ring-white/70 active:translate-y-1 active:scale-95 ${color.face} ${sizing} ${className}`}
    >
      <SnowCap />
      {variant === 'ice' && <Icicles />}
      Play Now
    </Link>
  );
}
