import type { Metadata } from 'next';
import { noIndex } from '../../lib/no-index';
import Onboarding from '../../components/game/onboarding';

export const metadata: Metadata = { ...noIndex, title: 'Sign in' };

export default function AuthPage() {
  return <Onboarding />;
}
