import { describe, expect, it } from 'vitest';
import { changedOffers } from '../src/ui/portrait/flights';
import { offerId, planMoves, pose, returnIds, type Tile } from '../src/ui/tabletop/pieceMotion';

const stalls = new Map([['1', { x: 710, y: 80 }]]);
const frame = (phase: string, ...tiles: Tile[]) => ({ day: '1', phase, tiles, stalls });
const tray: Tile = { zone: 'tray', id: 'tray', name: 'apple', angle: 0, x: 800, y: 720, size: 50 };
const rack: Tile = { ...tray, zone: 'rack', owner: '0', id: 'rack', x: 400, y: 900, size: 76 };
const own: Tile = { ...rack, zone: 'offer', id: offerId(0, 7, 'apple', 5, 0), x: 950, y: 520 };
const rival: Tile = { ...own, owner: '1', id: offerId(1, 7, 'apple', 5, 0), y: 400 };

describe('Tabletop fruit movement', () => {
  it('moves a non-last piece straight between cards, without a detour through the rack', () => {
    const next = { ...own, id: offerId(0, 9, 'apple', 5, 0), x: 1200 };
    const moves = planMoves(frame('stall', own, rival), frame('stall', rival, next), [], 0, 1).filter(m => m.from);
    expect(moves).toHaveLength(1);
    expect(moves[0].from).toEqual(own);
    expect(moves[0].to).toEqual(next);
    const a = { customer:7, player:0, fruit:'apple' as const, pos:5 };
    const b = { ...a, customer:9 };
    const c = { ...a, player:1 };
    expect(changedOffers([a,c,a],[c,a,b])).toEqual({ removed:[a], added:[b] });
    expect(changedOffers([a,c],[c])).toEqual({ removed:[a], added:[] });
    expect(changedOffers([c],[c,a,a,b])).toEqual({ removed:[], added:[a,a,b] });
  });

  it('buys from the matching crate even when the sample count stays the same', () => {
    const older = { ...tray, id: 'older', angle: -1, x: 860 };
    const bought: Tile = { ...rival, zone: 'bought', id: 'bought', size: 25 };
    const moves = planMoves(frame('buy', tray, older), frame('buy', tray, older, rack, bought), [], 0, 1);
    const flights = moves.filter(m => m.from);
    expect(flights.map(m => m.from)).toEqual([tray, tray]);
    expect(flights.map(m => m.to)).toEqual([rack, bought]);
    expect(flights[1].start).toBeGreaterThan(flights[0].start);
    const [undo] = planMoves(frame('buy', rack), frame('buy', tray), [], 0, 1).filter(m => m.from);
    expect(undo.from).toEqual(rack);
    expect(undo.to).toMatchObject({ x: tray.x, y: tray.y, size: 0 });
  });

  it('finishes the last public purchase during the walk-in flip without revealing the rival rack', () => {
    const bought: Tile = { ...rival, zone: 'bought', id: 'last', size: 25 };
    const close = frame('buy', tray, bought);
    const [flight] = planMoves(frame('buy', tray), close, [], 0, 1).filter(m => m.from);
    const halfway = flight.duration / 2;
    const [landing] = planMoves(close, frame('stall'), [flight], halfway, 1);
    expect(pose(landing, halfway)).toEqual(pose(flight, halfway));
    expect(pose(landing, flight.duration)).toMatchObject({ size: 0, moving: false });
    expect(planMoves(frame('stall'), frame('stall'), [landing], flight.duration, 1)).toEqual([]);
  });

  it('uses each stall as the source of its own pieces and reverses the move on undo', () => {
    const start = frame('stall', rack);
    const placed = frame('stall', rival, own);
    const [other, mine] = planMoves(start, placed, [], 0, 1);
    expect(other.from).toMatchObject(stalls.get('1')!);
    expect(other.to).toEqual(rival);
    expect(mine.from).toEqual(rack);
    expect(mine.to).toEqual(own);
    const [back] = planMoves(placed, frame('stall', rack, rival), [], 0, 1);
    expect(back.from).toEqual(own);
    expect(back.to).toEqual(rack);
  });

  it('takes the sold copy off the card and sends only designated unsold copies back after the Rush', () => {
    const sold = { ...own, id: offerId(0, 7, 'apple', 5, 1), x: 1030 };
    const bell = frame('reveal', own, rival, sold);
    const served = frame('reveal', own, rival);
    const moves = planMoves(bell, served, [], 0, 1);
    const flights = moves.filter(m => m.from);
    expect(flights).toHaveLength(1);
    expect(flights[0].from).toEqual(sold);
    expect(flights[0].to).toMatchObject({ size: 0, x: sold.x });
    expect(planMoves(served, served, moves, 1, 1)).toContain(flights[0]);
    const returns = new Set(returnIds([0, 1].map(player => ({ player, customer: 7, fruit: 'apple', pos: 5 }))));
    const [back, away] = planMoves(served, { ...frame('reveal', rack), returns }, moves, 2000, 1);
    expect(back.from).toEqual(own);
    expect(back.to).toEqual(rack);
    expect(away.from).toEqual(rival);
    expect(away.to).toMatchObject({ ...stalls.get('1'), size: 0 });
  });

  it('keeps the return identities distinct across repeated pieces, customers and stalls', () => {
    const apple = { player: 0, customer: 7, fruit: 'apple' as const, pos: 5 };
    expect(returnIds([apple, { ...apple, player: 1 }, { ...apple, customer: 8 }, apple])).toEqual([
      own.id, rival.id, offerId(0, 8, 'apple', 5, 0), offerId(0, 7, 'apple', 5, 1),
    ]);
  });

  it('keeps a flight on redraw and starts an interrupted undo where the piece is visible', () => {
    const start = frame('stall', rack);
    const placed = frame('stall', own);
    const [flight] = planMoves(start, placed, [], 0, 1);
    const now = flight.duration / 2;
    const halfway = pose(flight, now);
    expect(halfway.hop).toBeGreaterThan(0);
    expect(planMoves(placed, placed, [flight], now, 1)).toEqual([flight]);
    const [back] = planMoves(placed, start, [flight], now, 1);
    expect(back.from).toMatchObject({ x: halfway.x, y: halfway.y - halfway.hop, size: halfway.size });
    expect(pose(back, back.start + back.duration)).toEqual({ ...rack, hop: 0, moving: false });
  });

  it('snaps to the new table on first draw, a new day or reduced motion', () => {
    const start = frame('stall', rack);
    const end = frame('stall', own);
    const running = planMoves(start, end, [], 0, 1);
    for (const moves of [
      planMoves(undefined, end, [], 1, 1),
      planMoves(start, { ...end, day: '2' }, running, 1, 1),
      planMoves(start, end, running, 1, 0),
    ]) {
      expect(moves).toHaveLength(1);
      expect(pose(moves[0], 1)).toEqual({ ...own, hop: 0, moving: false });
    }
  });
});
