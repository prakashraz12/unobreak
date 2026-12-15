import TournamentScreen from '../../../components/tournament/tournament-screen';

interface TournamentPageProps {
  params: Promise<{ id: string }>;
}

export default async function TournamentPage({ params }: TournamentPageProps) {
  const { id } = await params;
  return <TournamentScreen id={id} />;
}
