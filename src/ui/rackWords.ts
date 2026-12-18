// PLAN-185 (the owner's UX review, Fruit_Market_UX.pdf, frames 04, 05, 15, 27): the rack in words: what today's
// purchases become tonight, and what tonight does to every die on it. Read off the engine's own night (shelfTomorrow,
// leavingTonight), so the words cannot drift from what the night does.
import { FRUIT, FRUITS, stageAt, type FruitId, type Stage } from '../engine/data';
import { leavingTonight, shelfTomorrow, type GameState } from '../engine/game';
import { STAGE_WORD } from './stageWords';

/** PLAN-185 (UX review 04, 05): what today's purchases become tonight, as the rack shows them while you buy:
 *  "Watermelon 3 → Okay tonight · Mango 5 → ripe on Day 3 (normal ageing)". Empty before the first purchase. */
export function boughtNote(s: GameState, p: number): string {
  const b = s.players[p]?.boughtFruit;
  if (!b) return '';
  const out: string[] = [];
  for (const f of FRUITS) {
    (b[f] ?? []).forEach((n, pos) => {
      if (!n) return;
      const shown = `${FRUIT[f].name} ${pos + 1}${n > 1 ? ` ×${n}` : ''}`;
      const ripe = FRUIT[f].ripe.length;
      if (pos >= ripe) out.push(`${shown} → ripe on Day ${s.day + pos - (ripe - 1)} at normal ageing`);
      else out.push(`${shown} → ${pos === 0 ? 'spoils tonight' : `${STAGE_WORD[stageAt(f, pos - 1)]} tonight`}`);
    });
  }
  return out.join(' · ');
}

/** PLAN-185 (UX review 15): what tonight does to the rack, fruit by fruit: "Watermelon: 2 Fresh → 2 Okay · Mango: 1
 *  Green → 1 Green · Grape: 1 spoils". Empty with nothing on the rack. */
export function tonightNote(s: GameState, p: number): string {
  const pl = s.players[p];
  if (!pl || s.day >= s.config.days) return '';
  const after = shelfTomorrow(s, p);
  const left = leavingTonight(s, p);
  const stages = (row: number[], f: FruitId) => {
    const by = new Map<Stage, number>();
    row.forEach((n, pos) => { if (n) by.set(stageAt(f, pos), (by.get(stageAt(f, pos)) ?? 0) + n); });
    return [...by].map(([st, n]) => `${n} ${STAGE_WORD[st]}`).join(' + ');
  };
  const out: string[] = [];
  for (const f of FRUITS) {
    const now = stages(pl.stock[f], f);
    if (!now) continue;
    const then = stages(after[f], f);
    const gone = left[f] ? `${left[f]} spoil${left[f] === 1 ? 's' : ''}` : '';
    out.push(`${FRUIT[f].name}: ${now} → ${[then, gone].filter(Boolean).join(', ') || 'none left'}`);
  }
  return out.length ? `Tonight · ${out.join(' · ')}` : '';
}

