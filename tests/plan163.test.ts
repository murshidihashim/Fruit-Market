// PLAN-163 (the owner, 2026-12-16: "currently i need to scroll vertically (just a tiny bit) during the buying phase
// despite the space available, fix this keeping in mind the changes for the alignment"): on a phone whose browser bars
// take some of the screen (under 844px of height) the customers' portraits give up a pixel for each pixel lost, so the
// buying page fits from about 800px up; and shut crates are as tall as open ones, so the market keeps its size as it
// opens on every phone. From 844px up nothing changes (PLAN-162's alignment).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
// the portrait's height at a screen height, as the CSS computes it (first term, the height-matched second term)
const art = (h: number, base: number, k: number, top: number, max: number) => Math.min(max, Math.max(34, Math.min((h - base) * 0.27 - k, h - top)));

describe('PLAN-163: the buying page fits a shorter screen', () => {
  it('the customers\' row takes the smaller of the two heights (dvh and the vh fallback)', () => {
    const poster = read('src/ui/dicePoster.css');
    expect(poster).toContain('--dp-art: clamp(34px, min(calc((100vh - 560px) * 0.27), calc(100vh - 767px)), 96px);');
    expect(poster).toContain('.dp-row { --dp-art: clamp(34px, min(calc((100dvh - 560px) * 0.27), calc(100dvh - 767px)), 96px); }');
    const buy = read('src/ui/diceBuy.css');
    expect(buy).toContain('min(calc((100dvh - 600px) * 0.27), calc(100dvh - 778px)), 84px)');
    expect(buy).toContain('min(calc((100dvh - 560px) * 0.27 - 28px), calc(100dvh - 795px)), 96px)');
    expect(buy).toContain('min(calc((100dvh - 600px) * 0.27 - 32px), calc(100dvh - 810px)), 84px)');
  });
  it('changes nothing from 844px up, and gives up a pixel per pixel below', () => {
    for (const [base, k, top, max] of [[560, 0, 767, 96], [600, 0, 778, 84], [560, 28, 795, 96], [600, 32, 810, 84]]) {
      for (const h of [844, 852, 915, 932]) expect(art(h, base, k, top, max)).toBeCloseTo(Math.min(max, Math.max(34, (h - base) * 0.27 - k)), 0);
    }
    expect(art(844, 560, 0, 767, 96) - art(820, 560, 0, 767, 96)).toBeCloseTo(23.7, 0);
  });
  it('shut crates are as tall as open ones', () => {
    const buy = read('src/ui/diceBuy.css');
    expect(buy).not.toMatch(/\.dk-market\.shut [^{]*\{[^}]*(height|min-height|grid-auto-rows|padding)/);
  });
});
