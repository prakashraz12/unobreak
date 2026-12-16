import type { Metadata } from 'next';
import Link from 'next/link';
import LegalPage from '../../components/legal/legal-page';
import ContactLine from '../../components/legal/contact-line';

export const metadata: Metadata = {
  title: 'Terms of Service',
  description:
    'The rules for using UnoBreak: accounts, fair play, chat, virtual coins and your rights.',
  alternates: { canonical: '/terms' },
};

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Service" updated="December 16, 2026">
      <p>
        These terms apply when you use UnoBreak. By playing, you agree to them.
        If you don&apos;t agree, please don&apos;t use the game.
      </p>

      <h2>The game</h2>
      <p>
        UnoBreak is free to play. We may add, change or remove features, game
        modes and rules at any time, and the game may sometimes be unavailable.
      </p>

      <h2>Your account</h2>
      <ul>
        <li>
          Give accurate details when you sign up and keep your password safe.
        </li>
        <li>You are responsible for what happens on your account.</li>
        <li>
          Pick a display name and profile picture that are not offensive,
          misleading, or someone else&apos;s.
        </li>
      </ul>

      <h2>Fair play and behavior</h2>
      <p>Don&apos;t:</p>
      <ul>
        <li>cheat, use bots or scripts, or exploit bugs;</li>
        <li>
          harass, threaten or abuse other players in chat or anywhere else;
        </li>
        <li>share hateful, sexual or illegal content;</li>
        <li>
          try to break, overload or get unauthorized access to the service.
        </li>
      </ul>
      <p>
        We may remove content, reset stats or ratings, or suspend or close
        accounts that break these rules.
      </p>

      <h2>Coins and rewards</h2>
      <p>
        Coins and other rewards earned in the game have no real-world value.
        They can&apos;t be sold, exchanged or turned into money, and we may
        change or reset them.
      </p>

      <h2>Your content</h2>
      <p>
        You keep ownership of what you upload or write, like profile pictures
        and chat messages. You let us store and show it in the game so the
        service works.
      </p>

      <h2>Trademarks</h2>
      <p>
        UNO is a registered trademark of Mattel, Inc. UnoBreak is an independent
        game and is not affiliated with, endorsed by or sponsored by Mattel.
      </p>

      <h2>No warranty</h2>
      <p>
        UnoBreak is provided &quot;as is&quot;. To the extent the law allows, we
        make no promises that it will be error-free or always available, and we
        are not liable for indirect losses from using it.
      </p>

      <h2>Privacy</h2>
      <p>
        Our <Link href="/privacy">Privacy Policy</Link> explains how we handle
        your data.
      </p>

      <h2>Changes and contact</h2>
      <p>
        We may update these terms. The date at the top shows the latest version.
        Questions? Contact us at <ContactLine />.
      </p>
    </LegalPage>
  );
}
