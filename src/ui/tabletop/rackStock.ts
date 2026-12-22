import { count, freeDice, placedBy, rushSaleOf, type GameState, type Placement, type Stock } from '../../engine/game';

/**
 * The engine settles the whole day at the bell and clears placements. Rebuild
 * the pieces still waiting on customer cards from the public receipts. Match
 * each sale just once, even when a stall offered several identical pieces.
 * Delivery dice have already left stock, including on a short delivery.
 */
export function pendingReturns(s: GameState, player: number): Placement[] {
  if (s.phase !== 'reveal') return [];
  const pending: Placement[] = [];
  for (const card of s.results?.rush ?? []) {
    const offer = card.offers.find(o => o.player === player);
    if (!offer) continue;
    const left = [...offer.dice, ...(offer.out ?? [])];
    for (const sold of rushSaleOf(card, player)?.dice ?? []) {
      const index = left.findIndex(d => d.fruit === sold.fruit && d.pos === sold.pos);
      if (index !== -1) left.splice(index, 1);
    }
    for (const d of left) pending.push({ player, customer: card.customerId, fruit: d.fruit, pos: d.pos });
  }
  // Pasar Malam buys the oldest leftover of each offered fruit before the rest return.
  for (const sale of s.results?.hawker ?? []) {
    if (sale.player !== player) continue;
    const index = pending.findIndex(d => d.fruit === sale.fruit && d.pos === sale.pos);
    if (index !== -1) pending.splice(index, 1);
  }
  return pending;
}

/** Only the viewer's own projected stock belongs on the near rack. The normal
 * purchase and overnight display can be supplied as shown. Never use Classic's
 * pre-sale shelf during the Dice Rush: every offered piece is already off it. */
export function rackStock(s: GameState, player: number, settled: boolean, shown?: Stock): Stock {
  const real = s.players[player].stock;
  if (s.phase === 'stall' || s.phase === 'bid') return freeDice(s, player);
  if (s.phase !== 'reveal') return shown ?? real;
  if (settled) return real;
  const rack = { ...real };
  for (const { fruit, pos } of pendingReturns(s, player)) {
    if (rack[fruit] === real[fruit]) rack[fruit] = [...real[fruit]];
    if (rack[fruit][pos] > 0) rack[fruit][pos]--;
  }
  return rack;
}

/** Hidden rivals publish a total, not their full stock. Deduct only public
 * placements or pending returns so this number follows the same physical rack. */
export function rackCount(s: GameState, player: number, settled: boolean, shown?: number): number {
  const total = s.rackCount?.[player] ?? count(s.players[player].stock);
  if (s.phase === 'stall' || s.phase === 'bid') return Math.max(0, total - placedBy(s, player).length);
  if (s.phase !== 'reveal') return shown ?? total;
  return settled ? total : Math.max(0, total - pendingReturns(s, player).length);
}
