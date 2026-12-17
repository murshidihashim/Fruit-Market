// The Dice Market's table pieces that Dice Market 2.0 did not change: the gemstone dice and racks (PLAN-138) and the
// words of the mode's table (PLAN-141, PLAN-142). Carried over from the trial's tests; the rules are tested in
// dice-market.test.ts.
import { describe, expect, it } from 'vitest';
import { aiStep } from '../src/engine/ai';
import { activePlayer, buyLimit, beginBuying, finishReveal, newGame, publicView, type GameConfig, type GameState } from '../src/engine/game';
import { gemSides, rackPieces, rackWords } from '../src/ui/gem';
import { diceStallWord, diceTonight, ownWord, trayDice } from '../src/ui/table';

const config = (n: number, seed: number, over: Partial<GameConfig> = {}): GameConfig => ({
  players: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, kind: 'ai' as const, level: (['normal', 'hard', 'easy'] as const)[i % 3], avatar: 'a' })),
  days: 7, unripe: true, upgrades: false, events: true, marketDays: false, core: true, street: false, pulse: false, seed, dice: true, ...over,
});

describe('Dice Market: gemstone pieces on racks, open to the table (PLAN-138)', () => {
  it('a piece has one side for each day of its fruit', () => {
    // rules 21 (PLAN-171): the watermelon lasts 3 days and the grape 4
    expect((['watermelon', 'grape', 'mango', 'apple'] as const).map(gemSides)).toEqual([3, 4, 5, 6]);
  });
  it('a rack holds every piece of a shelf, by fruit, the freshest first', () => {
    const s = newGame(config(2, 3));
    const stock = structuredClone(s.players[0].stock);
    for (const f of Object.keys(stock) as (keyof typeof stock)[]) stock[f] = stock[f].map(() => 0);
    stock.apple[5] = 1; stock.apple[1] = 2; stock.grape[2] = 1;
    expect(rackPieces(stock)).toEqual([{ f: 'grape', pos: 2 }, { f: 'apple', pos: 5 }, { f: 'apple', pos: 1 }, { f: 'apple', pos: 1 }]);
    expect(rackWords(stock)).toBe('1 grape showing 3, 1 apple showing 6, 2 apples showing 2');
  });
  it('with open racks (PLAN-145 set-up A) every shelf is public in a Dice Market; hidden racks, the rule now, blank a rival\'s; the standard game still hides shelves', () => {
    const owns = (s: GameState, p: number) => Object.values(s.players[p].stock).some((t) => t.some((n) => n > 0));
    // while stalls buy, once a stall has bought something
    const at = (c: GameConfig): GameState => {
      let s = newGame(c);
      for (let i = 0; i < 300 && !(s.phase === 'buy' && s.players.some((_, p) => owns(s, p))); i++) s = s.phase === 'morning' ? beginBuying(s) : s.phase === 'reveal' ? finishReveal(s) : aiStep(s)!;
      return s;
    };
    const dice = at(config(3, 8, { diceRules: { hiddenRacks: false } }));
    const seat = dice.players.findIndex((_, p) => !owns(dice, p));
    const seen = publicView(dice, Math.max(0, seat));
    dice.players.forEach((pl, i) => expect(seen.players[i].stock).toEqual(pl.stock));
    expect(dice.players.some((_, i) => i !== Math.max(0, seat) && owns(dice, i))).toBe(true);
    // PLAN-145, the rule by default: a rival's rack is blank, and how many dice it holds is public
    const shut = at(config(3, 8));
    const me = Math.max(0, shut.players.findIndex((_, p) => !owns(shut, p)));
    expect(shut.players.some((_, i) => i !== me && owns(shut, i))).toBe(true);
    const view = publicView(shut, me);
    view.players.forEach((pl, i) => { if (i !== me) expect(owns(view, i)).toBe(false); else expect(pl.stock).toEqual(shut.players[i].stock); });
    expect(view.rackCount).toEqual(shut.players.map((pl) => Object.values(pl.stock).reduce((a, t) => a + t.reduce((x, y) => x + y, 0), 0)));
    const std = at(config(3, 8, { dice: undefined }));
    const stdSeat = Math.max(0, std.players.findIndex((_, p) => !owns(std, p)));
    expect(std.players.some((_, i) => i !== stdSeat && owns(std, i))).toBe(true);
    const hidden = publicView(std, stdSeat);
    expect(hidden.players.filter((_, i) => i !== stdSeat).every((pl) => Object.values(pl.stock).every((t) => t.every((n) => n === 0)))).toBe(true);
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
  it('a stall\'s row says where it is in the day: buying, then placing or passed, then pricing, and nothing more at the rush', () => {
    let s = newGame(config(3, 14));
    for (let i = 0; i < 50 && s.phase !== 'buy'; i++) s = s.phase === 'morning' ? beginBuying(s) : aiStep(s)!;
    const [a, b, c] = s.order;
    expect([a, b, c].map((p) => diceStallWord(s, p, 0))).toEqual(['buying', 'waiting', 'waiting']);
    s = aiStepsUntil(s, (x) => x.phase !== 'buy' || x.turn === 1);
    if (s.phase === 'buy') expect([a, b, c].map((p) => diceStallWord(s, p, 0))).toEqual(['done', 'buying', 'waiting']);
    s = aiStepsUntil(s, (x) => x.phase === 'stall' || x.phase === 'reveal');
    // Dice Market 2.0, the Offer step: one stall is placing, the others wait or have passed (all of it public)
    if (s.phase === 'stall') {
      const st = s;
      st.players.forEach((_, p) => expect(diceStallWord(st, p, 0)).toBe(st.offerPassed?.[p] ? 'passed' : activePlayer(st) === p ? 'placing' : 'waiting'));
      expect(st.players.filter((_, p) => diceStallWord(st, p, 0) === 'placing')).toHaveLength(1);
    }
    s = aiStepsUntil(s, (x) => x.phase === 'bid' || x.phase === 'reveal');
    // the Price step: whether a stall's price is in is public; the price is not
    if (s.phase === 'bid') {
      const st = s;
      st.players.forEach((_, p) => expect(diceStallWord(st, p, 0)).toMatch(/^(no offer|pricing|price in)$/));
    }
    s = aiStepsUntil(s, (x) => x.phase === 'reveal');
    s.players.forEach((_, p) => expect(diceStallWord(s, p, 0)).toBe(''));
  });
  // PLAN-142: your own row carries no rack (your shelf is drawn large under the list)
  it('your own row says how far your buying is on your turn, and where your dice are the rest of the day', () => {
    let s = newGame(config(3, 14));
    for (let i = 0; i < 50 && s.phase !== 'buy'; i++) s = s.phase === 'morning' ? beginBuying(s) : aiStep(s)!;
    const [first, second] = s.order;
    expect(ownWord(s, first)).toBe(`bought 0 of ${buyLimit(s.players[first], s.config)}`);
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
