import type { Metadata } from 'next';
import LegalPage from '../../components/legal/legal-page';
import ContactLine from '../../components/legal/contact-line';

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description:
    'What UnoBreak collects when you play, why we collect it, and how to have your account and data deleted.',
  alternates: { canonical: '/privacy' },
};

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" updated="December 16, 2026">
      <p>
        UnoBreak is a free online card game you play in your browser. This page
        explains what information we collect when you play, why, and the choices
        you have.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li>
          <strong>Account details:</strong> your display name, email address and
          password when you sign up with email, or your Google account ID, name
          and email address when you sign in with Google. We also store a short
          code we send you to verify your email.
        </li>
        <li>
          <strong>Profile:</strong> the avatar you choose, or a profile picture
          you upload.
        </li>
        <li>
          <strong>Game activity:</strong> matches played, wins and losses, your
          rating, coins and missions, and whether you are online and when you
          were last active.
        </li>
        <li>
          <strong>Friends and chat:</strong> your friends list, and the messages
          you send to friends.
        </li>
        <li>
          <strong>Location:</strong> your approximate country and city, where
          available.
        </li>
        <li>
          <strong>Usage data:</strong> we use Google Tag Manager, which may load
          analytics tools that set cookies and record pages visited, device and
          browser type.
        </li>
      </ul>

      <h2>Why we use it</h2>
      <ul>
        <li>To run your account and keep you signed in.</li>
        <li>
          To match you with other players, show your stats and rating, and let
          friends see when you are online.
        </li>
        <li>To deliver chat messages between friends.</li>
        <li>To understand how the game is used and improve it.</li>
        <li>To prevent cheating and abuse.</li>
      </ul>
      <p>We do not sell your personal information.</p>

      <h2>Who else sees it</h2>
      <ul>
        <li>
          <strong>Other players</strong> see your display name, avatar, rating,
          stats and online status.
        </li>
        <li>
          <strong>Service providers</strong> that help us run UnoBreak: Google
          (sign-in and analytics), Cloudinary (storing uploaded profile
          pictures) and our hosting provider. They only process data to provide
          their service to us.
        </li>
        <li>
          <strong>Authorities</strong>, if the law requires it.
        </li>
      </ul>

      <h2>How long we keep it</h2>
      <p>
        We keep your account data for as long as your account exists. When you
        ask us to delete your account, we delete your personal information,
        except where we must keep something to meet a legal obligation.
      </p>

      <h2>Your choices</h2>
      <ul>
        <li>
          To see, correct or delete your data, or delete your account, contact
          us at <ContactLine />.
        </li>
        <li>
          You can block or delete cookies in your browser settings. The game
          still works without analytics cookies.
        </li>
      </ul>

      <h2>Children</h2>
      <p>
        UnoBreak is a family-friendly game. If you are under 13, or under the
        minimum age for online services where you live, ask a parent or guardian
        before creating an account. If we learn that we collected personal
        information from a child without the consent the law requires, we delete
        it.
      </p>

      <h2>Changes</h2>
      <p>
        If we change this policy, we update the date at the top of this page.
        Significant changes will also be announced in the game.
      </p>
    </LegalPage>
  );
}
