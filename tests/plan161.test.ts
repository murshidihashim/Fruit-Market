// PLAN-161 (the owner, on the Computer set-up: "this menu is confusing", the big card and the stalls did not read as one
// table; chose mockup 2: "go with 2, but remove the 'on your phone' text / shift your card to be more centred"; then:
// tag "select a shopkeeper" with a space under it, no swipe line, name box in line with the arrows, no yellow line, no
// table label, no level hint).
import { readFileSync } from 'node:fs';
import { h } from 'preact';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { toStaticHtml } from '../src/ui/cards';
import { LocalSetup, TableRow } from '../src/ui/Setup';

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

describe('PLAN-161: the big card and your card at the head of the table', () => {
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
    expect(css).toMatch(/\.sb-tag \{[^}]*margin-bottom: 6px;/);
    expect(css).not.toMatch(/sb-link1|sb-linked|sb-swipe|sb-nmbox|sb-hint/);
    expect(css).toMatch(/@media \(max-height: 699px\) \{\n {2}\.sb-deckbox\.tagged \{ --dk-w:/);
  });
});
