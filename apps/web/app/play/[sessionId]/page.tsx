import type { Metadata } from 'next';
import { noIndex } from '../../../lib/no-index';
import ServerGameScreen from '../../../components/game/game-type/solo-player/server-game';

export const metadata: Metadata = { ...noIndex, title: 'Game' };

interface PlayPageProps {
  params: Promise<{ sessionId: string }>;
}

export default async function PlayPage({ params }: PlayPageProps) {
  const { sessionId } = await params;
  return <ServerGameScreen sessionId={Number(sessionId)} />;
}
