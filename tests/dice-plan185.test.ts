// PLAN-185: the owner's UX review of the Dice Market (Fruit_Market_UX.pdf, 30 frames), in words the screens show:
// - the price contest under the price book (what each customer pays at most, how many of your dice it would take at
//   your price, the rivals' dice of that fruit, the places), and who refuses a price (frames 10, 11, 25, 26);
// - an order due today as its holder places on it (21, 22); why your dice came back from the rush (13, 14);
// - today's demand at the market (02, 03); what today's purchases and tonight do to the rack (04, 05, 15);
// - the dice really sold on the results, and the finish line (24; the audit's 25 against 24).
// No rule changes.
import { describe, expect, it } from 'vitest';
import { aiActFor, aiStep } from '../src/engine/ai';
import {
  activePlayer, beginBuying, finishReveal, newGame, placedBy, priceFruits, rowCustomers, type Customer, type GameConfig, type GameState,
} from '../src/engine/game';
import { orderDueWords, priceContest, rushNotes } from '../src/ui/game/panels/DiceDay';
import { diceFinish, diceGameNumbers } from '../src/ui/game/panels/Results';
import { wantWords } from '../src/ui/diceBuy';
import { boughtNote, tonightNote } from '../src/ui/rackWords';

const config = (n: number, seed: number): GameConfig => ({
  players: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, kind: 'ai' as const, level: 'normal' as const, avatar: 'a' })),
  days: 7, unripe: true, upgrades: true, events: true, marketDays: true, core: false, street: false, pulse: false, seed, dice: true,
});
function step(s: GameState): GameState {
  if (s.phase === 'morning') return beginBuying(s);
  if (s.phase === 'reveal') return finishReveal(s);
  const n = aiStep(s) ?? aiActFor(s, activePlayer(s));
  if (!n) throw new Error(`stuck in ${s.phase}`);
  return n;
}
function playTo(c: GameConfig, stop: (s: GameState) => boolean): GameState {
  let s = newGame(c);
  for (let i = 0; i < 40000 && !stop(s); i++) s = step(s);
  return s;
}

describe('PLAN-185: the price contest', () => {
  const s = playTo(config(4, 21), (x) => x.phase === 'bid' && x.day >= 1 && priceFruits(x, x.order[0]).length > 0);
  const p = s.order[0];
  it('lists every customer the fruit stands on, what each pays at most, and the places', () => {
    const f = priceFruits(s, p)[0];
    const k = priceContest(s, p, f, 1);
    const on = rowCustomers(s).filter((c) => placedBy(s, p, c.id).some((x) => x.fruit === f));
    expect(k.rows.map((r) => r.name).length).toBe(on.length);
    for (const r of k.rows) { expect(r.ok).toBe(r.mine); expect(r.pay).toBe(r.ok); }
    expect(k.places).toBeGreaterThan(0);
    expect(k.offered).toBeGreaterThanOrEqual(k.rows.reduce((a, r) => a + r.mine, 0));
    expect(k.dear).toEqual([]);
  });
  it('a price above a customer\'s maximum: that customer takes none, and says so', () => {
    const f = priceFruits(s, p)[0];
    const top = Math.max(...priceContest(s, p, f, 1).rows.map((r) => r.max));
    const k = priceContest(s, p, f, top + 1);
    expect(k.rows.every((r) => r.ok === 0 && r.pay === 0)).toBe(true);
    expect(k.dear.length).toBe(k.rows.length);
    expect(k.dear[0]).toMatch(/won't buy at \$\d+: .* to your rack\.$/);
  });
});

describe('PLAN-185: words on the table', () => {
  it('an order due today: one short says the stake and the favour card; full says the rush pays', () => {
    const card = { id: 1, name: 'Cider Press', wants: [{ fruit: 'apple', qty: 4, max: 7 }], original: [{ fruit: 'apple', qty: 4, max: 7 }], order: { holder: 0, price: 7, stake: 3, ceiling: 11 } } as unknown as Customer;
    expect(orderDueWords(card, 3, 4)).toBe('3 of 4 on your order. One more apple returns your $3 stake and earns a favour card. You can still deliver short.');
    expect(orderDueWords(card, 4, 4)).toBe('All 4 placed on your order. At the rush: $28, your $3 stake back and a favour card.');
    expect(orderDueWords(card, 1, 4)).toContain('3 to go');
  });
  it('the market says a known number, a walk-in, or none today', () => {
    expect(wantWords({ demand: 3, more: true })).toBe('3 + walk-in');
    expect(wantWords({ demand: 0, more: true })).toBe('walk-in');
    expect(wantWords({ demand: 2, more: false })).toBe('2 wanted');
    expect(wantWords({ demand: 0, more: false })).toBe('none today');
  });
  it('today\'s purchases and tonight, in words read off the engine\'s night', () => {
    const s = playTo(config(3, 5), (x) => x.day === 1 && x.phase === 'stall');
    const buyer = s.players.findIndex((pl) => (pl.boughtToday ?? 0) > 0);
    expect(buyer).toBeGreaterThanOrEqual(0);
    expect(boughtNote(s, buyer)).toMatch(/→ (Fresh|Okay|Soft) tonight|→ ripe on Day \d|→ spoils tonight/);
    expect(tonightNote(s, buyer)).toMatch(/^Tonight · /);
  });
});

describe('PLAN-185: the rush and the results', () => {
  it('a stall\'s dice sold on the results are the dice it really sold (the audit\'s 25 against 24)', () => {
    for (const seed of [3, 9, 14]) {
      const s = playTo(config(4, seed), (x) => x.phase === 'over');
      for (let p = 0; p < 4; p++) {
        let truth = 0;
        for (const d of s.history ?? []) for (const c of d.rush ?? []) truth += c.sales?.find((x) => x.player === p)?.dice.length ?? 0;
        expect(diceGameNumbers(s, p).dice, `seed ${seed} stall ${p}`).toBe(truth);
      }
      const f = diceFinish(s, 0)!;
      expect(f.head).toMatch(/(win|wins) by \$\d+|A shared win on cash/);
      expect(f.turn).toMatch(/Day \d/);
    }
  }, 120000);
  it('says why a stall\'s dice came back, naming who sold instead', () => {
    let found = false;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      let s = newGame(config(4, seed));
      for (let i = 0; i < 40000 && s.phase !== 'over'; i++) {
        if (s.phase === 'reveal') {
          for (let p = 0; p < 4; p++) {
            const notes = rushNotes(s, p);
            for (const n of notes) {
              expect(n).toMatch(/came back|keeps the card/);
              if (/came back from .*\. .*(cheaper|Haggler|fresher|earlier|filled)/.test(n)) found = true;
            }
          }
        }
        s = step(s);
      }
    }
    expect(found).toBe(true);
  }, 120000);
});
