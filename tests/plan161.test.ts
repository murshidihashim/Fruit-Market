// PLAN-161 (the owner, on the Computer set-up: "this menu is confusing", the big card and the stalls did not read as one
// table; chose mockup 2: "go with 2, but remove the 'on your phone' text / shift your card to be more centred").
import { readFileSync } from 'node:fs';
import { h } from 'preact';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { toStaticHtml } from '../src/ui/cards';
import { LocalSetup, TableRow, tableLink } from '../src/ui/Setup';

// The screens drawn once, as a string: each hook gives its first value; nothing is fetched.
vi.mock('preact/hooks', () => ({
  useState: (v: unknown) => [typeof v === 'function' ? (v as () => unknown)() : v, () => undefined],
  useEffect: () => undefined, useLayoutEffect: () => undefined,
  useRef: (v: unknown) => ({ current: v }), useMemo: (f: () => unknown) => f(), useCallback: (f: unknown) => f,
}));
const mem = new Map<string, string>();
beforeEach(() => {
  mem.clear();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => mem.set(k, v), removeItem: (k: string) => mem.delete(k),
  };
});

const noop = () => undefined;

describe('PLAN-161: the big card is Stall 1, joined to your card at the head of the table', () => {
  it('the line meets the card the deck shows: yours (Stall 1) or a person\'s, in a row of up to six', () => {
    expect(tableLink(3, null)).toEqual({ n: 5, at: 0, on: true });
    expect(tableLink(1, null)).toEqual({ n: 4, at: 0, on: true });
    expect(tableLink(5, null)).toEqual({ n: 6, at: 0, on: true });
    expect(tableLink(2, 1)).toEqual({ n: 4, at: 2, on: true });
  });

  it('six cards stay on one row, packed', () => {
    const html = toStaticHtml(h(TableRow, { count: 6, children: null }));
    expect(html).toContain('class="sb-row crowded packed"');
    expect(html).toContain('--n:6');
  });

  it('Pass & Play keeps its line under the title, and your card there is a button back to you', () => {
    const html = toStaticHtml(h(LocalSetup, { mode: 'phone', onBack: noop, onStart: noop }));
    expect(html).toContain('<small>Take turns on this phone</small>');
    expect(html).toMatch(/<div class="sb-card on mine"><button type="button" class="sb-cin" aria-label="Stall 1: you, [^"]+\. Choose your name and shopkeeper" aria-pressed>/);
  });

  it('the card and the table sit in the middle of the free height; a short phone gets a smaller card', () => {
    const css = readFileSync('src/ui/setup.css', 'utf8');
    expect(css).toContain('.sb-local .sb-deckbox { margin-top: auto; }');
    expect(css).toMatch(/@media \(max-height: 699px\) \{\n {2}\.sb-deckbox\.tagged \{ --dk-w:/);
  });
});
