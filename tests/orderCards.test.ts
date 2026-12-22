import { h } from 'preact';
import { describe, expect, it, vi } from 'vitest';
import { bidOrder, publicView } from '../src/engine/game';
import { DiceBid, bidResultWords } from '../src/ui/diceOrder';
import { TurnBar } from '../src/ui/diceTurns';
import { toStaticHtml } from '../src/ui/cards';
import { ordersAtStall, StallOrders } from '../src/ui/orderCards';
import { tabletopFixture } from './tabletopFixtures';

vi.mock('preact/hooks', async (original) => ({
  ...(await original<typeof import('preact/hooks')>()),
  useState: <T,>(initial: T | (() => T)) => [typeof initial === 'function' ? (initial as () => T)() : initial, () => undefined],
  useEffect: () => undefined,
  useLayoutEffect: () => undefined,
  useRef: <T,>(current: T) => ({ current }),
}));

describe('Printed standing orders', () => {
  it('draws from the order deck and shows both decisions on Day 5 without revealing a rival bid', () => {
    const s = publicView(tabletopFixture('day5'), 0);
    const popup = toStaticHtml(h(DiceBid, { s, p:0, ordering:true, shared:false, onBid:() => undefined }));
    expect(popup).toContain('role="dialog"');
    expect(popup).toContain('back-order.webp');
    expect(popup).toContain('School Canteen');
    expect(popup).toContain('Due Day 7');
    expect(popup).toContain('Due today · Cider Press');
    expect(popup).toContain('data-a="ob-bid"');
    expect(popup).toContain('data-a="ob-pass"');
    expect(popup).toContain('Rosa bid in');
    expect(popup).not.toContain('Rosa $8');
    expect(popup).not.toContain('data-held-order');
  });

  it('only places an award after the sealed and reveal stages, even if both contracts belong to one player', () => {
    const s = tabletopFixture('day5buy');
    const order = s.standing!;
    for (const stage of ['in', 'up'] as const) {
      expect(ordersAtStall(s, 0, { order, stage, text:'' })).toEqual([s.delivering]);
    }
    const shown = { order, stage:'paid' as const, text:'' };
    expect(ordersAtStall(s, 0, shown)).toEqual([s.delivering, order]);
    expect(ordersAtStall(s, 1, shown)).toEqual([]);
    const badges = toStaticHtml(h(StallOrders, { s, p:0, shown }));
    expect(badges.match(/data-held-order/g)).toHaveLength(2);
    expect(badges).toContain('Due today');
    expect(badges).toContain('Due Day 7');
  });

  it('pins a rival win to the right stall and never awards an all-pass order', () => {
    const before = tabletopFixture('day5');
    const won = bidOrder(before, 0, null);
    expect(ordersAtStall(won, 1)).toEqual([won.standing]);
    expect(ordersAtStall(won, 0)).toEqual([won.delivering]);
    const passed = tabletopFixture('day5');
    passed.standing!.bids = [null, 'pass', 'pass', 'pass'];
    const s = bidOrder(passed, 0, null);
    expect(s.standing).toBeNull();
    expect(s.players.flatMap((_, p) => ordersAtStall(s, p))).toEqual([s.delivering]);
  });

  it('explains a tie using cash before the winner puts down the stake', () => {
    const before = tabletopFixture('day5');
    before.players[0].cash = before.players[1].cash;
    const won = bidOrder(before, 0, 8);
    expect(bidResultWords(won, 0, false, won.standing!)).toContain("earlier in today's buying order");
  });

  it('shows the actual fruit offered, even for repeated pieces on a standing order', () => {
    const s = publicView(tabletopFixture('day5offer'), 0);
    const strip = toStaticHtml(h(TurnBar, { s, viewer:0, step:'offer', now:0 }));
    expect(strip.match(/apple-5.webp/g)).toHaveLength(3);
    expect(strip.match(/data-held-order/g)).toHaveLength(2);
    expect(strip).not.toContain('3 fruit');
  });
});
