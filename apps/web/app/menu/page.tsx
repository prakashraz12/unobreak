import type { Metadata } from 'next';
import { noIndex } from '../../lib/no-index';
import GameTable from '../../components/game/game-table';

export const metadata: Metadata = { ...noIndex, title: 'Menu' };

export default function Menu() {
  return <GameTable />;
}
