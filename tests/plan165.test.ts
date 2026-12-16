// PLAN-165 (the owner, 2026-12-16): "in the buying phase, remove the cost and how much does it pay per card box, this is
// to make it fit in one page without scrolling, align to ensure flow and continuity with other pages". No box under the
// customers' cards from the morning to the last purchase (the night's row too), so the cards keep one place and size.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (f: string) => readFileSync(f, 'utf8');

describe('PLAN-165: no cost and pay box under the buying cards', () => {
  const tsx = read('src/ui/diceBuy.tsx');
  it('the buying row and the night row have no zone under the cards', () => {
    expect(tsx).not.toContain('bandOf');
    expect(tsx).not.toContain('dz-band');
    expect(tsx).not.toMatch(/Fill from \$|Pays \$\$\{/);
    expect(tsx.match(/zone="none"/g)?.length).toBe(2);
    expect(tsx).not.toContain("zone=\"auto\"");
  });
  it('its styles are gone too', () => {
    const css = read('src/ui/diceBuy.css');
    expect(css).not.toContain('.dz-band');
    expect(css).not.toContain('.dz-banded');
  });
  it('a tap on a card still lights the crates it needs', () => {
    expect(tsx).toContain('tap one to light the crates it needs');
    expect(read('src/ui/table.tsx')).toContain('cardFill(s, p, sel');
  });
});
