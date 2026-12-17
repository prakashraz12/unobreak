'use client';

import { useState, type FormEvent } from 'react';
import { adminFetch, adminKey, ApiError } from '../lib/api';
import { Icon } from './icons';
import { Logo } from './shell';

export default function SignIn({ onDone }: { onDone: () => void }) {
  const [key, setKey] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await adminFetch('/session', key.trim());
      adminKey.set(key.trim());
      onDone();
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 401
          ? 'That key was not accepted.'
          : err instanceof ApiError && err.status === 503
            ? 'The admin API is off: set ADMIN_API_KEY on the backend.'
            : 'Could not reach the backend.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-dvh place-items-center bg-subtle px-6">
      <form
        onSubmit={submit}
        className="w-full max-w-[380px] rounded-2xl border border-line bg-canvas p-8 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_8px_24px_rgba(0,0,0,0.04)]"
      >
        <Logo size={36} />
        <h1 className="mt-6 text-[22px] font-semibold tracking-tight">
          Sign in to Backoffice
        </h1>
        <p className="mt-1.5 text-[14px] text-ink-3">
          Enter the admin key configured on the UnoBreak backend.
        </p>

        <label className="mt-7 block text-[13px] font-medium" htmlFor="key">
          Admin key
        </label>
        <div className="mt-2 flex h-10 items-center gap-2 rounded-lg border border-line px-3 focus-within:border-ink-3 focus-within:ring-4 focus-within:ring-black/5">
          <Icon name="key" className="size-4 text-ink-3" />
          <input
            id="key"
            type="password"
            autoFocus
            autoComplete="current-password"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            className="h-full flex-1 bg-transparent text-[14px] outline-none placeholder:text-ink-3"
            placeholder="••••••••••••••••"
          />
        </div>
        {error && <p className="mt-2 text-[13px] text-red-600">{error}</p>}

        <button
          type="submit"
          disabled={!key.trim() || busy}
          className="mt-6 h-10 w-full rounded-full bg-ink text-[14px] font-medium text-white transition-opacity hover:opacity-85 disabled:opacity-40"
        >
          {busy ? 'Checking…' : 'Continue'}
        </button>
      </form>
    </div>
  );
}
