import SpectatorScreen from '../../../components/spectate/spectator-screen';

interface WatchPageProps {
  params: Promise<{ sessionId: string }>;
}

export default async function WatchPage({ params }: WatchPageProps) {
  const { sessionId } = await params;
  return <SpectatorScreen sessionId={Number(sessionId)} />;
}
