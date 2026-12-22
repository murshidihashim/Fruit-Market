import { FRUIT } from '../engine/data';
import type { Customer, GameState } from '../engine/game';
import { posterLines } from './dicePoster';
import type { BoardOffer } from './diceSell';
import { fruitIcon } from './tabletop/assets';
import './offerCounts.css';

/** Count public pieces, not stalls. Two stalls offering the same fruit compete
 * for the same demand, so keep the real count even when it exceeds the order. */
export function OfferCounts({ s, card, offers }: {
  s: GameState; card: Customer; offers: BoardOffer[];
}) {
  const pieces = offers.flatMap(o => o.dice);
  return <span class="offer-counts">
    {posterLines(s, card).map(({ fruit, qty }) => {
      const n = pieces.filter(d => d.fruit === fruit).length;
      const label = `${FRUIT[fruit].name}, ${n} offered, ${qty} wanted`;
      return <span key={fruit} role="img" aria-label={label} title={label}
        class={!n ? 'no-fruit' : n > qty ? 'contested-fruit' : 'has-fruit'}>
        <img src={fruitIcon(fruit)} alt="" draggable={false} />
        <b>{n}</b>/{qty}
      </span>;
    })}
  </span>;
}
