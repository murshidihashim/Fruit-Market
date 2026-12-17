// PLAN-170: the tray under a settled customer. Every stall that sold has a SOLD box; what the card gave stands at the
// foot ("+1 Favour Card" with the face of the stall that gets it, or "No Favour Card"); plainer tags (Pricier, Too
// pricey); no Fewer dice tag.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { h } from 'preact';
import { aiActFor, aiStep } from '../src/engine/ai';
import { RIVALS } from '../src/engine/data';
import { beginBuying, endEvening, eveningOpen, finishReveal, newGame, rushSales, type GameState, type RushCard } from '../src/engine/game';
import { toStaticHtml } from '../src/ui/cards';
import { OrderZone } from '../src/ui/diceOrder';
import { LOST_SHORT, LOST_TAG, SoldZone, soldNeed } from '../src/ui/diceSell';
import { localGame } from '../src/ui/Setup';

function step(s: GameState): GameState {
  if (s.phase === 'morning') return beginBuying(s);
  if (s.phase === 'reveal') return finishReveal(s);
  if (s.phase === 'evening') { const o = s.players.findIndex((_, i) => eveningOpen(s, i)); return o === 0 ? endEvening(s, 0) : aiActFor(s, o) ?? endEvening(s, o); }
  const n = aiStep(s) ?? aiActFor(s, 0);
  if (!n) throw new Error(`stuck in ${s.phase} on day ${s.day}`);
  return n;
}
/** A game against an Easy and a Normal computer (the computers also play your seat), at the end of `day`'s rush. */
function settled(seed: number, day: number): GameState {
  const cfg = localGame({ name: 'You', avatar: RIVALS[0].avatar }, [{ kind: 'ai', level: 'easy', name: '' }, { kind: 'ai', level: 'normal', name: '' }],
    [RIVALS[1].avatar, RIVALS[2].avatar], ['', ''], seed, seed, { perks: true, upgrades: true, marketDays: true });
  let s = newGame(cfg);
  for (let i = 0; i < 20000 && !(s.day === day && s.phase === 'reveal'); i++) s = step(s);
  if (!(s.day === day && s.phase === 'reveal')) throw new Error(`no rush on day ${day}`);
  return s;
}
const tray = (s: GameState, r: RushCard, tight = false, compact = false) =>
  toStaticHtml(h(SoldZone, { s, viewer: 0, shared: false, r, of: 4, tight, compact, die: 18, label: '' }));
const count = (html: string, needle: string) => html.split(needle).length - 1;
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

describe('PLAN-170: the tray under a settled customer', () => {
  // Day 1 of seed 2: Pastry Joyce buys from all three stalls; Magic Kumar is a part order
  const s = settled(2, 1);
  const rush = s.results!.rush!;
  const three = rush.find((r) => rushSales(r).length === 3)!;
  const part = rush.find((r) => r.winner !== null && !r.complete)!;

  it('every stall that sold has a SOLD box, the stall keeping the card first', () => {
    expect(three).toBeDefined();
    const html = tray(s, three);
    expect(count(html, 'class="sl-zs')).toBe(3);
    expect(count(html, '>Sold<')).toBe(3);
    expect(html).not.toContain('sl-also');
    expect(html.indexOf(`dd-res-${three.customerId}`)).toBeLessThan(html.indexOf(`dd-also-${three.customerId}`));
    // yours is outlined (class me), once
    expect(count(html, 'sl-zs  me') + count(html, 'sl-zs one me')).toBe(rushSales(three).some((x) => x.player === 0) ? 1 : 0);
  });

  it('the foot of the tray says +1 Favour Card with the face of the stall that keeps the card, or No Favour Card', () => {
    const whole = tray(s, three);
    expect(three.complete).toBe(true);
    expect(text(whole)).toMatch(/\+1 Favour Card $/);
    expect(whole.lastIndexOf('sl-foot whole')).toBeGreaterThan(whole.lastIndexOf('class="sl-zs'));
    expect(whole).not.toMatch(/Whole card|Whole<i>|Cash only|no card/);
    const p = tray(s, part);
    expect(text(p)).toMatch(/No Favour Card $/);
    expect(p).not.toMatch(/Cash only|no card|Favour Card<\/span><\/div><div/);
  });

  it('one line for the other sellers when the zone is short; their boxes take less height', () => {
    const one = tray(s, three, false, true);
    expect(count(one, 'sl-zs one')).toBe(2);
    expect(count(one, '>Sold<')).toBe(3);
    expect(soldNeed(three, false, true)).toBeLessThan(soldNeed(three));
    // tight: every box on one line, each still says Sold
    expect(count(tray(s, three, true), 'sl-zs one')).toBe(3);
  });

  it('a standing order: the stake under its box, the favour card at the foot', () => {
    let o: GameState | null = null;
    for (const [seed, day] of [[1, 5], [7, 5], [5, 7], [12, 7]] as const) {
      const x = settled(seed, day);
      if (x.results?.order) { o = x; break; }
    }
    expect(o).not.toBeNull();
    const r = o!.results!.order!;
    const html = toStaticHtml(h(OrderZone, { s: o!, viewer: 0, shared: false, holder: r.holder, price: r.price, qty: r.qty, placed: [], step: 'rush', result: r, stage: 'done' }));
    const words = text(html);
    expect(words).not.toMatch(/All delivered|Stake lost/);
    if (r.short === 0) { expect(words).toContain(`+$${r.back} stake back`); expect(words).toMatch(/\+1 Favour Card $/); }
    else { expect(words).toContain(`−$${r.stake} stake lost`); expect(words).toMatch(/No Favour Card $/); }
  });

  it('plainer tags: Pricier and Too pricey; no Fewer dice tag; no "dear" in a Dice player text', () => {
    expect(LOST_TAG.quantity).toBe('');
    expect(LOST_SHORT.quantity).toBe('');
    expect(LOST_SHORT.price).toBe('Pricier');
    const strings = (f: string) => readFileSync(f, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
      .match(/(['"`])(?:(?!\1)[^\\\n]|\\.)*\1/g) ?? [];
    for (const f of ['src/ui/diceSell.tsx', 'src/ui/diceOrder.tsx', 'src/ui/howtoDice.tsx', 'src/ui/game/panels/DiceDay.tsx', 'scripts/dice-rules-text.ts']) {
      // ("Fewer dice" and "Most dice" on the Price step stay: they say who would keep the card)
      // (a class name 'dear' and the variable `dear` are not words a player meets)
      expect(strings(f).filter((x) => /\bdear(er)?\b/i.test(x.replace(/'dear'|\$\{dear\}|\bdear \?/g, ''))), f).toEqual([]);
    }
    expect(readFileSync('docs/DICE-MARKET-RULES.txt', 'utf8')).not.toMatch(/too dear/i);
  });
});

describe('PLAN-169 follow-up: a customer card\'s dice strip', () => {
  it('names only the dice it takes, across the whole strip, and no longer promises stars', () => {
    for (const f of ['src/ui/cards.tsx', 'src/ui/phoneCards.tsx']) expect(readFileSync(f, 'utf8'), f).not.toMatch(/fill the card for its stars/);
    expect(readFileSync('src/ui/cards.css', 'utf8')).toMatch(/\.cd-leg\.dice-leg \{ grid-template-columns: 1fr; \}/);
  });
});
