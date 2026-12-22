import { useLayoutEffect, useRef } from 'preact/hooks';
import { FRUIT, ORDER_CARDS } from '../engine/data';
import type { GameState, Standing } from '../engine/game';
import type { OrderShow } from './game/dayBeats';
import { moveMs } from './motion';
import { printCard } from './tabletop/printIndex';
import './orderCards.css';

const name = (o: Standing) => ORDER_CARDS[o.card].name;

export function OrderDeck() {
  return <span class="so-deck"><img data-order-deck="" alt="Standing order deck" src={printCard('back','order')} draggable={false}/></span>;
}

/** The game has already charged the stake during the sealed reveal. Only show
 * the new card at the winning stall once the payment is shown. An older order
 * can still be due, even at that same stall. */
export function ordersAtStall(s: GameState, p: number, shown?: OrderShow | null) {
  return [s.delivering, s.standing].filter((o): o is Standing => !!o && o.holder === p && o.price !== null &&
    !(shown && shown.stage !== 'paid' && o.card === shown.order.card && o.due === shown.order.due));
}

export function StallOrders({ s, p, shown }: { s: GameState; p: number; shown?: OrderShow | null }) {
  const orders = ordersAtStall(s, p, shown);
  if (!orders.length) return null;
  return <span class="so-stall">
    {orders.map(o => {
      const label = s.players[p].name + ' · ' + name(o) + ' · ' + o.qty + ' ' + FRUIT[o.fruit].plural.toLowerCase()
        + ' at $' + o.price + ' each · Due ' + (o.due === s.day ? 'today' : 'Day ' + o.due);
      return <img key={o.card} data-held-order={o.card} src={printCard('order',name(o))} title={label} alt={label} draggable={false} />;
    })}
  </span>;
}

/** Move the actual face between the deck, bid panel and winning stall. Measure
 * in the board's local coordinates since the large table is scaled to fit. */
export function OrderDraw({ order, stage }: { order: Standing; stage?: OrderShow['stage'] }) {
  const card = useRef<HTMLSpanElement>(null);
  const id = order.card;
  useLayoutEffect(() => {
    const node = card.current;
    const won = stage === 'paid';
    const duration = moveMs(won ? 390 : 880);
    if (!node || !duration || (stage && !won) || !node.animate) return;
    const other = node.closest('.pc-stage, .fm-portrait')?.querySelector(won ? '[data-held-order="' + id + '"]' : '[data-order-deck]');
    if (!other) return;
    const a = node.getBoundingClientRect();
    const b = other.getBoundingClientRect();
    if (!a.width || !b.width) return;
    const unit = node.offsetWidth / a.width;
    const x = (b.x + b.width / 2 - a.x - a.width / 2) * unit;
    const y = (b.y + b.height / 2 - a.y - a.height / 2) * unit;
    const endpoint = 'translate(' + x + 'px,' + y + 'px) scale(' + b.width / a.width + ')';
    const flight = node.animate(won ? [
      { transform: 'scale(1)' }, { transform: endpoint + ' rotate(7deg)', offset: .97, opacity: 1 }, { transform: endpoint + ' rotate(7deg)', opacity: 0 },
    ] : [
      { transform: endpoint + ' rotate(-7deg) rotateY(180deg)', offset: 0 },
      { transform: endpoint + ' rotate(-7deg) rotateY(180deg)', offset: .12 },
      { transform: 'translate(' + x*.49 + 'px,' + y*.52 + 'px) rotate(-10deg) rotateY(155deg)', offset: .33 },
      { transform: 'scale(1.09) rotate(4deg) rotateY(0deg)', offset: .74 },
      { transform: 'scale(1)' },
    ], { duration, easing: 'ease-in-out', fill: 'both' });
    const arrival = won ? other.animate([{opacity:0}, {opacity:0, offset:.95}, {opacity:1}], {duration}) : null;
    return () => { flight.cancel(); arrival?.cancel(); };
  }, [id, stage]);
  return <span ref={card} class="so-draw">
    <img src={printCard('order',name(order))} alt={name(order)} draggable={false}/>
    <img src={printCard('back','order')} alt="" draggable={false}/>
  </span>;
}
