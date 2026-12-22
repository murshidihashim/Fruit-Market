// One journey per public fruit. The board supplies the positions, the receipts
// decide what travelled. Never inspect another stall's private rack or prices.
import type { FruitId } from '../../engine/data';
import type { GameState, Placement, RushCard, RushSale, Stock } from '../../engine/game';
import * as A from '../anim';
import { rackPieces } from '../gem';
import { coinFace, pieceImage } from '../tabletop/assets';
import { pendingReturns } from '../tabletop/rackStock';

export const portraitTable = () => import.meta.env.MODE !== 'single' && typeof document !== 'undefined'
  ? document.querySelector<HTMLElement>('.game.fm-portrait') : null;
const board = () => !A.isReduced() && !A.hurried() ? portraitTable() : null;
const conceal = (node: Element) => node.animate([{ opacity:0 }, { opacity:0 }], { fill:'both' });

const seat = (el: HTMLElement, p: number) => el.querySelector<HTMLElement>(`[data-a="turn-${p}"]`);
const offer = (el: HTMLElement, o: Placement) =>
  [...el.querySelectorAll<HTMLElement>(`[data-offer="${o.customer}:${o.player}:${o.fruit}:${o.pos}"]`)];
const own = (el: HTMLElement, o: Placement) =>
  [...el.querySelectorAll<HTMLElement>(`.sl-pick [data-a="dd-die-${o.fruit}-${o.pos}"]`)];

// Rows wider than three cards scroll on phones. Move only that row (never
// the whole document) before measuring a rival's placement or the next sale.
function revealColumn(node: HTMLElement) {
  const row = node.closest<HTMLElement>('.dp-row.scrolls');
  const col = node.closest<HTMLElement>('.dp-col');
  if (!row || !col) return;
  const frame = row.getBoundingClientRect();
  const card = col.getBoundingClientRect();
  if (card.left < frame.left) row.scrollLeft -= frame.left - card.left;
  else if (card.right > frame.right) row.scrollLeft += card.right - frame.right;
}

interface Flight {
  src: string;
  from: A.Box | null;
  to: A.Box | null;
  size?: number;
  duration?: number;
  delay?: number;
  vanish?: boolean;
}

// A purchase or placement can replace both endpoints in the same render.
// Work from the two snapshots and draw on the table's unclipped effects layer.
async function fly(el: HTMLElement, f: Flight) {
  const layer = el.querySelector<HTMLElement>('.fx-layer');
  if (!layer || !f.from || !f.to || !el.isConnected || A.hurried() || A.isReduced()) return;
  const bounds = layer.getBoundingClientRect();
  const centre = (b: A.Box) => ({ x: b.left + b.width / 2 - bounds.left, y: b.top + b.height / 2 - bounds.top });
  const from = centre(f.from), to = centre(f.to);
  const size = f.size ?? 38;
  const sprite = document.createElement('img');
  sprite.src = f.src;
  sprite.alt = '';
  sprite.className = 'portrait-flight';
  sprite.style.cssText = `position:absolute;left:-${size/2}px;top:-${size/2}px;width:${size}px;height:${size}px;object-fit:contain;filter:drop-shadow(1px 4px 2px rgb(0 0 0 / .28))`;
  const duration = A.ms(f.duration ?? A.BEAT.piece.fly);
  const delay = A.moveMs(f.delay ?? 0);
  const frames = A.flightFrames(from, to, { path:'low', arc: 12, endScale: f.vanish ? .14 : .95, fade: f.vanish });
  // Even a straight vertical move should read as a piece lifted by hand.
  const bend = (from.x < bounds.width / 2 ? 1 : -1) * Math.min(30, Math.abs(to.y - from.y) / 7);
  for (const frame of frames) {
    const t = Number(frame.offset);
    frame.transform = `translateX(${4 * t * (1 - t) * bend}px) ${frame.transform} rotate(${Math.sin(t * 2 * Math.PI) * 11}deg)`;
  }
  layer.appendChild(sprite);
  try {
    sprite.animate(frames, { duration, delay, easing: A.EASE.travel, fill:'both' });
    await A.timer(delay + duration + A.FRAME);
  } finally {
    sprite.remove();
  }
}

// Match copies one by one. A move can remove a piece from the middle, and
// Auto offer may add several identical pieces on different cards in one beat.
export function changedOffers(before: Placement[], after: Placement[]) {
  const removed = before.slice();
  const added = after.filter(o => {
    const i = removed.findIndex(p => p.customer === o.customer && p.player === o.player && p.fruit === o.fruit && p.pos === o.pos);
    if (i === -1) return true;
    removed.splice(i, 1);
    return false;
  });
  return { added, removed };
}

export function offerJourney(prev: GameState, next: GameState, viewer: number) {
  if (prev.phase !== 'stall' || next.phase !== 'stall' || prev.day !== next.day) return;
  const el = board();
  if (!el) return;
  const { added, removed } = changedOffers(prev.placements ?? [], next.placements ?? []);
  const back = !added.length;
  const changes = back ? removed : added;
  if (!changes.length) return;
  const used = new Set<HTMLElement>();
  const distinct = (nodes: HTMLElement[]) => {
    const slot = nodes.reverse().find(n => !used.has(n));
    if (slot) used.add(slot);
    return slot;
  };
  const flights = changes.map(o => {
    const source = removed.find(p => p.player === o.player && p.fruit === o.fruit && p.pos === o.pos);
    const from = source ? distinct(offer(el, source)) : viewer === o.player ? distinct(own(el,o)) : seat(el,o.player);
    return { o, from:A.boxOf(from) };
  });
  return async () => {
    await Promise.resolve();
    if (!el.isConnected || A.hurried() || A.isReduced()) return;
    used.clear();
    const moves = flights.map(({o,from}) => ({
      o, from, target: back ? viewer === o.player ? distinct(own(el,o)) : seat(el,o.player) : distinct(offer(el,o)),
    }));
    // Scroll once, before measuring any destination in the batch.
    const first = moves.find(m => m.target)?.target;
    if (!back && first) revealColumn(first);
    await Promise.all(moves.map(async ({o,from,target}, i) => {
      if (!from || !target) return;
      const mask = back && o.player !== viewer ? null : conceal(target);
      try {
        await fly(el, { from, to:A.boxOf(target), src:pieceImage(o.fruit, o.pos + 1), delay:i*A.BEAT.stock.gap });
      } finally { mask?.cancel(); }
    }));
  };
}

interface Purchase {
  f: FruitId; pos: number; onRack: number; take: boolean; player: number; viewer: number;
  stock: Stock; delay: number; copy: number;
}

// Retain the original cash/quantity update at lift-off. A sorted rack can
// insert into an occupied slot, so conceal the new piece until it lands.
export function purchaseJourney(p: Purchase, commit: () => void): Promise<void> | undefined {
  const el = board();
  if (!el) return;
  const bin = el.querySelector(`[data-crate="${p.f}-${p.pos}"]`) ?? el.querySelector(`[data-a="m-${p.f}-${p.pos}"]`);
  const slot = p.player === p.viewer ? rackPieces(p.stock)
    .map((d, i) => d.f === p.f && d.pos === p.onRack ? i : -1).filter(i => i >= 0).reverse()[p.copy] : -1;
  const rack = () => el.querySelectorAll<HTMLElement>('.my-stall .dice-rack-pc')[slot];
  const place = slot >= 0 ? rack() : seat(el, p.player);
  if (!bin || !place) return;
  const crate = A.boxOf(bin), spot = A.boxOf(place);
  return (async () => {
    if (p.delay) await A.wait(p.delay);
    commit();
    if (!el.isConnected || A.hurried() || A.isReduced()) return;
    await Promise.resolve();
    const dest = p.take && slot >= 0 ? rack() : null;
    const mask = dest ? conceal(dest) : null;
    try {
      await fly(el, { from:p.take ? crate : spot, to:p.take ? A.boxOf(dest) ?? spot : crate,
        src:pieceImage(p.f, p.pos + 1), duration:slot < 0 ? A.FEEL.travel : A.BEAT.piece.fly });
    } finally {
      mask?.cancel();
    }
  })();
}

// Pick a distinct copy of each sold piece. Leave all the others on the card
// until the last customer and any delivery have finished.
export async function sellPieces(card: RushCard, sales: RushSale[]) {
  const el = board();
  if (!el || !sales.length) return;
  const poster = el.querySelector<HTMLElement>(`.sl-cards .dp-card[data-c="${card.customerId}"]`);
  if (!poster) return;
  revealColumn(poster);
  const target = A.boxOf(poster);
  if (!target) return;
  const taken = new Set<HTMLElement>();
  const jobs: Promise<void>[] = [];
  const masks: Animation[] = [];
  for (const sale of sales) for (const d of sale.dice) {
    const piece = offer(el, { ...d, player:sale.player, customer:card.customerId }).find(x => !taken.has(x));
    if (!piece) continue;
    taken.add(piece);
    masks.push(conceal(piece));
    jobs.push(fly(el, { from:A.boxOf(piece), to:target, src:pieceImage(d.fruit, d.pos + 1),
      duration:A.BEAT.stock.fly, delay:jobs.length * A.BEAT.stock.gap, vanish:true }));
  }
  try { await Promise.all(jobs); } finally { masks.forEach(m => m.cancel()); }
}

// The coin represents the payment, whose exact amount stays on the receipt.
export function saleCoin(card: RushCard, player: number, amount: number) {
  const el = board();
  if (!el || amount <= 0) return;
  const from = A.boxOf(el.querySelector(`.sl-cards .dp-card[data-c="${card.customerId}"]`));
  const to = A.boxOf(el.querySelector(`[data-a="p${player}-cash"]`));
  if (!from || !to) return;
  const coin = [50,10,5,1].find(v => amount >= v) ?? 1;
  return fly(el, { from, to, src:coinFace(coin), size:32, duration:A.FEEL.coin });
}

export async function returnPieces(s: GameState, viewer: number) {
  const el = board();
  if (!el || viewer < 0 || !s.players[viewer]) return;
  const slots = el.querySelectorAll<HTMLElement>('.sl-shelf .dice-rack-pc');
  if (!slots.length) return;
  const stock = rackPieces(s.players[viewer].stock);
  const usedSlots = new Set<number>();
  const used = new Set<HTMLElement>();
  const masks: Animation[] = [];
  const jobs: Promise<void>[] = [];
  for (const o of pendingReturns(s, viewer)) {
    const source = offer(el, o).find(x => !used.has(x));
    const i = stock.findIndex((d, i) => !usedSlots.has(i) && d.f === o.fruit && d.pos === o.pos);
    if (!source || !slots[i]) continue;
    used.add(source);
    usedSlots.add(i);
    masks.push(conceal(source));
    jobs.push(fly(el, { from:A.boxOf(source), to:A.boxOf(slots[i]), src:pieceImage(o.fruit, o.pos + 1),
      delay:jobs.length * A.BEAT.stock.gap }));
  }
  try { await Promise.all(jobs); } finally { masks.forEach(m => m.cancel()); }
}
