// Phone rendering of the public offers. All input comes from the existing seat
// projection. A card cannot expose a rival's ask (or a result) before its beat.
import { useState } from 'preact/hooks';
import { FRUIT, STAGE_WORD, lookOf, stageAt, type FruitId } from '../../engine/data';
import { count, fruitPriceMax, minAsk, rackHidden, ranking, rushSaleOf, rushSales, saleExtras, shelfSize,
  type Customer, type FruitPrices, type GameState, type RushCard, type RushOffer } from '../../engine/game';
import { OfferCounts } from '../offerCounts';
import { OfferedPiece, type OfferHand } from '../offerHand';
import { TrapBox } from '../focusTrap';
import { Rack } from '../gem';
import { fruits, pieceImage, priceLeaf, seatColor } from '../tabletop/assets';
import { printCard } from '../tabletop/printIndex';
import { pendingReturns, rackStock } from '../tabletop/rackStock';
import { dieWords, type BoardOffer } from '../diceSell';
import { posterLines } from '../dicePoster';
import './contest.css';

type View = { s: GameState; viewer: number; shared: boolean };
const name = ({ s, viewer, shared }: View, p: number) => p === viewer && !shared ? 'You' : s.players[p].name;
const fruitName = (f: FruitId, n: number) => (n === 1 ? FRUIT[f].name : FRUIT[f].plural).toLowerCase();
const tag = (d: { fruit: FruitId; pos: number }) => STAGE_WORD[stageAt(d.fruit, d.pos)];
const sheet = (p: number) => ({ '--stall-ink':seatColor(p) });
interface Group extends BoardOffer { price?: number; out?: number }

// Only remove sold copies, in particular when two identical fruit competed.
// Until the card is served its receipt must not sort the winner to the top.
export function fruitOnCard(s: GameState, r: RushCard, opened: boolean, resolved: boolean): Group[] {
  return s.order.flatMap(player => {
    const offer = r.offers.find(o => o.player === player);
    if (!offer) return [];
    const dice = [...offer.dice, ...(offer.out ?? [])];
    if (resolved) for (const d of rushSaleOf(r, player)?.dice ?? []) {
      const i = dice.findIndex(v => v.pos === d.pos && v.fruit === d.fruit);
      if (i >= 0) dice.splice(i, 1);
    }
    const price = opened && !resolved ? offer.ask : undefined;
    return dice.length ? [{ player, dice, price, out: opened ? offer.out?.length : undefined }] : [];
  });
}

type CardProps = View & { hand?: OfferHand; card: Customer; offers: Group[]; r?: RushCard; served?: boolean;
  done?: boolean; onPlace?: () => void; inspect: () => void; label?: string; showSlot?: boolean };
export function FruitTray(props: CardProps) {
  const { s, card, offers, viewer, served, r, done, onPlace, inspect, label, showSlot } = props;
  const groups = done ? [] : offers;
  const own = props.hand && groups.find(o => o.player === viewer);
  const inspectable = own ? groups.filter(o => o !== own) : groups;
  const sales = served && r ? rushSales(r) : [];
  const sold = sales.reduce((v, x) => v + x.paid + saleExtras(x), 0);
  const title = lookOf(card.name).title;
  const slot = !!onPlace || (showSlot && !groups.some(o => o.player === viewer));
  const detail = groups.map(o => name(props, o.player) + ', ' + o.dice.map(d => dieWords(d.fruit,d.pos)).join(', ')).join('. ');
  return <div class={'pt-tray' + (groups.length + Number(slot) > 3 ? ' many' : '')}
    data-a={s.phase === 'bid' ? 'dd-line-' + card.id : undefined} aria-label={label}>
    {served && <button class={'pt-paid' + (groups.length ? ' pt-part' : '')} type="button" data-a={r?.winner !== null ? 'dd-res-' + card.id : undefined} onClick={e => { e.stopPropagation(); inspect(); }}>
      {sales.length ? <><b>Sold ${sold}</b>{sales.map(x =>
        <span key={x.player} style={sheet(x.player)}>{name(props,x.player)} +${x.paid + saleExtras(x)}</span>)}</> : 'No sale'}
    </button>}
    {served && groups.length > 0 && <b class="pt-unsold">Unsold</b>}
    {s.phase === 'stall' && <OfferCounts s={s} card={card} offers={groups} />}
    {own && props.hand && <div data-a={'dd-of-' + card.id + '-' + viewer} style={sheet(viewer)} class={'pt-stall pt-own' + (own.dice.length === 1 ? ' one' : '')}>
      <span class="pt-pieces">{own.dice.map((d,i) =>
        <OfferedPiece hand={props.hand!} from={card.id} fruit={d.fruit} pos={d.pos} copy={i}>
          <img draggable={false} data-offer={[card.id,viewer,d.fruit,d.pos].join(':')} src={pieceImage(d.fruit,d.pos+1)} alt="" />
        </OfferedPiece>)}</span>
      <button type="button" class="pt-owner" aria-label={'Inspect offers for ' + title} onClick={e => { e.stopPropagation(); inspect(); }}>{name(props,viewer)}</button>
    </div>}
    {inspectable.length > 0 && <button type="button" class="pt-stack" aria-label={title + '. ' + detail + '. Inspect offers'} data-a={'dd-rivals-' + card.id}
      onClick={e => { e.stopPropagation(); inspect(); }}>
      {[...inspectable].sort((a,b) => Number(a.player === viewer) - Number(b.player === viewer)).map(o =>
        <span key={o.player} data-a={'dd-of-' + card.id + '-' + o.player} style={sheet(o.player)} class={'pt-stall' + (o.dice.length === 1 ? ' one' : '')}>
          <span class="pt-pieces">{o.dice.map(d => <img draggable={false} data-offer={[card.id,o.player,d.fruit,d.pos].join(':')} src={pieceImage(d.fruit,d.pos+1)} alt={dieWords(d.fruit,d.pos)} />)}</span>
          <b>{name(props,o.player)}{o.price !== undefined && <small>{o.out === o.dice.length ? 'Over limit' : '$' + o.price + (o.dice.length > 1 ? ' total' : '')}</small>}</b>
        </span>)}
    </button>}
    {served && groups.length > 0 && <span class="pt-hold">Held until the end</span>}
    {slot && (onPlace
      ? <button type="button" class="sl-tray lit pt-slot" data-a={'dd-tray-' + card.id} aria-label={'Place fruit on ' + title} onClick={e => { e.stopPropagation(); onPlace(); }}>Place here</button>
      : <span class="pt-slot" data-a={'dd-tray-' + card.id}>Your offer</span>)}
    {!served && !groups.length && !slot && <span class="pt-empty">{s.phase === 'stall' ? 'No offers yet' : 'No offers'}</span>}
  </div>;
}

export function OfferDetails(props: View & { card: Customer; offers: Group[]; r?: RushCard; served: boolean; open: boolean; close: () => void }) {
  const { card, offers, close, s, r, served, open } = props;
  const title = lookOf(card.name).title;
  const image = printCard('customer',card.name);
  return <div class="pt-veil" onClick={e => { e.stopPropagation(); close(); }}>
    <TrapBox class="pt-details" role="dialog" aria-modal="true" aria-label={title + ' offers'} onEscape={close} data-a="dd-peek" onClick={e => e.stopPropagation()}>
      {image && <img class="pt-zoom-print" src={image} alt={title} />}
      <section class="pt-ticket"><b>{title}</b>
      <div>{posterLines(s,card).map(l => l.qty + ' ' + fruitName(l.fruit,l.qty) + ' · max $' + l.price).join(' / ')}</div>
      {offers.map(o => {
        const line = open && r ? r.offers.find(l => l.player === o.player) : undefined;
        const sale = served && r ? rushSaleOf(r,o.player) : null;
        return <div class="pt-offer-detail" key={o.player} style={sheet(o.player)}>
          <b>{name(props, o.player)}</b>
          <div>{o.dice.map(d => <span><img src={pieceImage(d.fruit,d.pos+1)} alt={dieWords(d.fruit,d.pos)} />
            <small>{tag(d)}{line?.unit?.[d.fruit] !== undefined && ' · $' + line.unit[d.fruit]}</small></span>)}</div>
          {sale && <strong>+${sale.paid+saleExtras(sale)}</strong>}
        </div>;
      })}
      <div>{!open ? 'Prices stay private until the bell.' : served ? 'Sales settled' : 'Prices revealed'}</div></section>
      <button type="button" class="sl-btn primary" data-a="dd-peek-close" onClick={close}>Back to the table</button>
    </TrapBox>
  </div>;
}

export function PriceLeaves(props: View & { prices: FruitPrices; mine: FruitId[]; onSet?: (f: FruitId, n: number) => void; amount: number; excludes: (f: FruitId) => string[] }) {
  const { viewer, s, prices, mine, onSet, amount, excludes } = props;
  const min = minAsk(s);
  const [missing, setMissing] = useState<string[]>([]);
  return <div class="pt-pricing" data-a="dd-contest" role="group" aria-label="Your private price book">
    <b>{props.shared ? s.players[viewer].name + '’s' : 'Your'} private price book</b>
    <div class="pt-leaves">{fruits.filter(f => mine.includes(f)).map(f => {
      const max = fruitPriceMax(s,viewer,f);
      const price = prices[f] ?? min;
      const exceptions = excludes(f);
      const img = priceLeaf(f,price);
      return <section key={f} data-a={'dd-ct-' + f} class="pt-leaf">
        <b>{FRUIT[f].name}</b>
        <div class="pt-dial" role="group" aria-label={FRUIT[f].name + ' price, $' + min + ' to $' + max} data-a={'dd-dial-' + f}>
          {onSet && <button data-a={'dd-less-' + f} aria-label={'$1 less for ' + fruitName(f,2)} disabled={price <= min} onClick={e => { e.stopPropagation(); onSet(f,price-1); }}>−</button>}
          <span class="pt-number" data-a={'dd-unit-' + f} aria-live="polite">
            <b class={missing.includes(img) ? '' : 'sl-sr'}>${price}</b>
            {!missing.includes(img) && <img key={price} src={img} alt="" onError={() => setMissing(old => [...old,img])}/>}
          </span>
          {onSet && <button data-a={'dd-more-' + f} aria-label={'$1 more for ' + fruitName(f,2)} disabled={price >= max} onClick={e => { e.stopPropagation(); onSet(f,price+1); }}>+</button>}
        </div>
        <strong class={exceptions.length ? 'pt-over' : ''}>{exceptions.length ? 'Too high for ' + exceptions.join(', ') : onSet ? (price === max ? 'At $' : 'Within $') + max + ' max' : 'Locked'}</strong>
      </section>;
    })}</div>
    <p role="status">{amount ? 'Up to $' + amount + ' if all eligible fruit sells' : 'No sale at these prices'}</p>
  </div>;
}

const issues: Record<RushOffer['why'],string> = { price:'A lower price won.', freshness:'Fresher fruit won.', order:'Price and freshness tied. The earlier buyer sold first.', haggler:'Rosa’s Haggler broke the price tie.', quantity:'The customer had enough fruit.', alone:'' };
export function Receipt(props: View & { r?: RushCard; at: number | null; total: number; done: boolean }) {
  const { s, viewer, shared, r, at, total, done } = props;
  const delivery = !done && at && at === total && s.results?.order;
  const sales = r ? rushSales(r) : [];
  const lost = r?.offers.find(o => (o.out?.length || o.dice.length > (rushSaleOf(r,o.player)?.dice.length ?? 0)) && o.player === viewer && !shared);
  const tip = r && s.results?.favours.some(f => f.player === r.winner && f.customer === r.name);
  const seller = r && r.winner !== null ? name(props,r.winner) : '';
  const message = lost ? lost.out?.length ? 'Your price was above the customer’s limit.' : r?.sales && lost.player === r.winner ? 'The customer had enough fruit.' : issues[lost.why] : '';
  const n = shared ? 0 : pendingReturns(s,viewer).length;
  return <section class="pt-ticket pt-receipt" role="status" data-a={r ? 'dd-now' : done ? 'dd-mine' : 'dd-prices'}>
    <header><b>{done ? 'Rush complete' : r ? lookOf(r.name).title : delivery ? delivery.name : at === 0 ? 'All prices revealed' : 'The bell'}</b>
      {at !== null && at > 0 && !done && <small>{at} of {total}</small>}</header>
    {done ? <>{!shared && <div class="pt-sale"><strong>Your sales</strong><strong>+${s.results?.income[viewer] ?? 0}</strong></div>}
      <div>{n ? n + ' unsold ' + (n === 1 ? 'piece returned' : 'pieces returned') + ' to your rack.' : 'All customers served.'} Tap a card’s total to review the sale.</div></>
      : delivery ? <div>{delivery.qty - delivery.short} of {delivery.qty} delivered. ${delivery.stake} stake {delivery.back ? 'returned' : 'lost'}.</div>
      : !r ? <div>Each group shows the total for eligible fruit. Customers buy from left to right.</div>
      : <>
        {!sales.length && <div>No sale</div>}
        {sales.map(x => <div class="pt-sale" key={x.player} data-a={'dd-now-' + x.player} style={sheet(x.player)}>
          <b>{name(props,x.player)}</b><span>{x.dice.map(d => <img src={pieceImage(d.fruit,d.pos+1)} alt={dieWords(d.fruit,d.pos)} />)}</span>
          <strong>+${x.paid + saleExtras(x)}</strong>
        </div>)}
        <div>{message || (tip ? seller + (seller === 'You' ? ' earn' : ' earns') + ' a Favour.' : 'Only unsold fruit returns after the Rush.')}</div>
      </>}
  </section>;
}

export function RushRack({ s, viewer, shared, done }: View & { done: boolean }) {
  if (shared && rackHidden(s.config)) return null;
  const rack = rackStock(s,viewer,done);
  const slots = shelfSize(s.players[viewer],s.config);
  const n = pendingReturns(s,viewer).length;
  return <section class="sl-shelf">
    <div class="sl-shelf-hd"><b class="tk-label">{shared ? s.players[viewer].name + '’s' : 'Your'} rack · {count(rack)} / {slots}</b>
      <em class="sl-rk-st">{done ? n + ' unsold returned' : 'Offers off rack'}</em></div>
    <div class="dice-shelf"><Rack stock={rack} slots={slots} size={37} cls="mine" label="Your rack" /></div>
  </section>;
}

export function CashTable(props: View) {
  const { s, viewer, shared } = props;
  return <section class="pt-ticket pt-ledger">
    <b>End of the Rush</b>
    <table aria-label="Cash by stall"><thead><tr><th>Stall</th><th>Start</th><th>Bought</th><th>Sold</th><th>Cash</th></tr></thead>
      <tbody>{ranking(s).map(p => <tr key={p} class={p === viewer && !shared ? 'mine' : ''} data-a={'dd-tot-' + p}>
        <th>{name(props,p)}</th><td>{s.dayStartCash ? '$' + s.dayStartCash[p] : '–'}</td><td>−${s.results?.spent[p] ?? 0}</td><td>+${s.results?.income[p] ?? 0}</td><td>${s.players[p].cash}</td>
      </tr>)}</tbody>
    </table>
    <small>Cash includes any stakes paid or returned today.</small>
  </section>;
}
