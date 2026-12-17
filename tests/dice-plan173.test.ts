// PLAN-173: the Dice Market's deck of 40 event cards. Six for each fruit and sixteen for the whole market; the first 20
// kept (eleven revised for the mode), 20 new, all made of the effects the first 20 already use. The standard game keeps
// its 20; DICE_BEFORE_173 gives the mode its 20 back.
import { describe, expect, it } from 'vitest';
import { ALL_EVENT_CARDS, DICE_EVENT_CARDS, EVENT_CARDS, FARMER_CARDS, FRUITS, type EventCard, type FruitId } from '../src/engine/data';
import { aiStep } from '../src/engine/ai';
import {
  DICE_BEFORE_173, DICE_EVENT_REVISIONS, DICE_RULES, beginBuying, diceEvent, eventWalkIns, farmerCards, finishReveal, lorryLoadOf, newGame,
  type GameConfig, type GameState,
} from '../src/engine/game';

const config = (n: number, seed = 1, dice = true, diceRules?: GameConfig['diceRules']): GameConfig => ({
  players: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, kind: 'ai' as const, level: 'normal' as const, avatar: 'a' })),
  days: 7, unripe: true, upgrades: true, events: true, marketDays: true, core: false, street: false, pulse: false, seed, dice,
  ...(diceRules ? { diceRules } : {}),
});
const deck = (): EventCard[] => ALL_EVENT_CARDS.map((e) => diceEvent(DICE_RULES, e));
const card = (id: EventCard['id']): EventCard => deck().find((e) => e.id === id)!;

/** The fruits a card touches, and whether it touches the whole market. */
function reach(e: EventCard): { fruits: Set<FruitId>; wide: boolean } {
  const fruits = new Set<FruitId>();
  for (const f of FRUITS) {
    if (e.price?.[f] || e.costFruit?.[f] || e.supplyEach?.[f] || e.supplyFour?.[f] || e.supplyLess?.[f] || e.halveFruit?.includes(f) || e.noFruit === f) fruits.add(f);
  }
  for (const w of e.extra?.wants ?? []) fruits.add(w.fruit);
  const wide = !!(e.priceAll || e.cost || e.supplyAll || e.supplyMult || e.noDelivery || e.walkIns || e.walkInTable || e.ageExtra || e.inspector || e.maxPrice || e.hawker);
  return { fruits, wide };
}

describe('PLAN-173: the deck', () => {
  it('a Dice Market shuffles all 40, once each; the standard game and DICE_BEFORE_173 keep 20', () => {
    expect(ALL_EVENT_CARDS).toHaveLength(40);
    expect(new Set(ALL_EVENT_CARDS.map((e) => e.id)).size).toBe(40);
    expect(ALL_EVENT_CARDS.slice(0, 20)).toEqual(EVENT_CARDS);
    expect(DICE_EVENT_CARDS).toHaveLength(20);
    const d = newGame(config(4)).eventDeck;
    expect([...d].sort((a, b) => a - b)).toEqual(ALL_EVENT_CARDS.map((_, i) => i));
    expect(newGame(config(4, 1, false)).eventDeck).toHaveLength(20);
    expect(newGame(config(4, 1, true, DICE_BEFORE_173)).eventDeck).toHaveLength(20);
  });
  it('six cards for each fruit and sixteen for the whole market', () => {
    const by: Record<string, string[]> = { grape: [], watermelon: [], apple: [], mango: [], wide: [] };
    for (const e of deck()) {
      const r = reach(e);
      by[!r.wide && r.fruits.size === 1 ? [...r.fruits][0] : 'wide'].push(e.title);
    }
    expect(by.grape).toEqual(['Grape Health Trend', 'Grape Glut', 'Juice Stall Order', 'Grape Wholesaler Sale', 'Grape Shortage', 'Supermarket Grape Sale']);
    expect(by.watermelon).toEqual(['Heatwave', 'Kenduri', 'Melon Clearance', 'Picnic Cancelled', 'Poor Melon Harvest', 'Melon Freight Costs'].filter((t) => t !== 'Heatwave'));
    // Heatwave also ages every fruit an extra step tonight, so it reads as a whole-market card here; the owner's list
    // counts it as a watermelon card (its price change is watermelon's alone).
    expect(by.wide).toContain('Heatwave');
    expect(by.apple).toEqual(['Apple Blight', 'Bakery Rush', 'Pie Stall Order', 'Apple Wholesaler Sale', 'Apple Imports', 'Apple Freight Costs']);
    expect(by.mango).toEqual(['Mango Craze', 'Ripe Mango Glut', 'Hotel Dessert Order', 'Mango Grower Sale', 'Mango Demand Slump', 'Mango Export Rush']);
    expect(by.wide.length).toBe(17); // the sixteen, and Heatwave
  });
  it('every card uses only the fields the first 20 use, or the five that apply them to one fruit, one table size or some days', () => {
    const old = new Set(EVENT_CARDS.flatMap((e) => Object.keys(e)));
    const added = new Set(['halveFruit', 'supplyLess', 'supplyFour', 'walkInTable', 'days']);
    for (const e of deck()) for (const k of Object.keys(e)) expect(old.has(k) || added.has(k), `${e.id} ${k}`).toBe(true);
  });
  it('no price or cost change goes beyond $2, and guests pay the mode\'s guest prices', () => {
    for (const e of deck()) {
      for (const v of [e.priceAll, e.cost, ...Object.values(e.price ?? {}), ...Object.values(e.costFruit ?? {})]) if (v !== undefined) expect(Math.abs(v)).toBeLessThanOrEqual(2);
    }
    // The new guests print the mode's prices (the first five are repriced in play by eventGuest, dice-plan149).
    for (const e of DICE_EVENT_CARDS) for (const w of e.extra?.wants ?? []) expect(w.max, `${e.id} ${w.fruit}`).toBe(DICE_RULES.guestPay[w.fruit]);
  });
});

describe('PLAN-173: the eleven revised cards', () => {
  it('as the spec says; the standard cards themselves are untouched', () => {
    expect(card('superfood').title).toBe('Grape Health Trend');
    expect(card('bakeOff').title).toBe('Bakery Rush');
    expect(card('mangoWindfall')).toMatchObject({ title: 'Ripe Mango Glut', days: [3, 99] });
    expect(card('mangoCraze')).toMatchObject({ price: { mango: 1 }, days: [3, 99] });
    expect(card('blight')).toMatchObject({ halveFruit: ['apple'], price: { apple: 1 } });
    expect(card('blight').noFruit).toBeUndefined();
    expect(card('monsoon').ageExtra).toBeUndefined();
    expect(card('inspector').inspector).toBe(1);
    expect(card('priceControls').priceAll).toBe(-1);
    expect(DICE_RULES.hawker).toBe(2);
    expect(Object.keys(DICE_EVENT_REVISIONS).length).toBe(8); // with the Inspector, Price Controls and Pasar Malam: eleven
    expect(EVENT_CARDS.find((e) => e.id === 'blight')!.noFruit).toBe('apple');
    expect(diceEvent({ ...DICE_RULES, ...DICE_BEFORE_173 }, EVENT_CARDS.find((e) => e.id === 'monsoon')!).ageExtra).toBe(-1);
  });
  it('walk-ins at 2 to 6 stalls', () => {
    const at = (id: EventCard['id']) => [2, 3, 4, 5, 6].map((n) => eventWalkIns(card(id), n));
    expect(at('festival')).toEqual([1, 1, 1, 1, 1]);
    expect(at('touristBus')).toEqual([1, 2, 2, 2, 2]);
    expect(at('monsoon')).toEqual([-1, -1, -1, -2, -2]);
    expect(at('quietMarket')).toEqual([-1, -1, -1, -1, -1]);
  });
});

describe('PLAN-173: the lorry', () => {
  const load = (id: EventCard['id'] | null, f: FruitId, n: number) => {
    const c = config(n);
    return farmerCards(c).map((l) => lorryLoadOf(c, l, id ? card(id) : null, f, n));
  };
  it('halved fruit: half of the card\'s load, rounded up; nothing else changes', () => {
    for (const n of [2, 3, 4, 5, 6]) {
      const c = config(n);
      for (const [id, f] of [['poorMelonHarvest', 'watermelon'], ['blight', 'apple'], ['mangoExport', 'mango']] as const) {
        farmerCards(c).forEach((l) => {
          const plain = lorryLoadOf(c, l, null, f, n);
          expect(lorryLoadOf(c, l, card(id), f, n), `${id} ${l.name} ${n}`).toBe(Math.ceil(plain / 2));
          for (const g of FRUITS) if (g !== f) expect(lorryLoadOf(c, l, card(id), g, n)).toBe(lorryLoadOf(c, l, null, g, n));
        });
      }
    }
  });
  it('Grape Shortage: 1 fewer grape for every 3 stalls, never below 1 on a card that carries grapes', () => {
    for (const n of [2, 3, 4, 5, 6]) {
      const plain = load(null, 'grape', n);
      const short = load('grapeShortage', 'grape', n);
      plain.forEach((p, i) => expect(short[i], `${FARMER_CARDS[i].name} ${n}`).toBe(p > 0 ? Math.max(1, p - Math.ceil(n / 3)) : 0));
    }
  });
  it('Melon Clearance: 1 more watermelon for every 4 stalls; Apple Imports: 1 more apple for every 2 stalls', () => {
    for (const n of [2, 3, 4, 5, 6]) {
      const melon = load(null, 'watermelon', n);
      load('melonClearance', 'watermelon', n).forEach((v, i) => { if (melon[i] > 0) expect(v).toBe(melon[i] + Math.ceil(n / 4)); });
      const apple = load(null, 'apple', n);
      load('appleImports', 'apple', n).forEach((v, i) => { if (apple[i] > 0) expect(v).toBe(apple[i] + Math.ceil(n / 2)); });
    }
  });
});

describe('PLAN-173: which day a card may come', () => {
  it('over 60 whole games: each card on its own days, no mango event before Day 3, no Inspector on the last day', () => {
    const seen = new Set<string>();
    for (let g = 0; g < 60; g++) {
      const n = 2 + (g % 5);
      let s: GameState = newGame(config(n, 900 + g));
      let day = 0;
      for (let i = 0; i < 30000 && s.phase !== 'over'; i++) {
        if (s.day !== day && s.event) {
          day = s.day;
          const e = s.event;
          seen.add(e.id);
          if (e.days) expect(s.day, e.id).toBeGreaterThanOrEqual(e.days[0]);
          if (e.days) expect(s.day, e.id).toBeLessThanOrEqual(e.days[1]);
          if (s.day <= 2) expect((e.price?.mango ?? 0) > 0 || !!e.extra?.wants.some((w) => w.fruit === 'mango'), e.id).toBe(false);
          if (s.day === s.config.days) expect(e.id).not.toBe('inspector');
        }
        s = s.phase === 'morning' ? beginBuying(s) : s.phase === 'reveal' ? finishReveal(s) : aiStep(s)!;
      }
      expect(s.phase).toBe('over');
    }
    expect(seen.size).toBeGreaterThan(30);
  });
});
