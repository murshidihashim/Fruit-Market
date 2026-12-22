// Compare the same transaction with only today's event removed. The engine
// still applies the stall's perk, freshness, price floors and fixed orders.
import type { FruitId, Want } from '../engine/data';
import { buyCost, effectiveMax, type GameState } from '../engine/game';
import type { Pay } from './eventChips';
import './eventPrice.css';

export interface Quote { price: number; beforeEvent?: number }

function quoted(price: number, before: number): Quote {
  return price === before ? { price } : { price, beforeEvent: before };
}

export function wholesalePrice(s: GameState, p: number, f: FruitId, pos: number, free = false): Quote {
  if (free) return { price: 0 };
  const price = buyCost(s, p, f, pos);
  return s.event?.cost || s.event?.costFruit?.[f]
    ? quoted(price, buyCost({ ...s, event: null }, p, f, pos)) : { price };
}

export function customerPrice(s: GameState, w: Want, generous?: boolean): Quote {
  const price = effectiveMax(s, w, generous);
  return s.event?.priceAll || s.event?.price?.[w.fruit]
    ? quoted(price, effectiveMax({ ...s, event: null }, w, generous)) : { price };
}

/** Both views use green for a better deal to the stall. Arrows point in the direction of the actual price. */
export function eventTag({ price, beforeEvent }: Quote, pay: Pay) {
  if (beforeEvent === undefined) return undefined;
  return pay + (price > beforeEvent ? '-up' : '-down');
}

export function eventWords({ price, beforeEvent }: Quote): string {
  if (beforeEvent === undefined) return '';
  return `, ${price > beforeEvent ? 'up' : 'down'} from $${beforeEvent} due to today's event`;
}

export function CustomerTag({ quote, showPrevious }: { quote: Quote; showPrevious?: boolean }) {
  return <>
    {showPrevious && quote.beforeEvent !== undefined && <del>${quote.beforeEvent}</del>}
    <b data-event-price={eventTag(quote, 'customer')}>${quote.price}</b>
  </>;
}
