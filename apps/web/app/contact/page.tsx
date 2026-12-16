import type { Metadata } from 'next';
import Link from 'next/link';
import LegalPage from '../../components/legal/legal-page';
import { CONTACT_EMAIL } from '../../lib/site';

export const metadata: Metadata = {
  title: 'Contact',
  description:
    'Get in touch with the UnoBreak team: bug reports, account help, data deletion requests and feedback.',
  alternates: { canonical: '/contact' },
};

export default function ContactPage() {
  return (
    <LegalPage title="Contact">
      <p>
        Found a bug, need help with your account, or have an idea for a new
        house rule? We&apos;d love to hear from you.
      </p>

      {CONTACT_EMAIL ? (
        <p>
          Email us at <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
          We usually reply within a few days.
        </p>
      ) : null}

      <h2>When you write</h2>
      <ul>
        <li>
          For account help or to delete your account, send the email address you
          signed up with.
        </li>
        <li>
          For bugs, tell us what you were doing, what happened, and your device
          and browser.
        </li>
        <li>
          To report a player, include their display name and when it happened.
        </li>
      </ul>

      <p>
        See also our <Link href="/privacy">Privacy Policy</Link> and{' '}
        <Link href="/terms">Terms of Service</Link>.
      </p>
    </LegalPage>
  );
}
