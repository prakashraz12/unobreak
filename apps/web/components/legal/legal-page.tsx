import Link from 'next/link';
import Logo from '../logo';

/** Shared shell for the plain-text pages linked from the landing footer. */
export default function LegalPage({
  title,
  updated,
  children,
}: {
  title: string;
  updated?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-dvh w-full bg-[#cdeef9] text-[#0d3d55]">
      <header className="flex items-center justify-between px-6 py-4 sm:px-10">
        <Link href="/" aria-label="UnoBreak home">
          <Logo className="h-auto w-28 sm:w-32" />
        </Link>
        <Link
          href="/"
          className="text-sm font-bold underline-offset-4 hover:underline"
        >
          ← Back to UnoBreak
        </Link>
      </header>

      <main className="mx-auto max-w-3xl px-6 pb-20 pt-6 sm:px-10">
        <h1 className="font-display text-4xl font-black uppercase italic tracking-wide sm:text-5xl">
          {title}
        </h1>
        {updated && (
          <p className="mt-2 text-sm font-semibold text-[#0d3d55]/70">
            Last updated: {updated}
          </p>
        )}
        <div className="mt-8 space-y-4 text-base leading-relaxed [&_a]:font-bold [&_a]:underline [&_h2]:mt-10 [&_h2]:font-display [&_h2]:text-2xl [&_h2]:font-black [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-6">
          {children}
        </div>
      </main>

      <footer className="flex flex-wrap items-center justify-center gap-5 px-6 pb-8 text-xs font-bold">
        <Link href="/privacy">Privacy Policy</Link>
        <Link href="/terms">Terms of Service</Link>
        <Link href="/contact">Contact</Link>
      </footer>
    </div>
  );
}
