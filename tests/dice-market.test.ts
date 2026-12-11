// PLAN-137, Dice Market (trial): a set-up switch of games against the computers. Fruit pieces are dice (a piece at
// shelf position p shows p + 1, the days it has left); a customer buys their whole card from one stall or nothing and
// pays the card's own prices; nobody sets a price; the lorry takes unsold fruit away every night.
import { describe, expect, it } from 'vitest';
import { aiStep, autoplay } from '../src/engine/ai';
import { CUSTOMER_CARDS, EVENT_CARDS } from '../src/engine/data';
import {
  DICE_EVENTS, DICE_NO_FAVOURS, DICE_START_CASH, activePlayer, beginBuying, dieAt, diceOn, finishReveal, newGame, openStall, publicView,
  type GameConfig, type GameState,
} from '../src/engine/game';
import { rushLine } from '../src/engine/story';
import { gemSides, rackPieces, rackWords } from '../src/ui/gem';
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
    it(`${n} computers finish a game with no price step, and every card is bought whole or not at all`, () => {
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
            // one stall, every line in full, at the card's price
            for (const l of lines) {
              const o = l.offers.find((x) => x.sold > 0);
              expect(o?.sold).toBe(l.want);
              expect(o?.price).toBe(l.max);
            }
          }
          // a stall's takings are the cards it filled (and, on some event days, a leftover piece sold to a passer-by)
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
  /** Day 1 at the stalls with two stalls, one customer wanting one apple, and the shelves given. */
  function atStalls(apples: [number, number], want = 1): GameState {
    let s = newGame(config(2, 3));
    for (let i = 0; i < 200 && s.phase !== 'stall'; i++) s = s.phase === 'morning' ? beginBuying(s) : aiStep(s)!;
    s = structuredClone(s);
    const card = CUSTOMER_CARDS.find((c) => c.wants.length === 1 && c.wants[0].fruit === 'apple')!;
    s.secondMarket = [];
    s.firstMarket = [{ id: 900, name: card.name, wants: [{ fruit: 'apple', qty: want, max: 5 }], original: [{ fruit: 'apple', qty: want, max: 5 }], pref: 'bargain' }];
    s.event = null;
    s.players.forEach((p, i) => {
      for (const f of Object.keys(p.stock) as (keyof typeof p.stock)[]) p.stock[f] = p.stock[f].map(() => 0);
      p.stock.apple[apples[i]] = want;
      p.cash = 10;
    });
    s.stalls = s.players.map(() => null);
    s.crates = s.players.map(() => null);
    return s;
  }
  const open = (s: GameState): GameState => {
    for (let i = 0; i < 2; i++) {
      const p = activePlayer(s);
      s = openStall(s, p, { apple: s.players[p].stock.apple.reduce((a, n) => a + n, 0) });
    }
    return s;
  };

  it('the fresher dice win, and the card pays its own price', () => {
    const s = open(atStalls([2, 4]));
    expect(s.phase).toBe('reveal');
    expect(s.players.map((p) => p.cash)).toEqual([10, 15]);
    const line = s.results!.lines[0];
    expect(line.offers.find((o) => o.player === 1)).toMatchObject({ sold: 1, price: 5, whole: true });
    expect(line.offers.find((o) => o.player === 0)).toMatchObject({ sold: 0, whole: true });
    expect(rushLine(s, line).headline).toContain('whole card');
  });
  it('equal dice: the stall that bought first wins', () => {
    const s0 = atStalls([3, 3]);
    const s = open(s0);
    const first = s0.order[0];
    expect(s.players[first].cash).toBe(15);
    expect(s.players[1 - first].cash).toBe(10);
  });
  it('a stall that cannot fill the whole card sells nothing', () => {
    const s0 = atStalls([3, 3], 2);
    s0.players[0].stock.apple[3] = 1; // one apple short
    const s = open(s0);
    expect(s.players.map((p) => p.cash)).toEqual([10, 20]);
    expect(s.results!.lines[0].offers.find((o) => o.player === 0)).toMatchObject({ sold: 0 });
  });
  it('nobody can fill it: nobody is paid', () => {
    const s0 = atStalls([3, 3], 2);
    s0.players.forEach((p) => { p.stock.apple[3] = 1; });
    const s = open(s0);
    expect(s.players.map((p) => p.cash)).toEqual([10, 10]);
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
  it('every shelf is public in a Dice Market; a crate stays shut until the bell; the standard game still hides shelves', () => {
    const at = (c: GameConfig): GameState => {
      let s = newGame(c);
      for (let i = 0; i < 300 && !(s.phase === 'stall' && s.stalls.some((x) => x !== null)); i++) s = s.phase === 'morning' ? beginBuying(s) : aiStep(s)!;
      return s;
    };
    const dice = at(config(3, 8));
    const opened = dice.stalls.findIndex((x) => x !== null);
    const seat = (opened + 1) % 3;
    const seen = publicView(dice, seat);
    dice.players.forEach((pl, i) => expect(seen.players[i].stock).toEqual(pl.stock));
    expect(dice.players.some((pl, i) => i !== seat && Object.values(pl.stock).some((t) => t.some((n) => n > 0)))).toBe(true);
    expect(seen.crates?.[opened] ?? {}).toEqual({});
    const std = at(config(3, 8, { dice: undefined }));
    const hidden = publicView(std, 0);
    expect(hidden.players.slice(1).every((pl) => Object.values(pl.stock).every((t) => t.every((n) => n === 0)))).toBe(true);
  });
});
