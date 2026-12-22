import type { FruitId } from '../../engine/data';
import type { Placement } from '../../engine/game';
import { BEAT, FEEL } from '../motion';

export type Zone = 'tray' | 'rack' | 'bought' | 'offer';
interface Point { x: number; y: number }
export interface Tile extends Point {
  id: string;
  name: FruitId;
  size: number;
  angle: number;
  zone: Zone;
  owner?: string;
}
export interface Motion { to: Tile; from?: Tile; start: number; duration: number; lift: number; hideOnArrival?: boolean }
export const offerId = (p: number, card: number, fruit: FruitId, pos: number, copy: number) =>
  `offer-${p}-${card}-${fruit}-${pos}-${copy}`;

// Use only public offers. A receipt can include both a sale and an identical
// unsold piece. The copies still on the card are always numbered from zero.
export function returnIds(pieces: Placement[]) {
  const copies = new Map<string, number>();
  return pieces.map(({ player, customer, fruit, pos }) => {
    const first = offerId(player, customer, fruit, pos, 0);
    const copy = copies.get(first) ?? 0;
    copies.set(first, copy + 1);
    return offerId(player, customer, fruit, pos, copy);
  });
}

export function pose(m: Motion, now: number) {
  const { from, to, start, duration, lift } = m;
  if (!from || now >= start + duration) return { ...to, size: m.hideOnArrival ? 0 : to.size, hop: 0, moving: false };
  const t = Math.max(0, (now - start) / duration);
  const f = t * t * (3 - 2 * t);
  const arc = Math.sin(t * Math.PI);
  const hop = lift * arc;
  return {
    ...to,
    x: from.x + (to.x - from.x) * f,
    y: from.y + (to.y - from.y) * f,
    size: from.size + (to.size - from.size) * f + hop * .32,
    angle: from.angle + (to.angle - from.angle) * f + hop * .004,
    hop, moving: true,
  };
}

interface Frame {
  tiles: Tile[];
  phase: string;
  day: string;
  stalls: Map<string, Point>;
  returns?: Set<string>;
}
const matches = (a: Tile, b: Tile) => a.name === b.name && a.angle === b.angle;

/** Match physical pieces across two consecutive public projections. No flights
 * on an initial load, viewer change, resize, or a motion-free redraw. */
export function planMoves(before: Frame | undefined, after: Frame, running: Motion[], now: number, speed: number): Motion[] {
  const still = (to: Tile) => ({ to, start: now, duration: 0, lift: 0 });
  if (!before || !speed || before.day !== after.day) return after.tiles.map(still);
  const old = new Map(before.tiles.map(t => [t.id, t]));
  const current = new Map(after.tiles.map(t => [t.id, t]));
  const prior = new Map(running.map(m => [m.to.id, m]));
  const departed = before.tiles.filter(t => !current.has(t.id));
  const taken = new Set<Tile>();
  const moving: Motion[] = [];
  const buying = before.phase === 'buy' && after.phase === 'buy';
  const returning = (t: Tile) => after.phase === 'stall' || after.returns?.has(t.id);
  const at = (tile: Tile) => {
    const last = prior.get(tile.id);
    if (!last) return tile;
    const p = pose(last, now);
    return { ...tile, x: p.x, y: p.y - p.hop, size: p.size, angle: p.angle };
  };
  let arrivals = 0;
  function travel(from: Tile, to: Tile, stagger = false) {
    const gap = stagger ? Math.min(5, arrivals++) * BEAT.stock.gap : 0;
    const distance = Math.hypot(to.x - from.x, to.y - from.y);
    const duration = Math.min(BEAT.piece.fly, FEEL.travel + distance * .24);
    moving.push({ from, to, start: now + speed * gap, duration: speed * duration, lift: Math.min(64, distance * .15) });
  }
  for (const to of after.tiles) {
    const same = old.get(to.id);
    if (same && matches(same, to)) {
      const last = prior.get(to.id);
      if (same.x === to.x && same.y === to.y && same.size === to.size) {
        moving.push(last && now < last.start + last.duration ? last : still(to));
      } else {
        moving.push({ from: at(same), to, start: now, duration: speed * BEAT.stock.fly, lift: 5 });
      }
      continue;
    }
    // A crate may show only three samples even if the lorry brought twelve.
    if (buying && (to.zone === 'rack' || to.zone === 'bought')) {
      const bin = before.tiles.filter(t => t.zone === 'tray' && matches(t, to));
      if (bin.length) { travel(bin[bin.length - 1], to, true); continue; }
    }
    if (to.zone === 'offer' || to.zone === 'rack') {
      const source = departed.find(t => !taken.has(t) && t.owner === to.owner && matches(t, to)
        && (to.zone === 'offer' ? t.zone === 'rack' || (t.zone === 'offer' && after.phase === 'stall') : t.zone === 'offer' && returning(t)));
      if (source) { taken.add(source); travel(at(source), to, true); continue; }
      // Private rival stock is never needed. A public offer leaves its stall.
      const origin = to.owner && after.stalls.get(to.owner);
      if (origin && to.zone === 'offer' && before.phase === 'stall') {
        travel({ ...to, ...origin, size: 40 }, to, true);
        continue;
      }
    }
    moving.push(still(to));
  }
  for (const piece of departed) {
    if (taken.has(piece)) continue;
    const from = at(piece);
    if (buying && (piece.zone === 'rack' || piece.zone === 'bought')) {
      const bin = after.tiles.filter(t => t.zone === 'tray' && matches(t, piece)).pop();
      if (bin) travel(from, { ...piece, x: bin.x, y: bin.y, size: 0 });
    }
    if (piece.zone !== 'offer') continue;
    const seat = piece.owner && after.stalls.get(piece.owner);
    if (seat && returning(piece)) {
      travel(from, { ...piece, ...seat, size: 0 }, true);
    } else if (after.phase === 'reveal') {
      // The customer takes a sold piece off the table, never via the rack.
      moving.push({ from, to: { ...piece, y: piece.y - 35, size: 0 }, start: now, duration: speed * FEEL.travel, lift: 12 });
    }
  }
  // Receipt and cash updates may redraw the table while a piece is leaving.
  // A buyer's final batch can still be travelling as the walk-ins turn over.
  // Finish only the flights already visible, then clear the purchase display.
  for (const last of running) {
    if (current.has(last.to.id) || now >= last.start + last.duration) continue;
    if (!last.to.size) moving.push(last);
    else if (last.to.zone === 'bought' && after.phase === 'stall') moving.push({ ...last, hideOnArrival: true });
  }
  return moving;
}
