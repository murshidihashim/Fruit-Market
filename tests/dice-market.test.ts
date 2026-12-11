// PLAN-137, Dice Market (trial): a set-up switch of games against the computers. Fruit pieces are dice (a piece at
// shelf position p shows p + 1, the days it has left); a customer buys from one stall only, the one whose offer pays the most at
// the card's own prices, and an offer need not fill the card (PLAN-143); nobody sets a price; each stall chooses in secret which dice are on sale today and which
// stay on its rack (PLAN-140; PLAN-139 had put every ripe piece out by itself); the lorry takes unsold fruit away every night.
import { describe, expect, it } from 'vitest';
import { aiStep, autoplay, dicePlanCrate } from '../src/engine/ai';
import { CUSTOMER_CARDS, EVENT_CARDS } from '../src/engine/data';
import {
  buyLimit, DICE_EVENTS, DICE_NO_FAVOURS, DICE_START_CASH, activePlayer, beginBuying, dieAt, diceOn, endBuyTurn, finishReveal, newGame, openStall, publicView,
  type Crate,
  type GameConfig, type GameState,
} from '../src/engine/game';
import { rushLine } from '../src/engine/story';
import { gemSides, rackPieces, rackWords } from '../src/ui/gem';
import { startingCrate } from '../src/ui/panel';
import { diceStallWord, diceTonight, ownWord, trayDice } from '../src/ui/table';
import { finishGame } from '../src/ui/progress';
import { DICE_DAYS, localGame } from '../src/ui/Setup';

const config = (n: number, seed: number, over: Partial<GameConfig> = {}): GameConfig => ({
  players: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, kind: 'ai' as const, level: (['normal', 'hard', 'easy'] as const)[i % 3], avatar: 'a' })),
  days: 7, unripe: true, upgrades: false, events: true, marketDays: false, core: true, street: false, pulse: false, seed, dice: true, ...over,
});

/** Plays a game to its end with the computers, noting every phase it passes through. */
function play(c: GameConfig): { end: GameState; phases: Set<string>; mornings: GameState[] } {
  let s = newGame(c);
  const phases = new Set<string>();
  const mornings: GameState[] = [];
  for (let i = 0; i < 5000 && s.phase !== 'over'; i++) {
    phases.add(s.phase);
    if (s.phase === 'morning') { mornings.push(s); s = beginBuying(s); }
    else if (s.phase === 'reveal') s = finishReveal(s);
    else { const n = aiStep(s); if (!n) throw new Error(`stuck in ${s.phase}`); s = n; }
  }
  return { end: s, phases, mornings };
}

describe('Dice Market: the mode is a switch, and the game without it is unchanged', () => {
  it('is off unless the set-up says so', () => {
    expect(diceOn(config(3, 1, { dice: undefined }))).toBe(false);
    expect(diceOn(config(3, 1, { dice: false }))).toBe(false);
    expect(diceOn(config(3, 1))).toBe(true);
  });
  it('plays the same game with the switch absent and with it off', () => {
    const a = autoplay(newGame(config(4, 77, { dice: undefined, core: false, upgrades: true, marketDays: true })));
    const b = autoplay(newGame(config(4, 77, { dice: false, core: false, upgrades: true, marketDays: true })));
    expect(b.players.map((p) => p.cash)).toEqual(a.players.map((p) => p.cash));
    expect(b.history).toEqual(a.history);
  });
  it('a die shows its shelf position plus one', () => {
    expect([0, 1, 2, 5].map(dieAt)).toEqual([1, 2, 3, 6]);
  });
});

describe('Dice Market: set-up', () => {
  it('starts each stall with its own cash and trims the decks', () => {
    const s = newGame(config(4, 5, { core: false, upgrades: true }));
    expect(DICE_START_CASH).toBe(15);
    expect(newGame(config(4, 5)).players.map((p) => p.cash)).toEqual([15, 15, 15, 15]);
    expect(s.eventDeck.every((i) => DICE_EVENTS.includes(EVENT_CARDS[i].id))).toBe(true);
    expect(s.favourDeck.some((f) => DICE_NO_FAVOURS.includes(f))).toBe(false);
  });
  it('the set-up screen makes a seven-day game against the computers with the two switches', () => {
    const me = { name: 'You', avatar: 'rosa' };
    const seats = [{ kind: 'ai' as const, level: 'normal' as const, name: '' }];
    const base = localGame(me, seats, ['kiki'], [''], 10, 9);
    expect(base.dice).toBeUndefined();
    const plain = localGame(me, seats, ['kiki'], [''], 10, 9, { perks: false, upgrades: false });
    expect(plain).toMatchObject({ dice: true, days: DICE_DAYS, core: true, upgrades: false, marketDays: false, events: true });
    const full = localGame(me, seats, ['kiki'], [''], 10, 9, { perks: true, upgrades: true });
    expect(full).toMatchObject({ dice: true, core: false, upgrades: true });
  });
});

describe('Dice Market: a whole game', () => {
  for (const n of [2, 3, 4, 6]) {
    it(`${n} computers finish a game with no price step, and every card is sold by one stall at most`, () => {
      for (const seed of [11, 12, 13]) {
        const { end, phases, mornings } = play(config(n, seed));
        expect(end.phase).toBe('over');
        expect(phases.has('bid')).toBe(false);
        expect(phases.has('tie')).toBe(false);
        expect(phases.has('order')).toBe(false);
        // every customer of the day is face up to every stall
        for (const m of mornings) for (const c of m.queue.filter((x) => x.walkIn)) expect(c.seenBy).toEqual(m.players.map((_, i) => i));
        let served = 0;
        for (const d of end.history ?? []) {
          const byCustomer = new Map<number, typeof d.lines>();
          for (const l of d.lines) byCustomer.set(l.customerId, [...(byCustomer.get(l.customerId) ?? []), l]);
          for (const lines of byCustomer.values()) {
            const sellers = new Set(lines.flatMap((l) => l.offers.filter((o) => o.sold > 0).map((o) => o.player)));
            expect(sellers.size).toBeLessThanOrEqual(1);
            if (sellers.size === 0) continue;
            served++;
            // one stall, at the card's price, never more than the card asks; no other stall's offer paid more (PLAN-143)
            const seller = [...sellers][0];
            for (const l of lines) {
              const o = l.offers.find((x) => x.player === seller);
              if (!o) continue;
              expect(o.sold).toBe(o.qty);
              expect(o.sold).toBeLessThanOrEqual(l.want);
              expect(o.price).toBe(l.max);
            }
            const paid = lines.reduce((a, l) => a + l.offers.filter((o) => o.player === seller).reduce((x, o) => x + o.sold * o.price, 0), 0);
            for (const l of lines) for (const o of l.offers) {
              if (o.player === seller) expect(o.worth).toBe(paid);
              else expect(o.worth ?? 0).toBeLessThanOrEqual(paid);
            }
          }
          // a stall's takings are the cards it won (and, on some event days, a leftover piece sold to a passer-by)
          d.income.forEach((inc, p) => expect(inc).toBeGreaterThanOrEqual(d.lines.reduce((a, l) => a + l.offers.filter((o) => o.player === p).reduce((x, o) => x + o.sold * o.price, 0), 0)));
        }
        expect(served).toBeGreaterThan(0);
      }
    });
  }
  it('finishes with perks, favour cards and upgrades switched on', () => {
    for (const seed of [21, 22, 23, 24]) {
      const { end, phases } = play(config(4, seed, { core: false, upgrades: true }));
      expect(end.phase).toBe('over');
      expect(phases.has('bid')).toBe(false);
      expect(end.players.every((p) => !p.upgrades.includes('orderbook') && !p.favours.some((f) => DICE_NO_FAVOURS.includes(f)))).toBe(true);
    }
  });
  it('the same seed gives the same game', () => {
    const a = play(config(4, 31)).end;
    const b = play(config(4, 31)).end;
    expect(b.players.map((p) => p.cash)).toEqual(a.players.map((p) => p.cash));
  });
});

describe('Dice Market: who fills a card', () => {
  /** Day 1 while stalls buy, with two stalls, one customer wanting apples, and the racks given. */
  function buying(apples: [number, number], want = 1): GameState {
    let s = newGame(config(2, 3));
    for (let i = 0; i < 200 && s.phase !== 'buy'; i++) s = s.phase === 'morning' ? beginBuying(s) : aiStep(s)!;
    s = structuredClone(s);
    const card = CUSTOMER_CARDS.find((c) => c.wants.length === 1 && c.wants[0].fruit === 'apple')!;
    s.forecast = { id: 900, name: card.name, wants: [{ fruit: 'apple', qty: want, max: 5 }], original: [{ fruit: 'apple', qty: want, max: 5 }], pref: 'bargain' };
    s.queue = [];
    s.event = null;
    s.players.forEach((p, i) => {
      for (const f of Object.keys(p.stock) as (keyof typeof p.stock)[]) p.stock[f] = p.stock[f].map(() => 0);
      p.stock.apple[apples[i]] = want;
      p.cash = 10;
    });
    return s;
  }
  const atStalls = buying;
  /** Every stall is done buying and puts every apple it owns on sale; `crates` gives a stall's own choice instead. */
  const open = (s: GameState, crates: Record<number, Crate> = {}): GameState => {
    for (let i = 0; i < 2 && s.phase === 'buy'; i++) s = endBuyTurn(s, activePlayer(s));
    for (let i = 0; i < 2 && s.phase === 'stall'; i++) {
      const p = activePlayer(s);
      const c = crates[p] ?? { apple: [...s.players[p].stock.apple] };
      s = openStall(s, p, { apple: (c.apple ?? []).reduce((a, n) => a + n, 0) }, c);
    }
    return s;
  };

  it('equal offers: the fresher dice win, and the card pays its own price', () => {
    const s = open(atStalls([2, 4]));
    expect(s.phase).toBe('reveal');
    expect(s.players.map((p) => p.cash)).toEqual([10, 15]);
    const line = s.results!.lines[0];
    expect(line.offers.find((o) => o.player === 1)).toMatchObject({ sold: 1, price: 5, whole: true, worth: 5 });
    expect(line.offers.find((o) => o.player === 0)).toMatchObject({ sold: 0, whole: true, worth: 5 });
    expect(rushLine(s, line).headline).toContain('won');
    expect(rushLine(s, line).detail).toContain('fresher dice');
  });
  it('equal offers, equal dice: the stall that bought first wins', () => {
    const s0 = atStalls([3, 3]);
    const s = open(s0);
    const first = s0.order[0];
    expect(s.players[first].cash).toBe(15);
    expect(s.players[1 - first].cash).toBe(10);
  });
  it('a stall need not fill the card: with no rival it sells what it has (PLAN-143)', () => {
    const s0 = atStalls([3, 3], 2);
    s0.players[0].stock.apple[3] = 1; // one apple of the two wanted
    s0.players[1].stock.apple[3] = 0;
    const s = open(s0);
    expect(s.players.map((p) => p.cash)).toEqual([15, 10]);
    const line = s.results!.lines[0];
    expect(line.offers.find((o) => o.player === 0)).toMatchObject({ sold: 1, qty: 1, worth: 5 });
    expect(line.offers.find((o) => o.player === 0)?.whole).toBeUndefined();
    expect(rushLine(s, line)).toMatchObject({ headline: expect.stringContaining('served'), detail: expect.stringContaining('had 1 of the 2 apples') });
    expect(s.players[0].stock.apple[3]).toBe(0);
    // the customer did not get everything: no favour card, and they are not among the day's happy customers
    expect(s.results!.happy).toEqual([]);
    expect(s.results!.favours).toEqual([]);
  });
  it('the card goes to the stall it pays the most, and only to that stall (PLAN-143)', () => {
    const s0 = atStalls([3, 3], 2);
    s0.players[0].stock.apple[3] = 1; // one fresh-ish apple: $5
    s0.players[1].stock.apple[3] = 0;
    s0.players[1].stock.apple[0] = 2; // two old apples: $10
    const s = open(s0);
    expect(s.players.map((p) => p.cash)).toEqual([10, 20]);
    const line = s.results!.lines[0];
    expect(line.offers.find((o) => o.player === 1)).toMatchObject({ sold: 2, worth: 10, whole: true });
    expect(line.offers.find((o) => o.player === 0)).toMatchObject({ sold: 0, worth: 5 });
    expect(rushLine(s, line).tags).toEqual(['SOLD ×2', 'beaten to it']);
    expect(rushLine(s, line).detail).toContain('$10');
  });
  it('money is counted over the whole card: a stall with one dear fruit beats a stall with one cheap fruit', () => {
    const s0 = atStalls([3, 3]);
    s0.forecast!.wants = [{ fruit: 'apple', qty: 1, max: 5 }, { fruit: 'mango', qty: 1, max: 8 }];
    s0.forecast!.original = structuredClone(s0.forecast!.wants);
    s0.players[1].stock.apple[3] = 0;
    s0.players[1].stock.mango[1] = 1;
    const s = open(s0, { 0: { apple: [...s0.players[0].stock.apple] }, 1: { mango: [...s0.players[1].stock.mango] } });
    expect(s.players.map((p) => p.cash)).toEqual([10, 18]);
    const [apples, mangoes] = s.results!.lines;
    // the apple seller was in the running for the card and lost it: its apple stays, and nobody sold the customer apples
    expect(apples.offers.map((o) => o.sold)).toEqual([0]);
    // the card's first line says who won it and why; this line sold nothing, and says so
    expect(rushLine(s, apples).headline).toContain("won");
    expect(rushLine(s, apples).detail).toContain('$8');
    expect(rushLine(s, apples).detail).toContain('no apples; no other stall sells to this customer');
    expect(rushLine(s, mangoes).headline).toMatch(/sold .+ 1 mango\.$/);
    expect(mangoes.offers.find((o) => o.player === 1)).toMatchObject({ sold: 1, worth: 8 });
    expect(s.players[0].stock.apple[3]).toBe(1);
  });
  it('a day saved before PLAN-143 still reads: its lines have no offer worth, and `whole` says who was in the running', () => {
    const s = open(atStalls([2, 4]));
    const line = structuredClone(s.results!.lines[0]);
    for (const o of line.offers) delete o.worth;
    const old = { ...s, results: { ...s.results!, lines: [line] } };
    expect(rushLine(old, line).tags).toEqual(['SOLD', 'beaten to it']);
    expect(rushLine(old, line).detail).toBe('The fresher dice win, then the earlier buyer.');
  });
  it('nobody has a die the customer takes: nobody is paid', () => {
    const s0 = atStalls([3, 3], 2);
    s0.forecast!.pref = 'premium'; // dice showing 3 or more
    s0.players.forEach((p) => { p.stock.apple[3] = 0; p.stock.apple[0] = 1; });
    const s = open(s0);
    expect(s.players.map((p) => p.cash)).toEqual([10, 10]);
    expect(s.results!.lines[0].offers.every((o) => o.tooOld && o.worth === undefined)).toBe(true);
  });
});

describe('Dice Market: a trial game is not counted', () => {
  it('adds no game, no best cash and no stamps to the stall\'s records', () => {
    const mem = new Map<string, string>();
    (globalThis as { localStorage?: unknown }).localStorage = {
      getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => mem.set(k, v), removeItem: (k: string) => mem.delete(k),
    };
    const end = play(config(3, 41)).end;
    const best = end.players.reduce((a, p, i) => (p.cash > end.players[a].cash ? i : a), 0);
    const sum = finishGame(end, best);
    expect(sum).not.toBeNull();
    expect(sum!.earned).toBe(0);
    expect(sum!.tiers).toEqual([]);
    expect(sum!.lines).toEqual([]);
    const stats = JSON.parse([...mem.entries()].find(([k]) => k.includes('stats'))?.[1] ?? '{"played":0}') as { played: number };
    expect(stats.played ?? 0).toBe(0);
  });
});

describe('Dice Market: gemstone pieces on racks, open to the table (PLAN-138)', () => {
  it('a piece has one side for each day of its fruit', () => {
    expect((['blueberry', 'watermelon', 'mango', 'apple'] as const).map(gemSides)).toEqual([3, 4, 5, 6]);
  });
  it('a rack holds every piece of a shelf, by fruit, the freshest first', () => {
    const s = newGame(config(2, 3));
    const stock = structuredClone(s.players[0].stock);
    for (const f of Object.keys(stock) as (keyof typeof stock)[]) stock[f] = stock[f].map(() => 0);
    stock.apple[5] = 1; stock.apple[1] = 2; stock.blueberry[2] = 1;
    expect(rackPieces(stock)).toEqual([{ f: 'blueberry', pos: 2 }, { f: 'apple', pos: 5 }, { f: 'apple', pos: 1 }, { f: 'apple', pos: 1 }]);
    expect(rackWords(stock)).toBe('1 blueberry showing 3, 1 apple showing 6, 2 apples showing 2');
  });
  it('every shelf is public in a Dice Market; the standard game still hides shelves', () => {
    const owns = (s: GameState, p: number) => Object.values(s.players[p].stock).some((t) => t.some((n) => n > 0));
    // while stalls buy, once a stall has bought something
    const at = (c: GameConfig): GameState => {
      let s = newGame(c);
      for (let i = 0; i < 300 && !(s.phase === 'buy' && s.players.some((_, p) => owns(s, p))); i++) s = s.phase === 'morning' ? beginBuying(s) : s.phase === 'reveal' ? finishReveal(s) : aiStep(s)!;
      return s;
    };
    const dice = at(config(3, 8));
    const seat = dice.players.findIndex((_, p) => !owns(dice, p));
    const seen = publicView(dice, Math.max(0, seat));
    dice.players.forEach((pl, i) => expect(seen.players[i].stock).toEqual(pl.stock));
    expect(dice.players.some((_, i) => i !== Math.max(0, seat) && owns(dice, i))).toBe(true);
    const std = at(config(3, 8, { dice: undefined }));
    const stdSeat = Math.max(0, std.players.findIndex((_, p) => !owns(std, p)));
    expect(std.players.some((_, i) => i !== stdSeat && owns(std, i))).toBe(true);
    const hidden = publicView(std, stdSeat);
    expect(hidden.players.filter((_, i) => i !== stdSeat).every((pl) => Object.values(pl.stock).every((t) => t.every((n) => n === 0)))).toBe(true);
  });
});

describe('Dice Market: a stall chooses what is on sale today (PLAN-140)', () => {
  /** Day 1 while stalls buy: two stalls, one Bargain customer for one apple at $5, the racks given (apple positions). */
  function buying(racks: [number[], number[]]): GameState {
    let s = newGame(config(2, 3));
    for (let i = 0; i < 200 && s.phase !== 'buy'; i++) s = s.phase === 'morning' ? beginBuying(s) : aiStep(s)!;
    s = structuredClone(s);
    const card = CUSTOMER_CARDS.find((c) => c.wants.length === 1 && c.wants[0].fruit === 'apple')!;
    s.forecast = { id: 900, name: card.name, wants: [{ fruit: 'apple', qty: 1, max: 5 }], original: [{ fruit: 'apple', qty: 1, max: 5 }], pref: 'bargain' };
    s.queue = [];
    s.event = null;
    s.players.forEach((p, i) => {
      for (const f of Object.keys(p.stock) as (keyof typeof p.stock)[]) p.stock[f] = p.stock[f].map(() => 0);
      for (const pos of racks[i]) p.stock.apple[pos]++;
      p.cash = 10;
    });
    return s;
  }
  const apples = (...at: number[]): Crate => { const t = [0, 0, 0, 0, 0, 0]; for (const i of at) t[i]++; return { apple: t }; };
  const toStalls = (s: GameState): GameState => { for (let i = 0; i < 2 && s.phase === 'buy'; i++) s = endBuyTurn(s, activePlayer(s)); return s; };
  const openAll = (s: GameState, crates: [Crate, Crate]): GameState => {
    s = toStalls(s);
    for (let i = 0; i < 2 && s.phase === 'stall'; i++) {
      const p = activePlayer(s);
      s = openStall(s, p, { apple: (crates[p].apple ?? []).reduce((a, n) => a + n, 0) }, crates[p]);
    }
    return s;
  };

  it('after buying, each stall takes a stocking turn; there is still no price step', () => {
    const s = toStalls(buying([[2], [4]]));
    expect(s.phase).toBe('stall');
    expect(s.stalls).toEqual([null, null]);
  });
  it('a die kept back is not sold: it stays on the rack and shows one less tomorrow', () => {
    // stall 1 has the fresher apple but keeps it; stall 0 sells
    let s = openAll(buying([[2], [4]]), [apples(2), {}]);
    expect(s.phase).toBe('reveal');
    expect(s.players.map((p) => p.cash)).toEqual([15, 10]);
    expect(s.players[1].stock.apple[4]).toBe(1);
    for (let i = 0; i < 400 && s.day === 1 && s.phase !== 'over'; i++) s = s.phase === 'reveal' ? finishReveal(s) : aiStep(s)!;
    expect(s.day).toBe(2);
    expect(s.players[1].stock.apple[4]).toBe(0);
    expect(s.players[1].stock.apple[3]).toBe(1);
  });
  it('which dice go out matters: an old die on sale goes first and loses to a fresher one; kept back, the fresh die wins', () => {
    // stall 0 owns an apple showing 2 and one showing 5; stall 1 one showing 4
    const both = openAll(buying([[1, 4], [3]]), [apples(1, 4), apples(3)]);
    expect(both.players.map((p) => p.cash)).toEqual([10, 15]);
    const freshOnly = openAll(buying([[1, 4], [3]]), [apples(4), apples(3)]);
    expect(freshOnly.players.map((p) => p.cash)).toEqual([15, 10]);
    expect(freshOnly.players[0].stock.apple[1]).toBe(1);
  });
  it('the choice is secret until the bell: a rival sees the rack, not what is on sale', () => {
    let s = toStalls(buying([[1, 4], [3]]));
    const first = activePlayer(s);
    s = openStall(s, first, { apple: 1 }, first === 0 ? apples(4) : apples(3));
    expect(s.phase).toBe('stall');
    const seen = publicView(s, 1 - first);
    expect(seen.players[first].stock).toEqual(s.players[first].stock);
    expect(seen.crates?.[first] ?? {}).toEqual({});
  });
  it('the screen starts with every ripe die on sale, green mangoes left out', () => {
    const s = toStalls(buying([[1, 4], [3]]));
    s.players[0].stock.mango = [1, 0, 0, 2, 1];
    expect(startingCrate(s, 0)).toMatchObject({ apple: [0, 1, 0, 0, 1, 0], mango: [1, 0, 0, 0, 0] });
    const std = { ...s, config: { ...s.config, dice: undefined } };
    expect(Object.values(startingCrate(std, 0)).every((t) => (t ?? []).every((n) => n === 0))).toBe(true);
  });
  it('a computer puts out only dice it owns', () => {
    for (const seed of [21, 22, 23]) {
      let s = newGame(config(3, seed));
      for (let i = 0; i < 400 && s.phase !== 'stall'; i++) s = s.phase === 'morning' ? beginBuying(s) : s.phase === 'reveal' ? finishReveal(s) : aiStep(s)!;
      if (s.phase !== 'stall') continue;
      const p = activePlayer(s);
      const plan = dicePlanCrate(s, p);
      for (const [f, t] of Object.entries(plan.crate)) t.forEach((n, i) => expect(n).toBeLessThanOrEqual(s.players[p].stock[f as keyof typeof plan.crate][i]));
    }
  });
});

describe('Dice Market: the table for the mode (PLAN-141)', () => {
  it('a tray draws up to six dice one by one, and says how many more there are', () => {
    expect(trayDice(3, 0)).toEqual({ here: 3, due: 0, more: 0 });
    expect(trayDice(6, 0)).toEqual({ here: 6, due: 0, more: 0 });
    expect(trayDice(10, 0)).toEqual({ here: 5, due: 0, more: 5 });
    // dice still on the lorry are drawn after the ones in the tray
    expect(trayDice(2, 3)).toEqual({ here: 2, due: 3, more: 0 });
    expect(trayDice(0, 9)).toEqual({ here: 0, due: 5, more: 4 });
    expect(trayDice(0, 0)).toEqual({ here: 0, due: 0, more: 0 });
  });
  it('a stall\'s row says where it is in the day: buying, then choosing, then how many dice are out', () => {
    let s = newGame(config(3, 14));
    for (let i = 0; i < 50 && s.phase !== 'buy'; i++) s = s.phase === 'morning' ? beginBuying(s) : aiStep(s)!;
    const [a, b, c] = s.order;
    expect([a, b, c].map((p) => diceStallWord(s, p, 0))).toEqual(['buying', 'waiting', 'waiting']);
    s = aiStepsUntil(s, (x) => x.phase !== 'buy' || x.turn === 1);
    if (s.phase === 'buy') expect([a, b, c].map((p) => diceStallWord(s, p, 0))).toEqual(['done', 'buying', 'waiting']);
    s = aiStepsUntil(s, (x) => x.phase === 'stall' || x.phase === 'reveal');
    if (s.phase === 'stall') {
      const words = s.players.map((_, p) => diceStallWord(s, p, 0));
      s.players.forEach((_, p) => expect(words[p]).toBe(s.stalls[p] ? 'ready' : 'choosing'));
    }
    s = aiStepsUntil(s, (x) => x.phase === 'reveal');
    s.players.forEach((_, p) => expect(diceStallWord(s, p, 0)).toMatch(/^(\d+ out|none out)$/));
  });
  // PLAN-142: your own row carries no rack (your shelf is drawn large under the list)
  it('your own row says how far your buying is on your turn, and where your dice are the rest of the day', () => {
    let s = newGame(config(3, 14));
    for (let i = 0; i < 50 && s.phase !== 'buy'; i++) s = s.phase === 'morning' ? beginBuying(s) : aiStep(s)!;
    const [first, second] = s.order;
    expect(ownWord(s, first)).toBe(`bought 0 of ${buyLimit(s.players[first])}`);
    expect(ownWord(s, second)).toBe('your dice are below');
    s = aiStepsUntil(s, (x) => x.phase === 'stall' || x.phase === 'reveal');
    s.players.forEach((_, p) => expect(ownWord(s, p)).toBe('your dice are below'));
  });
  it('the line beside "Your shelf" says what the night does to a die; an event\'s or a Shade Cloth\'s line is kept', () => {
    expect(diceTonight('After tonight')).toBe('Every die drops 1 tonight');
    expect(diceTonight("After tonight's Heatwave")).toBe("After tonight's Heatwave");
    expect(diceTonight("After tonight's Heatwave · Shade Cloth on mangoes")).toBe('Shade Cloth on mangoes');
  });
});

/** Lets the computers play on until `stop` holds (or nothing more can be done). */
function aiStepsUntil(s: GameState, stop: (s: GameState) => boolean): GameState {
  for (let i = 0; i < 400 && !stop(s); i++) {
    const n = s.phase === 'morning' ? beginBuying(s) : aiStep(s);
    if (!n) break;
    s = n;
  }
  return s;
}
