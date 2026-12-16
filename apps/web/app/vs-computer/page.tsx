import type { Metadata } from 'next';
import { noIndex } from '../../lib/no-index';
import VsComputerGame from '../../components/game/game-type/vs-computer/vs-computer-game';

export const metadata: Metadata = { ...noIndex, title: 'Play vs Computer' };

export default function VsComputerPage() {
  return <VsComputerGame />;
}
