import { diceAction } from '../engine/ai';
import { FRUITS } from '../engine/data';
import {
  canPassOffer, cardPrice, diceRules, freeDice, legalCustomers, placeCard, placeDie,
  type GameState, type Placement,
} from '../engine/game';

type Piece = Omit<Placement, 'player'>;

// The computer may prefer to hold back for tomorrow. Auto offer instead uses
// any remaining eligible fruit, oldest first, at the best available limit.
function fillGap(s: GameState, player: number): Piece | null {
  const rack = freeDice(s, player);
  for (const fruit of FRUITS) {
    for (const [pos, n] of rack[fruit].entries()) {
      if (!n) continue;
      const cards = legalCustomers(s, player, fruit, pos);
      if (!cards.length) continue;
      const limit = (id: number) => cardPrice(s, placeCard(s, id)!, fruit);
      const customer = cards.reduce((a, b) => limit(b) > limit(a) ? b : a);
      return { customer, fruit, pos };
    }
  }
  return null;
}

/** Additional placements for this turn only. Keep manual offers in place.
 * The caller can review or edit the result before deciding to finish. */
export function autoOffer(s: GameState, player: number): Piece[] {
  if (!s.players[player] || canPassOffer(s, player) || diceRules(s.config).offerTurns !== 'once') return [];
  const additions: Piece[] = [];
  let draft = s;
  // Each step consumes one free piece in a copy. diceAction weighs public
  // offers and any standing order, without looking at private rival data.
  for (;;) {
    const suggestion = diceAction(draft, player);
    const next = suggestion?.kind === 'place' ? suggestion : fillGap(draft, player);
    if (!next) return additions;
    const { customer, fruit, pos } = next;
    draft = placeDie(draft, player, customer, fruit, pos);
    additions.push({ customer, fruit, pos });
  }
}
