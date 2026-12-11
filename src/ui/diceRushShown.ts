// Dice Market 2.0: how much of the rush the table has shown so far. The game settles every customer at once
// (`DayResult.rush`); the table turns the asking prices over together and then goes through the customers one at a
// time (game/diceRush.ts). Like the cash (cashShown.ts) this only changes what is drawn, never the game.
import { useEffect, useState } from 'preact/hooks';

/** null: nothing is held back (every result shows). A number: how many customers have been settled on the table so
 *  far (0: the prices have just been turned over). */
let at: number | null = null;
const listeners = new Set<() => void>();

export function setDiceRush(n: number | null): void {
  if (at === n) return;
  at = n;
  listeners.forEach((l) => l());
}

export const diceRushAt = (): number | null => at;

/** Redraws the component as the rush moves on; returns how far it is. */
export function useDiceRush(): number | null {
  const [, set] = useState(0);
  useEffect(() => {
    const l = () => set((x) => x + 1);
    listeners.add(l);
    return () => { listeners.delete(l); };
  }, []);
  return at;
}
