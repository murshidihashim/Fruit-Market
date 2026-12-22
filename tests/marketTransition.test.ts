import { describe, expect, it } from 'vitest';
import { publicView } from '../src/engine/game';
import { toStaticHtml } from '../src/ui/cards';
import { loads } from '../src/ui/game/lorryMotion';
import { DawnCrowd, openingCards } from '../src/ui/game/panels/MarketTransition';
import { tomorrowCards } from '../src/ui/portrait/Header';
import { deliveryBoxes, marketBefore } from '../src/ui/tableModel';
import { tabletopFixture } from './tabletopFixtures';

describe('The daily deal', () => {
  it('deals both rows on the first day using only the public card faces', () => {
    const s = tabletopFixture('buy');
    s.phase = 'morning';
    const seat = { s, viewer: 0, shared: false };
    const html = toStaticHtml(DawnCrowd(seat));
    expect(html).toBe(toStaticHtml(DawnCrowd({ ...seat, s: publicView(s,0) })));
    expect(html.match(/data-market-card=/g)).toHaveLength(6);
    expect(html.match(/clue-/g)).toHaveLength(4);
    expect(openingCards(seat).every(c => c.deal)).toBe(true);
    s.queue[0].seenBy = [0];
    s.nextQueue[0].seenBy = [0];
    expect(toStaticHtml(DawnCrowd(seat)).match(/clue-/g)).toHaveLength(2);
    expect(toStaticHtml(DawnCrowd({ ...seat, shared: true }))).toBe(html);
  });

  it('keeps the arriving row in place and deals extra event walk-ins', () => {
    const s = tabletopFixture('day5');
    const today = openingCards({ s, viewer: 0, shared: false });
    expect(today.map(c => c.deal)).toEqual([false, false, false, true, true]);
    expect(today.slice(1).every(c => c.src.includes('clue-'))).toBe(true);
  });

  it('uses the existing forecast at night and never shows a new row after Day 7', () => {
    const s = tabletopFixture('evening');
    const night = tomorrowCards(publicView(s,0), 0, false);
    const dawn = openingCards({ s: { ...s, day: s.day + 1, phase: 'morning' }, viewer: 0, shared: false });
    expect(dawn.map(c => c.src)).toEqual(night.map(c => c.src));
    expect(tomorrowCards({ ...s, day: s.config.days }, 0, false)).toEqual([]);
  });

  it('counts every delivery at the right freshness even in a large market', () => {
    expect(loads(0)).toEqual([]);
    expect(loads(1)).toEqual([1]);
    expect(loads(9)).toEqual([1,1,7]);
    for (const id of ['two', 'buy', 'six']) {
      const s = tabletopFixture(id);
      const before = marketBefore(s);
      for (const c of deliveryBoxes(s)) {
        expect(loads(c.n).length).toBeLessThanOrEqual(3);
        for (const n of loads(c.n)) before[c.f][c.pos] += n;
      }
      expect(before).toEqual(s.market);
    }
  });
});
