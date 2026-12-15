// PLAN-146, Dice Market: the buying side's screens (diceBuy.tsx) and the shared poster kit (dicePoster.tsx). What the
// cards, the bands under them, the crates, the awning, the rival strip and the line of the moment say, worked out
// from real games; and that nothing here reads a rival's rack. The rules themselves are tested in dice-market.test.ts.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { aiStep } from '../src/engine/ai';
import { FRUIT, FRUITS } from '../src/engine/data';
import { applyAction, beginBuying, buyCost, buyLimit, canBuy, count, finishReveal, newGame, publicView, type GameConfig, type GameState } from '../src/engine/game';
import { toStaticHtml } from '../src/ui/cards';
import { DiceCrates, awnPill, bandOf, belowSpot, buyLine, buyingRow, cardUp, compWord, crateComps, picksOf, stripOf, thenBuys } from '../src/ui/diceBuy';
import { CardRow, cardFill, cardHold, posterLines, posterPays, posterPieces, rowLines } from '../src/ui/dicePoster';
import { DICE_TIPS, TIPS } from '../src/ui/tutorial';

const config = (n: number, seed: number, over: Partial<GameConfig> = {}): GameConfig => ({
  players: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, kind: 'ai' as const, level: 'normal' as const, avatar: 'a' })),
  days: 7, unripe: true, upgrades: false, events: true, marketDays: false, core: true, street: false, pulse: false, seed, dice: true, ...over,
});
/** The rule before PLAN-148: dice nobody bought stay at the market overnight (several ages in one crate). */
const CARRY: Partial<GameConfig> = { diceRules: { marketCarry: true } };
/** A game played by the computers up to the start of buying on `day`. */
function buyingOn(n: number, seed: number, day: number, over: Partial<GameConfig> = {}): GameState {
  let s = newGame(config(n, seed, over));
  for (let i = 0; i < 20000; i++) {
    if (s.phase === 'over') throw new Error('the game ended first');
    if (s.phase === 'morning') { s = beginBuying(s); if (s.day === day) return s; continue; }
    if (s.phase === 'reveal') { s = finishReveal(s); continue; }
    const next = aiStep(s);
    if (!next) throw new Error(`stuck in ${s.phase}`);
    s = next;
  }
  throw new Error('never got there');
}
/** PLAN-151: today's walk-ins at a table of `n` stalls (one customer per stall, one fewer from 3 stalls). */
const walkIns = (n: number) => n - 1 - (n >= 3 ? 1 : 0);
const empty = (s: GameState) => { const t = structuredClone(s.players[0].stock); for (const f of FRUITS) t[f] = t[f].map(() => 0); return t; };

// PLAN-148: on a shared phone (Pass & Play) nobody's stall is looking from the morning until the phone is handed to
// the first buyer. The screen is drawn from a stall's view, which holds only the backs of today's walk-ins; they must
// be drawn as backs, not as fronts made up from a back.
describe('today\'s walk-ins on the buying screens: face up or face down', () => {
  const human = (n: number, seed: number, over: Partial<GameConfig> = {}): GameConfig => {
    const c = config(n, seed, over);
    return { ...c, players: c.players.map((p) => ({ ...p, kind: 'human' as const })) };
  };
  it('Pass & Play morning, the game\'s rule: every walk-in is a back for nobody\'s stall and for each stall, and a front once buying has ended', () => {
    for (const n of [2, 4, 6]) {
      const s = newGame(human(n, 60 + n));
      expect(s.phase).toBe('morning');
      for (const at of [s, beginBuying(s)]) {
        const v = publicView(at, 0);
        const walk = buyingRow(v).filter((c) => v.queue.includes(c));
        expect(walk.length).toBe(walkIns(n));
        // the view holds no front to draw
        expect(walk.every((c) => c.name === '' && c.wants.every((w) => w.qty === 0))).toBe(true);
        for (const me of [null, ...at.players.map((_, p) => p)]) expect(walk.some((c) => cardUp(v, c, me))).toBe(false);
        // every other card of the row is face up
        expect(buyingRow(v).filter((c) => !v.queue.includes(c)).every((c) => cardUp(v, c, null))).toBe(true);
      }
      let b = beginBuying(newGame(config(n, 60 + n)));
      for (let i = 0; i < 400 && b.phase === 'buy'; i++) { const next = aiStep(b); if (!next) break; b = next; }
      expect(b.phase).not.toBe('buy');
      const after = publicView(b, 0);
      // they have joined the row, front up for everyone
      const arrived = [...after.secondMarket, ...after.firstMarket].filter((c) => c.walkIn);
      expect(arrived.length).toBe(walkIns(n));
      expect(arrived.every((c) => c.name !== '' && cardUp(after, c, null))).toBe(true);
    }
  });
  it('with walk-ins face up from the morning (the older rule) they are fronts for nobody\'s stall too', () => {
    const s = newGame(human(4, 64, { diceRules: { walkInsDown: false } }));
    const v = publicView(s, 0);
    expect(v.queue.length).toBe(walkIns(4));
    expect(v.queue.every((c) => c.name !== '' && cardUp(v, c, null) && cardUp(v, c, 2))).toBe(true);
  });
});

describe('the poster card and what a rack holds of it', () => {
  const s = buyingOn(4, 1, 1);
  const cards = buyingRow(s);
  it('the row is today\'s customers, and a card\'s lines are its wants with the price printed for each piece', () => {
    expect(cards.length).toBeGreaterThanOrEqual(3); // PLAN-151: 3 customers a day at 4 stalls
    for (const c of cards) {
      const lines = posterLines(s, c);
      expect(lines.map((l) => l.fruit).sort()).toEqual(c.wants.map((w) => w.fruit).sort());
      expect(posterPieces(lines)).toBe(c.wants.reduce((a, w) => a + w.qty, 0));
      expect(posterPays(lines)).toBeGreaterThan(0);
    }
    expect(rowLines(s, cards)).toBeGreaterThanOrEqual(2);
  });
  it('an empty rack holds nothing of a card, and the band under it stays empty', () => {
    const hold = cardHold(s, cards[0], empty(s));
    expect(hold.have).toBe(0);
    expect(hold.whole).toBe(false);
    expect(bandOf(hold, null)).toBeNull();
  });
  it('a picked card says what it costs to fill from the market as it stands, and lights the fruit still needed', () => {
    const c = cards[0];
    const fill = cardFill(s, 0, c, empty(s));
    expect(fill.need).toBe(posterPieces(posterLines(s, c)));
    expect(fill.pays).toBe(posterPays(posterLines(s, c)));
    expect(fill.fruits.every((f) => c.wants.some((w) => w.fruit === f))).toBe(true);
    const band = bandOf(cardHold(s, c, empty(s)), fill)!;
    expect(band.kind).toBe('tap');
    expect(band.low).toBe(`Pays $${fill.pays}`);
    if (fill.short === 0) expect(band.top).toBe(`Fill from $${fill.cost}`);
  });
  it('the bands after buying: none for part of a card (PLAN-156), "Whole card" once every piece is on the rack', () => {
    expect(bandOf({ by: {}, have: 2, of: 4, whole: false }, null)).toBeNull();
    expect(bandOf({ by: {}, have: 3, of: 3, whole: true }, null)).toMatchObject({ kind: 'whole', top: 'Whole card', stars: true });
    expect(bandOf(null, { cost: 0, need: 0, short: 0, pays: 9, fruits: [] })!.top).toBe('All held');
    expect(bandOf(null, { cost: 2, need: 3, short: 1, pays: 9, fruits: [] })!.top).toBe('1 sold out');
  });
});

describe('the customers\' row: full-size cards that scroll sideways past four', () => {
  const row = (n: number) => toStaticHtml(CardRow({ items: Array.from({ length: n }, (_, i) => ({ key: i, card: `c${i}`, zone: `z${i}` })), label: 'Today\'s customers', zone: 40 }));
  it('up to four cards share the width; five or more scroll (never squeezed)', () => {
    expect(row(4)).toContain('dp-row n4');
    expect(row(4)).not.toContain('scrolls');
    for (const n of [5, 6, 8]) expect(row(n)).toContain(`dp-row n${n} scrolls`);
  });
  it('a card is as wide in a row that scrolls as in one that does not; a mark at the edge says more lie that way', () => {
    const sheet = readFileSync('src/ui/dicePoster.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    // one width for the column, and no other for the scrolling row
    expect(sheet).toMatch(/\.dp-col \{[^}]*width: calc\(\(100cqw - 3 \* var\(--dp-gap\)\) \/ 4\)/);
    expect(sheet).not.toMatch(/\.dp-row\.scrolls > \.dp-col\s*\{[^}]*width/);
    expect(row(4)).not.toContain('dp-more');
    expect(row(6).match(/class="dp-more" aria-hidden="true"/g)).toHaveLength(1);
    // the mark takes no taps and goes once the last card is in view
    expect(sheet).toMatch(/\.dp-more \{[^}]*pointer-events: none/);
    expect(sheet).toMatch(/\.dp-row\[data-more="0"\] > \.dp-more[^{]*\{ display: none/);
  });
  it('every card has its own zone under it, of the height the screen fixes', () => {
    expect(row(6).match(/class="dp-zone"/g)).toHaveLength(6);
    expect(row(6)).toContain('--dp-zone:40px');
    expect(toStaticHtml(CardRow({ items: [{ key: 1, card: 'c' }], label: 'x', zone: 'none' }))).not.toContain('dp-zone"');
  });
});

describe('the crates of the Wholesale Market', () => {
  it('Day 1: one compartment a crate, today\'s delivery ("Today"), the mango\'s green ("Green"), an empty crate "None"', () => {
    const s = buyingOn(4, 1, 1);
    for (const f of FRUITS) {
      const comps = crateComps(s, f, s.market);
      expect(comps.length, f).toBe(1);
      const c = comps[0];
      expect(compWord(s, c, false)).toBe(c.n === 0 ? 'None' : c.green ? 'Green' : 'Today');
    }
  });
  it('a later day, PLAN-148 (nothing stays overnight): every crate is as on Day 1, one compartment, never "Older"', () => {
    for (const seed of [1, 2, 3, 4, 5]) for (const day of [2, 3, 5]) {
      const s = buyingOn(4, seed, day);
      const html = toStaticHtml(DiceCrates({ s, p: s.order[0], market: s.market, onPick: () => undefined }));
      expect(html).not.toMatch(/Older|from an earlier day|dk-comp [a-z]+ old/);
      expect(html).not.toMatch(/dk-crate \S+ split |dk-crate \S+\s+rows /);
      for (const f of FRUITS) {
        const comps = crateComps(s, f, s.market);
        expect(comps.length, `${f} seed ${seed} day ${day}`).toBe(1);
        const c = comps[0];
        expect(compWord(s, c, false)).toBe(c.n === 0 ? 'None' : c.green ? 'Green' : 'Today');
        // what stands in the crate is what the lorry brought this morning, nothing more
        expect(count(s.market, f)).toBe(s.delivery[f] ?? 0);
      }
    }
  });
  it('a later day, the older rule (marketCarry): a crate with dice of two ages splits, the older side says "Older", green mangoes say the day they ripen', () => {
    let split = 0;
    for (const seed of [1, 2, 3, 4, 5]) for (const day of [2, 3]) {
      const s = buyingOn(4, seed, day, CARRY);
      for (const f of FRUITS) {
        const comps = crateComps(s, f, s.market);
        // one compartment for every number the crate's dice show
        expect(comps.filter((c) => c.n > 0).map((c) => c.pos)).toEqual(s.market[f].map((n, pos) => ({ n, pos })).filter((x) => x.n > 0).map((x) => x.pos).sort((a, b) => comps.findIndex((c) => c.pos === a) - comps.findIndex((c) => c.pos === b)));
        if (comps.length < 2) continue;
        split++;
        for (const c of comps) {
          const w = compWord(s, c, true);
          if (c.green) expect(w).toMatch(/^Ripe D\d+$/);
          else expect(w).toBe(c.fresh ? 'Today' : 'Older');
        }
      }
    }
    expect(split).toBeGreaterThan(0);
  });
});

describe('a crate keeps its height whatever it holds (the price tags stay in view)', () => {
  // a day on which one fruit has dice of three ages and another of two (the older rule: dice stay at the market)
  const find = (): GameState => {
    for (let seed = 1; seed < 60; seed++) for (const day of [3, 4, 5]) {
      const s = buyingOn(4, seed, day, CARRY);
      const n = FRUITS.map((f) => crateComps(s, f, s.market).length);
      if (n.some((x) => x > 2) && n.some((x) => x === 2)) return s;
    }
    throw new Error('no such day');
  };
  const s = find();
  const html = toStaticHtml(DiceCrates({ s, p: s.order[0], market: s.market, onPick: () => undefined }));
  const crate = (f: string) => html.slice(html.indexOf(`dk-crate ${f} `), html.indexOf('dk-crate ', html.indexOf(`dk-crate ${f} `) + 9) > 0 ? html.indexOf('dk-crate ', html.indexOf(`dk-crate ${f} `) + 9) : undefined);
  it('two kinds of die stand side by side; three or more are low rows in the same crate, each its own button', () => {
    for (const f of FRUITS) {
      const comps = crateComps(s, f, s.market);
      const own = crate(f);
      expect(/dk-crate \S+ split /.test(own), f).toBe(comps.length === 2);
      expect(/dk-crate \S+\s+rows /.test(own), f).toBe(comps.length > 2);
      for (const c of comps) expect(own).toContain(`data-a="m-${f}-${c.pos}"`);
      expect((own.match(/class="dk-tag"/g) ?? []).length).toBe(comps.length);
    }
  });
});

describe('the awning, the line of the moment and the bar\'s words', () => {
  const s = buyingOn(4, 1, 1);
  const first = s.order[0];
  const other = s.order[1];
  it('the market is shut while the lorry unloads', () => {
    expect(awnPill(s, first, true, false, null, first)).toEqual({ kind: 'soon', text: 'Opening soon' });
    expect(buyLine(s, first, { opening: true, mine: false, now: first, shared: false }).step).toBe('Lorry');
  });
  it('on your turn the awning is quiet until a card is picked, then it names the customer', () => {
    expect(awnPill(s, first, false, true, null, first)).toBeNull();
    const pill = awnPill(s, first, false, true, buyingRow(s)[0], first)!;
    expect(pill.kind).toBe('lit');
    expect(pill.text).toMatch(/^Lit = .+ needs it$/);
    expect(buyLine(s, first, { opening: false, mine: true, now: first, shared: false })).toMatchObject({ step: 'Buy', turn: true, text: 'Your turn' });
    expect(buyLine(s, first, { opening: false, mine: true, now: first, shared: true }).text).toBe(`${s.players[first].name}'s turn`);
  });
  it('on a rival\'s turn it says whose turn it is, and when yours comes', () => {
    expect(awnPill(s, other, false, false, null, first)).toMatchObject({ kind: 'wait' });
    expect(buyLine(s, other, { opening: false, mine: false, now: first, shared: false }).text).toBe(`${s.players[first].name} is buying · you buy next`);
    expect(buyLine(s, s.order[3], { opening: false, mine: false, now: first, shared: false }).text).toContain('you buy 4th');
  });
  it('at the day\'s limit the awning says so', () => {
    let x = s;
    for (let k = 0; k < buyLimit(x.players[first], x.config); k++) {
      const o = FRUITS.flatMap((f) => x.market[f].map((n, pos) => ({ f, pos, n }))).filter((b) => b.n > 0 && canBuy(x, first, b.f, b.pos) === null).sort((a, b) => buyCost(x, first, a.f, a.pos) - buyCost(x, first, b.f, b.pos))[0];
      if (!o) break;
      x = applyAction(x, first, { kind: 'buy', fruit: o.f, pos: o.pos });
    }
    const pl = x.players[first];
    if (pl.boughtToday >= buyLimit(pl, x.config)) expect(awnPill(x, first, false, true, null, first)).toEqual({ kind: 'stop', text: 'Limit reached' });
    expect(buyLine(x, first, { opening: false, mine: true, now: first, shared: false }).text).toContain(`${pl.boughtToday} of ${buyLimit(pl, x.config)} bought`);
  });
  it('the bar says who buys after the stall the table waits for', () => {
    expect(thenBuys(s, s.order[3])).toBe('selling starts after');
    expect(thenBuys(s, s.order[2])).toBe(`then ${s.players[s.order[3]].name} buys · selling starts after`);
    expect(thenBuys(s, s.order[0])).toBe('then 3 more stalls buy · selling starts after');
  });
});

describe('the rival strip shows what was bought in the open, never a rack', () => {
  // two stalls have bought, the third is buying
  let s = buyingOn(4, 2, 2);
  const viewer = 0;
  for (let i = 0; i < 60 && s.phase === 'buy' && s.turn < 2; i++) s = aiStep(s)!;
  it('the strip is in buying order: who is buying, who has bought, who is still to buy', () => {
    expect(s.phase).toBe('buy');
    const now = s.order[s.turn];
    const strip = stripOf(s, viewer, now);
    const rivals = s.order.filter((p) => p !== viewer);
    expect([...strip.done, ...(strip.live === null ? [] : [strip.live]), ...strip.next]).toEqual(rivals);
    expect(strip.live).toBe(now === viewer ? null : now);
  });
  it('the strip has a name and the keyboard reaches it; the banner keeps "is buying" apart from the name it may cut', () => {
    // (the strip redraws itself as cash is counted: it is read here as written)
    const src = readFileSync('src/ui/diceBuy.tsx', 'utf8');
    expect(src).toMatch(/class="dz-run" role="group" tabIndex=\{0\} aria-label="[^"]+"/);
    expect(src).toContain('<b>{s.players[live].name}</b><em>is buying:</em>');
    const sheet = readFileSync('src/ui/diceBuy.css', 'utf8');
    expect(sheet).toMatch(/\.dz-live > \* \{ flex: none; \}/);
    expect(sheet).toMatch(/\.dz-live > b \{ flex: 0 1 auto; \}/);
  });
  it('a stall\'s marks are one for each die it bought today, from the view every player is sent', () => {
    const seen = publicView(s, viewer);
    for (const p of s.order) {
      const picks = picksOf(seen, p);
      expect(picks.length, `seat ${p}`).toBe(s.players[p].boughtToday);
      // the same from the full state: nothing the strip shows needs a hidden rack
      expect(picks).toEqual(picksOf(s, p));
      for (const x of picks) expect(FRUIT[x.f]).toBeTruthy();
    }
  });
  it('once buying is over the strip has nothing to show', () => {
    let x = s;
    for (let i = 0; i < 200 && x.phase === 'buy'; i++) x = aiStep(x)!;
    expect(x.phase).not.toBe('buy');
    for (const p of x.order) expect(picksOf(x, p)).toEqual([]);
  });
});

describe('the coach names the screens as they are now', () => {
  it('buying is by a crate\'s price tag, and the stalls are behind the cash button', () => {
    expect(DICE_TIPS.find((t) => t.id === 'dice-buy')!.text).toContain('price tag');
    expect(DICE_TIPS.find((t) => t.id === 'dice-buy')!.text).not.toMatch(/Tap a die to buy/);
    expect(DICE_TIPS.find((t) => t.id === 'dice-bought')!.text).toContain('list of stalls');
    // the standard game's cash is not a button: its tip does not say so
    expect(TIPS.find((t) => t.id === 'bought')!.text).not.toContain('stalls');
  });
});

describe('a screen the buying page does not fit', () => {
  const sheet = readFileSync('src/ui/diceBuy.css', 'utf8');
  it('"price tags below" stands where it covers no price tag in view', () => {
    // no tag in its band: the whole pill, in the middle of the market
    expect(belowSpot([], 0, 360)).toEqual({ x: 180, form: 'full' });
    // tags at the right of every crate (a crate of rows): the widest free stretch takes a shorter pill or the arrow
    const rows: [number, number][] = [[55, 88], [143, 176], [231, 264], [319, 352]];
    const spot = belowSpot(rows, 0, 360);
    expect(spot.form).toBe('arrow');
    for (const [l, r] of rows) expect(spot.x + 22 <= l || spot.x - 22 >= r, `${spot.x} against ${l}..${r}`).toBe(true);
    // one crate's tags only: the pill moves beside them, whole
    const one = belowSpot([[300, 352]], 0, 360);
    expect(one.form).toBe('full');
    expect(one.x + 95).toBeLessThanOrEqual(300);
    expect(belowSpot([[120, 240]], 0, 360).form).toBe('short');
    // tags all the way across: nothing better than the middle
    expect(belowSpot([[0, 88], [90, 178], [180, 268], [270, 360]], 0, 360)).toEqual({ x: 180, form: 'full' });
  });
  it('the cash left keeps its figure where the rack\'s heading has no room: the words wrap out of sight first', () => {
    expect(sheet).toMatch(/\.dz-left \{[^}]*flex-flow: row-reverse wrap[^}]*overflow: hidden/);
    expect(sheet).toMatch(/\.dz-rackhd \{[^}]*flex: 0 1 auto[^}]*overflow: hidden/);
    expect(readFileSync('src/ui/diceBuy.tsx', 'utf8')).toMatch(/class="dz-left"[^>]*aria-label=\{`Cash left: \$\$\{cash\}`\}><b>/);
  });
  it('a crate of four kinds of die keeps rows of 44px, and the lorry\'s screen gives the buying order its room', () => {
    expect(sheet).toMatch(/\.dk-crate\.rows > \.dk-comps \{[^}]*grid-auto-rows: minmax\(44px, 1fr\)/);
    expect(sheet).toMatch(/:has\(\.dk-crate\.c4\) \.dz-cust > \.dp-row \{ --dp-art:/);
    // PLAN-162: the bands' room under the cards stays while the lorry unloads (the screen keeps its size); the order's
    // own frame still stands tighter then
    expect(sheet).not.toMatch(/\.dice-table\.dz-opening \.dz-cust \.dp-zone \{ display: none; \}/);
    expect(sheet).toMatch(/@media \(max-height: 899px\) \{[^@]*\.dice-table\.dz-opening \.dz-order \{ padding: 5px 6px 6px; \}/);
  });
  it('a card your rack fills says so in words that fit its band', () => {
    expect(bandOf(null, { cost: 0, need: 0, short: 0, pays: 9, fruits: [] })!.top.length).toBeLessThanOrEqual(12);
  });
});
