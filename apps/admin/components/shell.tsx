'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { adminKey } from '../lib/api';
import { cn } from '../lib/format';
import { Icon, type IconName } from './icons';
import SignIn from './sign-in';

const NAV: { href: string; label: string; icon: IconName }[] = [
  { href: '/', label: 'Overview', icon: 'home' },
  { href: '/users', label: 'Users', icon: 'users' },
  { href: '/leaderboard', label: 'Leaderboard', icon: 'trophy' },
];

/** Sidebar + content frame; shows the sign-in screen until a key is stored. */
export default function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [hasKey, setHasKey] = useState<boolean | null>(null);

  useEffect(() => {
    const sync = () => setHasKey(Boolean(adminKey.get()));
    sync();
    window.addEventListener('admin-key-changed', sync);
    return () => window.removeEventListener('admin-key-changed', sync);
  }, []);

  if (hasKey === null) return null;
  if (!hasKey) return <SignIn onDone={() => setHasKey(true)} />;

  const signOut = () => {
    adminKey.clear();
    setHasKey(false);
  };

  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 flex h-dvh w-60 shrink-0 flex-col border-r border-line bg-canvas px-3 py-4">
        <div className="flex items-center gap-2.5 px-2.5 pb-6">
          <Logo />
          <div className="leading-tight">
            <div className="text-[14px] font-semibold tracking-tight">
              UnoBreak
            </div>
            <div className="text-[12px] text-ink-3">Backoffice</div>
          </div>
        </div>

        <div className="px-2.5 pb-2 text-[11px] font-medium text-ink-3">
          Analytics
        </div>
        <nav className="flex flex-col gap-0.5">
          {NAV.map((item) => {
            const active =
              item.href === '/'
                ? pathname === '/'
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-[14px] transition-colors',
                  active
                    ? 'bg-muted font-medium text-ink'
                    : 'text-ink-2 hover:bg-subtle hover:text-ink',
                )}
              >
                <Icon name={item.icon} className="size-4.5" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto rounded-xl border border-line p-3">
          <div className="flex items-center gap-2 text-[12px] text-ink-2">
            <span className="size-1.5 rounded-full bg-emerald-500" />
            Signed in with admin key
          </div>
          <button
            onClick={signOut}
            className="mt-2.5 flex h-8 w-full items-center justify-center gap-1.5 rounded-full border border-line text-[13px] font-medium text-ink-2 transition-colors hover:bg-subtle hover:text-ink"
          >
            <Icon name="logout" className="size-3.5" />
            Sign out
          </button>
        </div>
      </aside>

      <main className="min-w-0 flex-1">
        <div className="mx-auto max-w-295 px-10 py-8">{children}</div>
      </main>
    </div>
  );
}

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <div
      className="grid place-items-center rounded-lg bg-ink text-white"
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 24 24" width={size * 0.55} height={size * 0.55}>
        <rect
          x="6"
          y="3"
          width="12"
          height="18"
          rx="3"
          transform="rotate(12 12 12)"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        />
        <circle cx="12" cy="12" r="2.4" fill="currentColor" />
      </svg>
    </div>
  );
}
