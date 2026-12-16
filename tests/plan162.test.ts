// PLAN-162 (the owner, 2026-12-15: "build this into the game and push it live", from docs/ux/buying-animation.html): a
// Dice Market's day holds still from the lorry to the Offer step. While the lorry unloads your shelf is already there and
// the customers' bands keep their room, so the market keeps its size as it opens; on a 390x844 phone the open market
// fits, so the page does not scroll when your turn starts; the turn bar keeps its height as the stalls buy; in the
// Offer step the rack keeps its place while another stall places (the buttons' room says who); and the customer cards
// carry over from buying to the Offer step (diceOfferIn.ts).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { newGame, type GameConfig, type GameState } from '../src/engine/game';
import { offerComing } from '../src/ui/game/diceOfferIn';
import { BEAT } from '../src/ui/motion';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const config = (over: Partial<GameConfig> = {}): GameConfig => ({
  players: Array.from({ length: 3 }, (_, i) => ({ name: `P${i}`, kind: 'ai' as const, level: 'normal' as const, avatar: 'a' })),
  days: 7, unripe: true, upgrades: false, events: true, marketDays: false, core: true, street: false, pulse: false, seed: 4, dice: true, ...over,
});
const at = (s: GameState, phase: GameState['phase'], day = s.day): GameState => ({ ...s, phase, day });

describe('PLAN-162: the customer cards carry over from buying to the Offer step', () => {
  it('uses the owner\'s timings from the extract', () => {
    expect(BEAT.offerIn).toEqual({ fade: 350, turn: 550, pause: 120, rise: 280, tray: 420, gap: 90 });
  });
  it('plays only when a Dice Market\'s buying ends in the Offer step of the same day', () => {
    const s = newGame(config());
    expect(offerComing(at(s, 'buy'), at(s, 'stall'))).toBe(true);
    expect(offerComing(at(s, 'buy'), at(s, 'buy'))).toBe(false);
    expect(offerComing(at(s, 'stall'), at(s, 'stall'))).toBe(false);
    expect(offerComing(at(s, 'buy', 2), at(s, 'stall', 3))).toBe(false);
    const std = newGame(config({ dice: false }));
    expect(offerComing(at(std, 'buy'), at(std, 'stall'))).toBe(false);
  });
  it('is played by the beat player around the step (the market fades before, the cards move after)', () => {
    const src = read('src/ui/game/beatPlayer.ts');
    expect(src).toContain('offerComing(prev, next) ? await offerLeave() : null');
    expect(src).toContain('offer ? offerArrive(offer) : null');
  });
});

describe('PLAN-162: the screen holds still', () => {
  it('shows your shelf while the lorry unloads and keeps the row one height', () => {
    expect(read('src/ui/Game.tsx')).toContain('noRow: true, noRack: false }');
    // (PLAN-165: no room under the cards at all now, so the row keeps one height through the whole of buying)
    expect(read('src/ui/diceBuy.tsx')).toContain('<CardRow items={items} lines={lines} zone="none" label="Today\'s customers"');
    expect(read('src/ui/diceBuy.css')).not.toMatch(/dz-opening \.dz-cust \.dp-zone/);
    expect(read('src/ui/dice.css')).not.toMatch(/dz-buy\.dz-opening \{ --mk-min/);
  });
  it('fits the open market on a phone and keeps the turn bar\'s height', () => {
    expect(read('src/ui/diceBuy.css')).toMatch(/\.dk-awning \{ height: 26px; margin-bottom: 9px; \}/);
    expect(read('src/ui/dice.css')).toContain('@media (max-height: 899px) { .dice-table.dz-buy > .centre > .market-stall { padding: 2px 12px 2px !important; } }');
    expect(read('src/ui/diceTurns.css')).toMatch(/\.tn-seat \{[^}]*min-height: 42px;/);
  });
  it('keeps the Offer step\'s rack in place while another stall places', () => {
    expect(read('src/ui/game/panels/DiceDay.tsx')).toContain('<div class="sl-rk-btns sl-rk-wait"><div class="sl-wait" role="status">{waitingFor}</div></div>');
    expect(read('src/ui/diceSell.css')).toContain('.sl-rk-btns.sl-rk-wait > .sl-wait { min-height: 48px;');
  });
});
