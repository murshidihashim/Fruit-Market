import { h } from 'preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { publicView, rowCustomers } from '../src/engine/game';
import { toStaticHtml } from '../src/ui/cards';
import { setDiceRush } from '../src/ui/diceRushShown';
import { DiceDay } from '../src/ui/game/panels/DiceDay';
import { fruitOnCard } from '../src/ui/portrait/Selling';
import { tabletopFixture } from './tabletopFixtures';
import { controller } from './table-controller';

vi.mock('preact/hooks', async (original) => ({
  ...(await original<typeof import('preact/hooks')>()),
  useState: <T,>(value: T | (() => T)) => [typeof value === 'function' ? (value as () => T)() : value, () => undefined],
  useEffect: () => undefined,
  useRef: <T,>(current: T) => ({ current }),
}));
afterEach(() => setDiceRush(null));

const draw = (fixture: string, beat: number | null = null, done = false, shared = false) => {
  const s = publicView(tabletopFixture(fixture), 0);
  setDiceRush(beat);
  const c = controller(s, { shared, activeHuman: s.phase !== 'reveal', busy: s.phase === 'reveal' && !done, revealDone: done });
  return toStaticHtml(h(DiceDay, { s, c, portrait: true }));
};

describe('Compact portrait table', () => {
  it('shows the offered pieces and only this player’s two printed price leaves', () => {
    const html = draw('price');
    expect(html.match(/data-offer=/g)).toHaveLength(9);
    expect(html.match(/data-a="dd-dial-/g)).toHaveLength(2);
    expect(html).toContain('leaf-watermelon-');
    expect(html).toContain('leaf-grape-');
    expect(html).not.toContain('leaf-apple-');
    expect(html).not.toContain('$20 total');
  });

  it('keeps the original order before service and never reveals rival prices before the bell', () => {
    const s = publicView(tabletopFixture('rush'), 0);
    const card = s.results!.rush![0];
    const held = fruitOnCard(s, card, false, false);
    expect(held.map(o => o.player)).toEqual(s.order.filter(p => card.offers.some(o => o.player === p)));
    expect(held.every(o => o.price === undefined)).toBe(true);
    expect(draw('rush')).not.toContain('$20 total');
    expect(draw('rush', 0)).toContain('$20 total');
  });

  it('holds unsold watermelon until all customers finish and never returns the grape', () => {
    const id = rowCustomers(tabletopFixture('rush'))[0].id;
    for (const at of [null, 0, 1, 2, 3]) {
      const html = draw('rush', at);
      expect(html).toContain('data-offer="' + id + ':0:watermelon:2"');
      expect(html).not.toContain('data-a="rack-watermelon-2"');
      expect(html).not.toContain('data-a="rack-grape-3"');
      expect(html).toContain('data-a="rack-mango-4"');
    }
    const complete = draw('rush', null, true);
    expect(complete).not.toContain('data-offer=');
    expect(complete).toContain('data-a="rack-watermelon-2"');
    expect(complete).not.toContain('data-a="rack-grape-3"');
    expect(complete).toContain('View standings');
  });

  it('keeps non-offered fruit private on a shared phone', () => {
    expect(draw('rush', 1, false, true)).not.toContain('data-a="rack-mango-4"');
  });
});
