import type { GameState } from '../../engine/game';
import type { GameController } from '../game/useGameController';
import type { Layout } from '../game/tableLayout';

export interface TableProps {
  s: GameState;
  c: GameController;
  viewer: number;
  t: Layout;
  online: boolean;
  mine: boolean;
  now: number | null;
  opening: boolean;
}
