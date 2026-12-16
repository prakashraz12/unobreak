import type { Metadata } from 'next';
import { noIndex } from '../../../lib/no-index';
import TournamentScreen from '../../../components/tournament/tournament-screen';

export const metadata: Metadata = { ...noIndex, title: 'Tournament' };

interface TournamentPageProps {
  params: Promise<{ id: string }>;
}

export default async function TournamentPage({ params }: TournamentPageProps) {
  const { id } = await params;
  return <TournamentScreen id={id} />;
}
