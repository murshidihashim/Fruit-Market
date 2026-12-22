import { h } from 'preact';
import { describe, expect, it, vi } from 'vitest';
import { publicView, type GameState } from '../src/engine/game';
import { toStaticHtml } from '../src/ui/cards';
import { DiceCustomers } from '../src/ui/diceBuy';
import { tabletopFixture } from './tabletopFixtures';

vi.mock('preact/hooks', async (original) => ({
  ...(await original<typeof import('preact/hooks')>()),
  useState: <T,>(value: T | (() => T)) => [typeof value === 'function' ? (value as () => T)() : value, () => undefined],
  useEffect: () => undefined,
  useLayoutEffect: () => undefined,
  useRef: <T,>(current: T) => ({ current }),
}));

const draw = (s: GameState, me: number | null = 0) => toStaticHtml(h(DiceCustomers, { s, me, canPick: true }));

describe('Compact portrait buying', () => {
  it('keeps five customers in the row and provides navigation after three', () => {
    const s = tabletopFixture('day5');
    const html = draw(s);
    expect(html.match(/class="dp-col/g)).toHaveLength(5);
    expect(html).toContain('1–3 of 5');
    expect(html).toContain('Next customers');
    s.queue = s.queue.slice(0, 2);
    expect(draw(s)).not.toContain('Next customers');
  });
  it('uses only public fruit clues for walk-ins until this stall sees a face', () => {
    const s = tabletopFixture('day5');
    const html = draw(s);
    expect(html).toEqual(draw(publicView(s, 0)));
    expect(html.match(/clue-/g)).toHaveLength(4);
    expect(html).toContain('c43.webp');
    expect(html).not.toContain('c03.webp');
    s.queue[0].seenBy = [0];
    expect(draw(s)).toContain('c03.webp');
    expect(draw(s, null)).not.toContain('c03.webp');
    expect(draw(s, 1)).not.toContain('c03.webp');
  });
});
