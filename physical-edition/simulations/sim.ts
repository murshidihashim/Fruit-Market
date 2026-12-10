// Physical edition lab. Plays all-computer games on the digital engine AS BUILT (rules version 20) and on run-time
// variants that stand in for the proposed tabletop rules. Nothing in src/ is changed: variants patch the data tables
// in memory (as docs/studio/review-17/balance/scripts18/patches.ts does) or act between engine steps.
//
// Run from the repo root:
//   npx vite-node physical-edition/simulations/sim.ts -- --suite variants --games 1500
//   npx vite-node physical-edition/simulations/sim.ts -- --suite archetypes --games 1200
//   npx vite-node physical-edition/simulations/sim.ts -- --suite shelf --games 1200
// Results are written to physical-edition/simulations/results/<suite>.json and printed as tables.
//
// Limits, stated once: computer players only. They were tuned for the digital rules, they price with the digital
// "secret crate" model, and they do not get tired, miscount or forget a rule. Nothing here replaces a table test.
import { writeFileSync } from 'node:fs';
import { aiActFor } from '../../src/engine/ai';
import { CHARACTER_AVATARS, EVENT_CARDS, FRUIT, FRUITS, type FruitId } from '../../src/engine/data';
import {
  activePlayer, beginBuying, buy, buyCost, canBuy, count, endBuyTurn, finishReveal, newGame, ranking, submitPrices,
  type GameState, type Level, type Post,
} from '../../src/engine/game';
import { planPrices, recall } from '../../src/engine/ai';
import { Rng } from '../../src/engine/rng';

// ---------- command line ----------
const argv = process.argv.slice(2);
const arg = (k: string): string | undefined => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : undefined; };
const GAMES = Number(arg('games') ?? 600);
const SUITE = arg('suite') ?? 'variants';

// ---------- variants ----------
/** The 12 events proposed for Classic: one sentence each, no per-stall arithmetic, no fines, no price ceilings. */
export const CLASSIC_EVENTS = ['festival', 'superfood', 'mangoCraze', 'hotel', 'heatwave', 'priceHike', 'strike', 'touristBus', 'monsoon', 'kenduri', 'pasarMalam', 'bakeOff'];

export interface Variant {
  key: string; label: string; days: number;
  /** Engine switches. core: no perks and no favour cards. */
  core: boolean; upgrades: boolean; marketDays: boolean;
  /** Okay and Soft fruit sell at the customer's full price (the freshness type on the card still decides who buys). */
  noDiscount?: boolean;
  /** The lorry leaves at night: fruit nobody bought goes back to the supply, so the market never holds old fruit. */
  lorryLeaves?: boolean;
  /** Only the 12 Classic events. */
  classicEvents?: boolean;
  /** Fruit lives, to test shelf-life sensitivity: ripe days per fruit (default 3 / 4 / 6 / 3). */
  life?: Partial<Record<FruitId, number>>;
}

const ALL_EVENTS = EVENT_CARDS.slice();
const BASE_RIPE = Object.fromEntries(FRUITS.map((f) => [f, FRUIT[f].ripe.slice()])) as Record<FruitId, typeof FRUIT.apple.ripe>;
const BASE_DROP = Object.fromEntries(FRUITS.map((f) => [f, FRUIT[f].drop.slice()])) as Record<FruitId, number[]>;

/** Sets the data tables for a variant (and undoes the previous one). */
function applyVariant(v: Variant) {
  EVENT_CARDS.splice(0, EVENT_CARDS.length, ...(v.classicEvents ? ALL_EVENTS.filter((e) => CLASSIC_EVENTS.includes(e.id)) : ALL_EVENTS));
  for (const f of FRUITS) {
    const n = v.life?.[f] ?? BASE_RIPE[f].length;
    // One rule for every fruit (rules 14): the last two days are Okay then Soft, every day before is Fresh.
    const ripe = Array.from({ length: n }, (_, i) => (i === 0 ? 'notso' : i === 1 ? 'okay' : 'fresh')) as typeof FRUIT.apple.ripe;
    FRUIT[f].ripe = v.life?.[f] ? ripe : BASE_RIPE[f].slice();
    FRUIT[f].drop = v.noDiscount ? FRUIT[f].ripe.map(() => 0) : v.life?.[f] ? ripe.map((_, i) => (i === 0 ? 2 : i === 1 ? 1 : 0)) : BASE_DROP[f].slice();
  }
}

// ---------- seat policies (strategy archetypes) ----------
export type Archetype = 'ai' | 'cheap' | 'premium' | 'turnover' | 'longlife' | 'shortlife' | 'cautious' | 'opportunist';
export const ARCHETYPE_LABEL: Record<Archetype, string> = {
  ai: 'Balanced (the stock computer)',
  cheap: 'Aggressive low pricing ($1 under its own plan)',
  premium: 'Premium pricing ($1 over its own plan)',
  turnover: 'High turnover (buys to the limit every day)',
  longlife: 'Long shelf life (apples and watermelons only)',
  shortlife: 'Short shelf life (blueberries and mangoes only)',
  cautious: 'Conservative buying (at most 2 pieces a day)',
  opportunist: 'Opportunistic (buys to the limit on a good day, 1 piece otherwise)',
};

const clone = <T>(x: T): T => structuredClone(x);

/** One action for seat `p`, bent by its archetype. Falls back to the stock computer for everything else. */
function act(s: GameState, p: number, kind: Archetype): GameState {
  const stock = (): GameState => { const n = aiActFor(s, p); if (!n) throw new Error(`stuck in ${s.phase}`); return n; };
  if (kind === 'ai') return stock();
  if (s.phase === 'bid' && (kind === 'cheap' || kind === 'premium')) {
    const posts: Post[] = planPrices(s, p, recall(s, p)).posts.map((b) => ({ ...b, price: Math.max(1, b.price + (kind === 'cheap' ? -1 : 1)) }));
    try { return submitPrices(s, p, posts); } catch { return stock(); }
  }
  if (s.phase === 'buy') {
    const pl = s.players[p];
    const allowed: FruitId[] | null = kind === 'longlife' ? ['apple', 'watermelon'] : kind === 'shortlife' ? ['blueberry', 'mango'] : null;
    if (allowed) {
      // Hide the other fruit from the planner, let it act, then put the hidden fruit back on the market.
      const view = clone(s);
      const hidden = FRUITS.filter((f) => !allowed.includes(f));
      for (const f of hidden) view.market[f] = view.market[f].map(() => 0);
      const n = aiActFor(view, p);
      if (!n) throw new Error('stuck buying');
      for (const f of hidden) n.market[f] = s.market[f].slice();
      return n;
    }
    if (kind === 'cautious' && pl.boughtToday >= 2) return endBuyTurn(s, p);
    if (kind === 'turnover' || kind === 'opportunist') {
      const good = kind === 'turnover' || !!s.event?.priceAll && s.event.priceAll > 0 || !!s.event?.price && Object.values(s.event.price).some((x) => (x ?? 0) > 0) || !!s.event?.extra;
      if (!good && pl.boughtToday >= 1) return endBuyTurn(s, p);
      const n = stock();
      // The stock computer wanted to stop: on a "good" day buy the cheapest fresh piece it can still hold instead.
      if (good && n.turn !== s.turn && n.players[p].boughtToday === pl.boughtToday) {
        let best: { f: FruitId; pos: number; cost: number } | null = null;
        for (const f of FRUITS) for (let pos = s.market[f].length - 1; pos >= 0; pos--) {
          if (canBuy(s, p, f, pos)) continue;
          const cost = buyCost(s, p, f, pos);
          if (!best || cost < best.cost) best = { f, pos, cost };
          break;
        }
        if (best) return buy(s, p, best.f, best.pos);
      }
      return n;
    }
  }
  return stock();
}

// ---------- one game ----------
export interface GameLog {
  n: number; first: number; cash: number[]; rank: number[]; margin: number; spoiled: number[]; sold: number[]; leftRipe: number[]; leftGreen: number[];
  midLeader: number; midLast: number;
  peak: Record<FruitId, number>; peakAll: number; peakShelf: number;
  bought: Record<FruitId, number>; spent: Record<FruitId, number>; soldF: Record<FruitId, number>; rev: Record<FruitId, number>;
  lines: number; splitLines: number; tiedLines: number; handovers: number; unservedLines: number; topUps: number;
  marketLeft: number; days: number;
}
const zeroF = (): Record<FruitId, number> => ({ blueberry: 0, watermelon: 0, apple: 0, mango: 0 });

export function play(v: Variant, n: number, seed: number, levels: Level[], kinds: Archetype[]): GameLog {
  const r = new Rng(seed * 2654435761 >>> 0);
  const avatars = r.shuffle(CHARACTER_AVATARS.slice());
  let s = newGame({
    players: levels.map((l, i) => ({ name: `P${i}`, kind: 'ai' as const, level: l, avatar: v.core ? '' : avatars[i] })),
    days: v.days, unripe: true, upgrades: v.upgrades, events: true, seed, core: v.core, marketDays: v.marketDays,
  });
  const g: GameLog = {
    n, first: s.firstPlayer, cash: [], rank: [], margin: 0, spoiled: [], sold: [], leftRipe: [], leftGreen: [], midLeader: -1, midLast: -1,
    peak: zeroF(), peakAll: 0, peakShelf: 0, bought: zeroF(), spent: zeroF(), soldF: zeroF(), rev: zeroF(),
    lines: 0, splitLines: 0, tiedLines: 0, handovers: 0, unservedLines: 0, topUps: 0, marketLeft: 0, days: v.days,
  };
  const mid = Math.ceil(v.days / 2);
  for (let guard = 0; guard < 20000 && s.phase !== 'over'; guard++) {
    if (s.phase === 'morning') {
      // The lorry has just unloaded: the most pieces on the table at once today.
      let all = 0;
      for (const f of FRUITS) {
        const c = count(s.market, f) + s.players.reduce((a, pl) => a + count(pl.stock, f), 0);
        g.peak[f] = Math.max(g.peak[f], c);
        all += c;
      }
      g.peakAll = Math.max(g.peakAll, all);
      g.topUps += (s.dayTopUps ?? []).filter((x) => x > 0).length;
      s = beginBuying(s);
    } else if (s.phase === 'reveal') {
      const res = s.results!;
      for (const l of res.lines) {
        const sellers = l.offers.filter((o) => o.sold > 0);
        g.lines++;
        if (sellers.length > 1) g.splitLines++;
        if (sellers.length === 0) g.unservedLines++;
        const prices = l.offers.filter((o) => !o.tooOld).map((o) => o.price);
        if (new Set(prices).size < prices.length) g.tiedLines++;
        for (const o of sellers) { g.handovers += o.sold; g.soldF[l.fruit] += o.sold; g.rev[l.fruit] += o.sold * o.price; }
      }
      for (const h of res.hawker ?? []) { g.soldF[h.fruit]++; g.rev[h.fruit] += h.price; }
      g.marketLeft += FRUITS.reduce((a, f) => a + count(s.market, f), 0);
      if (s.day === mid) {
        const order = s.players.map((pl, i) => ({ i, c: pl.cash })).sort((a, b) => b.c - a.c);
        g.midLeader = order[0].i;
        g.midLast = order[order.length - 1].i;
      }
      if (v.lorryLeaves) { s = clone(s); for (const f of FRUITS) s.market[f] = s.market[f].map(() => 0); }
      s = finishReveal(s);
    } else {
      const p = activePlayer(s);
      if (p < 0) throw new Error(`nobody to act in ${s.phase}`);
      const before = s.players[p];
      const next = act(s, p, kinds[p]);
      if (s.phase === 'buy') {
        const after = next.players[p];
        for (const f of FRUITS) {
          const d = count(after.stock, f) - count(before.stock, f);
          if (d > 0) { g.bought[f] += d; g.spent[f] += Math.max(0, before.cash - after.cash); }
        }
        g.peakShelf = Math.max(g.peakShelf, FRUITS.reduce((a, f) => a + count(after.stock, f), 0));
      }
      s = next;
    }
  }
  if (s.phase !== 'over') throw new Error('game did not finish');
  g.cash = s.players.map((pl) => pl.cash);
  g.rank = ranking(s);
  const sorted = g.cash.slice().sort((a, b) => b - a);
  g.margin = sorted[0] - sorted[1];
  g.spoiled = s.players.map((pl) => pl.stats.spoiled);
  g.sold = s.players.map((pl) => pl.stats.sold);
  g.leftRipe = s.players.map((pl) => FRUITS.reduce((a, f) => a + count(pl.stock, f, true), 0));
  g.leftGreen = s.players.map((pl) => FRUITS.reduce((a, f) => a + count(pl.stock, f) - count(pl.stock, f, true), 0));
  return g;
}

// ---------- summaries ----------
const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const pct = (a: number[], q: number) => { const b = a.slice().sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(q * b.length))] ?? 0; };
const r1 = (x: number) => Math.round(x * 10) / 10;

export function summarise(logs: GameLog[], n: number) {
  const G = logs.length;
  const cash = logs.flatMap((g) => g.cash);
  const winCash = logs.map((g) => Math.max(...g.cash));
  const lastCash = logs.map((g) => Math.min(...g.cash));
  const seatWins = Array.from({ length: n }, () => 0); // by buying position on day 1 (0 = holds the first-player token)
  for (const g of logs) seatWins[(g.rank[0] - g.first + n) % n]++;
  const perFruit = Object.fromEntries(FRUITS.map((f) => {
    const b = logs.reduce((a, g) => a + g.bought[f], 0), sp = logs.reduce((a, g) => a + g.spent[f], 0);
    const so = logs.reduce((a, g) => a + g.soldF[f], 0), rv = logs.reduce((a, g) => a + g.rev[f], 0);
    return [f, { boughtPerGame: r1(b / G), soldPerGame: r1(so / G), avgCost: r1(sp / Math.max(1, b)), avgPrice: r1(rv / Math.max(1, so)), profitPerPieceBought: r1((rv - sp) / Math.max(1, b)), profitSharePct: 0, soldPct: Math.round((100 * so) / Math.max(1, b)) }];
  })) as Record<FruitId, { boughtPerGame: number; soldPerGame: number; avgCost: number; avgPrice: number; profitPerPieceBought: number; profitSharePct: number; soldPct: number }>;
  const totalProfit = FRUITS.reduce((a, f) => a + logs.reduce((x, g) => x + g.rev[f] - g.spent[f], 0), 0);
  for (const f of FRUITS) perFruit[f].profitSharePct = Math.round((100 * logs.reduce((x, g) => x + g.rev[f] - g.spent[f], 0)) / Math.max(1, totalProfit));
  const days = logs[0]?.days ?? 1;
  return {
    games: G, stalls: n, days,
    avgCash: r1(mean(cash)), winnerCash: r1(mean(winCash)), lastCash: r1(mean(lastCash)), cashP10: pct(cash, 0.1), cashP90: pct(cash, 0.9),
    avgMargin: r1(mean(logs.map((g) => g.margin))), closePct: Math.round(100 * mean(logs.map((g) => (g.margin <= 3 ? 1 : 0)))), blowoutPct: Math.round(100 * mean(logs.map((g) => (g.margin >= 20 ? 1 : 0)))),
    spoiledPerStall: r1(mean(logs.flatMap((g) => g.spoiled))), soldPerStall: r1(mean(logs.flatMap((g) => g.sold))),
    leftRipePerStall: r1(mean(logs.flatMap((g) => g.leftRipe))), leftGreenPerStall: r1(mean(logs.flatMap((g) => g.leftGreen))),
    firstSeatWinPct: seatWins.map((w) => Math.round((1000 * w) / G) / 10),
    midLeaderWinsPct: Math.round(100 * mean(logs.map((g) => (g.rank[0] === g.midLeader ? 1 : 0)))), midLastWinsPct: Math.round(100 * mean(logs.map((g) => (g.rank[0] === g.midLast ? 1 : 0)))),
    topUpsPerGame: r1(mean(logs.map((g) => g.topUps))),
    linesPerDay: r1(mean(logs.map((g) => g.lines)) / days), handoversPerDay: r1(mean(logs.map((g) => g.handovers)) / days),
    splitLinePct: Math.round((100 * logs.reduce((a, g) => a + g.splitLines, 0)) / Math.max(1, logs.reduce((a, g) => a + g.lines, 0))),
    tiedLinePct: Math.round((100 * logs.reduce((a, g) => a + g.tiedLines, 0)) / Math.max(1, logs.reduce((a, g) => a + g.lines, 0))),
    unservedLinePct: Math.round((100 * logs.reduce((a, g) => a + g.unservedLines, 0)) / Math.max(1, logs.reduce((a, g) => a + g.lines, 0))),
    marketLeftPerNight: r1(mean(logs.map((g) => g.marketLeft)) / days),
    dicePeak: Object.fromEntries([...FRUITS.map((f) => [f, { mean: r1(mean(logs.map((g) => g.peak[f]))), p95: pct(logs.map((g) => g.peak[f]), 0.95), p99: pct(logs.map((g) => g.peak[f]), 0.99), max: Math.max(...logs.map((g) => g.peak[f])) }] as const),
      ['all', { mean: r1(mean(logs.map((g) => g.peakAll))), p95: pct(logs.map((g) => g.peakAll), 0.95), p99: pct(logs.map((g) => g.peakAll), 0.99), max: Math.max(...logs.map((g) => g.peakAll)) }] as const]),
    perFruit,
  };
}

function runTable(v: Variant, n: number, levels: Level[], kinds: Archetype[], games = GAMES, seed0 = 1): GameLog[] {
  applyVariant(v);
  const logs: GameLog[] = [];
  for (let k = 0; k < games; k++) logs.push(play(v, n, seed0 + k, levels, kinds));
  return logs;
}

// ---------- suites ----------
const DIGITAL: Variant = { key: 'R20', label: 'Digital rules 20, 10 days, every part on', days: 10, core: false, upgrades: true, marketDays: true };
const C0: Variant = { key: 'C0', label: 'Core only, 7 days, digital freshness discount, market keeps old fruit', days: 7, core: true, upgrades: false, marketDays: false };
const C1: Variant = { ...C0, key: 'C1', label: 'C0 + no freshness discount (the card says which freshness the customer takes)', noDiscount: true };
const C2: Variant = { ...C1, key: 'C2', label: 'C1 + the lorry leaves at night (no old fruit at the market)', lorryLeaves: true };
const CLASSIC: Variant = { ...C2, key: 'CLASSIC', label: 'Proposed Classic: C2 + the 12 Classic events', classicEvents: true };
const ADVANCED: Variant = { ...CLASSIC, key: 'ADVANCED', label: 'Proposed Advanced: Classic + shopkeepers, favours and upgrades, all 20 events, 8 days', days: 8, core: false, upgrades: true, classicEvents: false };

const out: Record<string, unknown> = { suite: SUITE, games: GAMES, date: new Date().toISOString().slice(0, 10) };
const show = (title: string, rows: Record<string, unknown>[]) => { console.log(`\n## ${title}`); console.table(rows); };

if (SUITE === 'variants') {
  const res: Record<string, unknown> = {};
  for (const v of [DIGITAL, C0, C1, C2, CLASSIC, ADVANCED]) {
    const rows: Record<string, unknown>[] = [];
    for (const n of [2, 3, 4, 5, 6]) {
      const logs = runTable(v, n, Array(n).fill('normal') as Level[], Array(n).fill('ai') as Archetype[]);
      const sm = summarise(logs, n);
      res[`${v.key}-${n}`] = sm;
      rows.push({ stalls: n, cash: sm.avgCash, win: sm.winnerCash, last: sm.lastCash, margin: sm.avgMargin, 'close%': sm.closePct, 'blow%': sm.blowoutPct, spoil: sm.spoiledPerStall, sold: sm.soldPerStall, leftRipe: sm.leftRipePerStall, 'tok1st%': sm.firstSeatWinPct[0], 'midLead%': sm.midLeaderWinsPct, 'midLast%': sm.midLastWinsPct, lines: sm.linesPerDay, 'split%': sm.splitLinePct, 'tie%': sm.tiedLinePct, mktLeft: sm.marketLeftPerNight, diceP99: sm.dicePeak.all.p99, diceMax: sm.dicePeak.all.max });
    }
    show(`${v.key}: ${v.label}`, rows);
  }
  out.variants = [DIGITAL, C0, C1, C2, CLASSIC, ADVANCED];
  out.results = res;
} else if (SUITE === 'days') {
  const res: Record<string, unknown> = {};
  const rows: Record<string, unknown>[] = [];
  for (const days of [5, 6, 7, 8, 10]) for (const n of [2, 4, 6]) {
    const v = { ...CLASSIC, days, key: `CLASSIC-${days}d` };
    const sm = summarise(runTable(v, n, Array(n).fill('normal') as Level[], Array(n).fill('ai') as Archetype[]), n);
    res[`${days}d-${n}`] = sm;
    rows.push({ days, stalls: n, cash: sm.avgCash, margin: sm.avgMargin, 'close%': sm.closePct, 'blow%': sm.blowoutPct, spoil: sm.spoiledPerStall, sold: sm.soldPerStall, 'midLead%': sm.midLeaderWinsPct, 'midLast%': sm.midLastWinsPct, mangoProfit: sm.perFruit.mango.profitSharePct });
  }
  show('Classic at different lengths', rows);
  out.results = res;
} else if (SUITE === 'skill') {
  // Does better play win? One Hard computer against Normal ones, and one Easy against Normal ones.
  const res: Record<string, unknown> = {};
  const rows: Record<string, unknown>[] = [];
  for (const v of [DIGITAL, CLASSIC, ADVANCED]) for (const n of [2, 3, 4, 5, 6]) for (const odd of ['hard', 'easy'] as Level[]) {
    applyVariant(v);
    let wins = 0, lead = 0;
    for (let k = 0; k < GAMES; k++) {
      const seat = k % n;
      const levels = Array.from({ length: n }, (_, i) => (i === seat ? odd : 'normal')) as Level[];
      const g = play(v, n, 1 + k, levels, Array(n).fill('ai') as Archetype[]);
      if (g.rank[0] === seat) wins++;
      lead += g.cash[seat] - mean(g.cash.filter((_, i) => i !== seat));
    }
    res[`${v.key}-${n}-${odd}`] = { winPct: r1((100 * wins) / GAMES), fairPct: r1(100 / n), cashVsRivals: r1(lead / GAMES) };
    rows.push({ variant: v.key, stalls: n, seat: odd, 'win%': r1((100 * wins) / GAMES), 'fair%': r1(100 / n), cashVsRivals: r1(lead / GAMES) });
  }
  show('One stronger or weaker computer among Normal ones', rows);
  out.results = res;
} else if (SUITE === 'archetypes') {
  const res: Record<string, unknown> = {};
  const rows: Record<string, unknown>[] = [];
  const kindsAll: Archetype[] = ['ai', 'cheap', 'premium', 'turnover', 'longlife', 'shortlife', 'cautious', 'opportunist'];
  for (const v of [CLASSIC, ADVANCED]) for (const n of [2, 4, 6]) for (const kind of kindsAll) {
    applyVariant(v);
    let wins = 0, lead = 0, spoil = 0;
    for (let k = 0; k < GAMES; k++) {
      const seat = k % n;
      const kinds = Array.from({ length: n }, (_, i) => (i === seat ? kind : 'ai')) as Archetype[];
      const g = play(v, n, 1 + k, Array(n).fill('normal') as Level[], kinds);
      if (g.rank[0] === seat) wins++;
      lead += g.cash[seat] - mean(g.cash.filter((_, i) => i !== seat));
      spoil += g.spoiled[seat];
    }
    res[`${v.key}-${n}-${kind}`] = { winPct: r1((100 * wins) / GAMES), fairPct: r1(100 / n), cashVsRivals: r1(lead / GAMES), spoiled: r1(spoil / GAMES) };
    rows.push({ variant: v.key, stalls: n, strategy: kind, 'win%': r1((100 * wins) / GAMES), 'fair%': r1(100 / n), cashVsRivals: r1(lead / GAMES), spoiled: r1(spoil / GAMES) });
  }
  show('One seat plays a fixed strategy against stock Normal computers', rows);
  out.labels = ARCHETYPE_LABEL;
  out.results = res;
} else if (SUITE === 'shelf') {
  // Shelf-life sensitivity: one fruit lives a day longer or shorter (so it would sit on a different die).
  const res: Record<string, unknown> = {};
  const rows: Record<string, unknown>[] = [];
  const cases: { key: string; life?: Partial<Record<FruitId, number>> }[] = [
    { key: 'proposed 3/4/6 + mango 3 ripe' },
    { key: 'blueberry 4 (D4)', life: { blueberry: 4 } }, { key: 'blueberry 2', life: { blueberry: 2 } },
    { key: 'watermelon 5', life: { watermelon: 5 } }, { key: 'watermelon 3', life: { watermelon: 3 } },
    { key: 'apple 5', life: { apple: 5 } }, { key: 'apple 4', life: { apple: 4 } },
    { key: 'mango 4 ripe (D6)', life: { mango: 4 } }, { key: 'mango 2 ripe (D4)', life: { mango: 2 } },
    { key: 'all 4 ripe days (one die type)', life: { blueberry: 4, watermelon: 4, apple: 4, mango: 4 } },
  ];
  for (const c of cases) {
    const v = { ...CLASSIC, key: c.key, life: c.life };
    const sm = summarise(runTable(v, 4, Array(4).fill('normal') as Level[], Array(4).fill('ai') as Archetype[]), 4);
    res[c.key] = sm;
    rows.push({ case: c.key, cash: sm.avgCash, margin: sm.avgMargin, spoil: sm.spoiledPerStall, ...Object.fromEntries(FRUITS.flatMap((f) => [[`${f.slice(0, 5)} bought`, sm.perFruit[f].boughtPerGame], [`${f.slice(0, 5)} profit%`, sm.perFruit[f].profitSharePct]])) });
  }
  show('Shelf-life sensitivity, Classic, 4 stalls', rows);
  out.results = res;
} else if (SUITE === 'dice') {
  // How many dice of each fruit are on the table at once (market + every stall), just after the lorry unloads.
  const res: Record<string, unknown> = {};
  const rows: Record<string, unknown>[] = [];
  for (const v of [C1, CLASSIC, ADVANCED]) for (const n of [2, 3, 4, 5, 6]) {
    const sm = summarise(runTable(v, n, Array(n).fill('normal') as Level[], Array(n).fill('ai') as Archetype[]), n);
    res[`${v.key}-${n}`] = sm.dicePeak;
    const d = sm.dicePeak as Record<string, { mean: number; p95: number; p99: number; max: number }>;
    rows.push({ variant: v.key, stalls: n, ...Object.fromEntries(FRUITS.flatMap((f) => [[`${f.slice(0, 5)} p99`, d[f].p99], [`${f.slice(0, 5)} max`, d[f].max]])), 'all p99': d.all.p99, 'all max': d.all.max });
  }
  show('Dice on the table at once', rows);
  out.results = res;
} else throw new Error(`unknown suite ${SUITE}`);

writeFileSync(new URL(`./results/${SUITE}.json`, import.meta.url), JSON.stringify(out, null, 1));
