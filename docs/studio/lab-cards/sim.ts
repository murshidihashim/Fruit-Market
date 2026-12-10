// LAB: customer cards (one stall wins the whole customer) against the built rules. All-computer games.
// Run: npx vite-node docs/studio/lab-cards/sim.ts -- [games]
import { autoplay } from './engine/ai';
import { newGame, ranking, type Level, type LabCount } from './engine/game';

const G = Number(process.argv.filter((a) => /^\d+$/.test(a)).pop() ?? 300);
const g = globalThis as { __CARDS__?: boolean; __FACEUP__?: boolean; __LAB__?: LabCount };
type Mode = 'built' | 'cards' | 'cards, all face up';
const pct = (a: number, b: number) => `${((100 * a) / Math.max(1, b)).toFixed(0)}%`;

function run(mode: Mode, lv: Level[]) {
  const cards = mode !== 'built';
  g.__CARDS__ = cards; g.__FACEUP__ = mode === 'cards, all face up'; g.__LAB__ = undefined;
  const n = lv.length;
  let cash = 0, sold = 0, earned = 0, spoiled = 0, favours = 0, margin = 0, spread = 0, seat0 = 0, close = 0;
  const trait: Record<string, [number, number]> = {};
  for (let seed = 1; seed <= G; seed++) {
    const s = autoplay(newGame({ players: lv.map((l, i) => ({ name: `P${i}`, kind: 'ai' as const, level: l, avatar: '' })), days: 10, unripe: true, upgrades: true, events: true, seed }));
    const r = ranking(s);
    const c = r.map((i) => s.players[i].cash);
    margin += c[0] - c[1]; spread += c[0] - c[n - 1];
    if (c[0] - c[1] <= 3) close++;
    if (r[0] === 0) seat0++;
    s.players.forEach((p, i) => {
      cash += p.cash; sold += p.stats.sold; earned += p.stats.earned; spoiled += p.stats.spoiled; favours += p.stats.favours;
      const t = (trait[p.trait ?? 'none'] ??= [0, 0]); t[1]++; if (r[0] === i) t[0]++;
    });
  }
  const L = g.__LAB__!;
  const per = G * n;
  return {
    rules: mode, stalls: n, bots: lv[0] === lv[1] ? lv[0] : `${lv[0]} v ${lv[1]}`,
    cash: (cash / per).toFixed(1), sold: (sold / per).toFixed(1), perPiece: (earned / Math.max(1, sold)).toFixed(2), spoiled: (spoiled / per).toFixed(1),
    favours: (favours / per).toFixed(1), fullyServed: pct(L.full, L.customers), leftEmpty: pct(L.none, L.customers), piecesSold: pct(L.sold, L.wanted),
    zeroDays: pct(L.zeroDays, L.stallDays), contested: cards ? pct(L.contested, L.customers) : '', bidders: cards ? (L.bidders / L.customers).toFixed(2) : '', margin: (margin / G).toFixed(1), spread: (spread / G).toFixed(1),
    closeGames: pct(close, G), seat0wins: pct(seat0, G),
    traits: Object.entries(trait).sort().map(([k, [w, t]]) => `${k} ${pct(w, t)}`).join(', '),
  };
}
const rows = [];
const MODES: Mode[] = ['built', 'cards', 'cards, all face up'];
for (const n of [2, 3, 4, 6]) for (const m of MODES) rows.push(run(m, Array(n).fill('normal')));
for (const m of MODES) rows.push(run(m, ['hard', 'normal', 'normal']));
console.log(`games per row: ${G}`);
console.table(rows.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => k !== 'traits'))));
for (const r of rows.filter((x) => x.stalls === 4 && x.bots === 'normal')) console.log(`${r.rules} 4 stalls, wins by perk: ${r.traits}`);
