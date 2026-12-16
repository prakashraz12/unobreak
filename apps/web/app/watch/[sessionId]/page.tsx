import type { Metadata } from 'next';
import { noIndex } from '../../../lib/no-index';
import SpectatorScreen from '../../../components/spectate/spectator-screen';

export const metadata: Metadata = { ...noIndex, title: 'Watching a game' };

interface WatchPageProps {
  params: Promise<{ sessionId: string }>;
}

export default async function WatchPage({ params }: WatchPageProps) {
  const { sessionId } = await params;
  return <SpectatorScreen sessionId={Number(sessionId)} />;
}
