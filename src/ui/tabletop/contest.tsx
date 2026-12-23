import { createContext, type ComponentChildren } from 'preact';
import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { FRUIT, lookOf, stageAt, type FruitId } from '../../engine/data';
import {
  canPassOffer, canPlaceAny, canSubmitPrices, canTakeBackDie, cardPrice, dieAt, freeDice,
  fruitPriceMax, minAsk, offerAt, placeCard, placedBy, priceFruits, rackHidden,
  rushSaleOf, rushSales, saleExtras,
  type Customer, type FruitPrices, type GameState, type RushCard, type RushOffer, type RushReason, type RushSale,
} from '../../engine/game';
import { rackTonight } from '../diceEvening';
import { useDiceRush } from '../diceRushShown';
import { fx } from '../fx';
import { OfferCounts } from '../offerCounts';
import { OfferedPiece, useOfferHand } from '../offerHand';
import { cardPieces, offersOn, priceLines, startPrices } from '../game/panels/DiceDay';
import { moveMs } from '../motion';
import { fruits, fruitIcon, pieceImage, priceLeaf, seatColor } from './assets';
import { offerId } from './pieceMotion';
import type { TableProps } from './types';
import './contest.css';

type Tile = { fruit: FruitId; pos: number };
const tileName = (d: Tile) => `${FRUIT[d.fruit].name} ${dieAt(d.pos)}`;
const title = (card: Customer) => card.order ? card.name : lookOf(card.name).title;
const together = ({ c, viewer, s }: TableProps, p: number) => p === viewer && !c.shared ? 'You' : s.players[p].name;
const same = (a: Tile, b: Tile) => a.fruit === b.fruit && a.pos === b.pos;

/** One disposable set of gestures for this seat. The controller alone advances play. */
function useGestures({ s, viewer, c }: TableProps) {
  const beat = useDiceRush();
  // The player releases its counter just before the controller marks the Rush
  // complete. Keep the last receipts in that interval to avoid replaying sales.
  const lastBeat = useRef<number | null>(null);
  const revealing = s.phase === 'reveal';
  const settled = revealing && beat === null && c.revealDone;
  const at = beat ?? (revealing && !settled ? lastBeat.current : null);
  useLayoutEffect(() => { lastBeat.current = revealing ? at : null; }, [revealing, at]);
  // There is a frame between receiving the settled game and ringing the bell.
  const opened = s.phase === 'reveal' && (at !== null || settled);
  const mine = c.activeHuman && c.active === viewer && !c.busy && !c.handoffDue;
  const seat = `${s.config.seed}/${s.day}/${viewer}/${s.phase}`;
  const turn = `${seat}/${s.offerTurn}/${s.placements?.length}`;
  const [revealed, setRevealed] = useState('');
  const [armedFor, arm] = useState('');
  const [entry, setEntry] = useState<{ key: string; prices: FruitPrices; fruit: FruitId } | null>(null);
  const [inspect, setInspect] = useState<{ key: string; id: number } | null>(null);
  const covered = s.phase === 'stall' && c.shared && rackHidden(s.config)
    && (revealed !== seat || c.handoffDue || c.active !== viewer);
  const canOffer = s.phase === 'stall' && mine && !covered;
  const canPrice = s.phase === 'bid' && mine && s.asks?.[viewer] === null;
  const hand = useOfferHand(s, viewer, canOffer, c.act, () => arm(''));
  const { selected, legal, place } = hand;
  const armed = canOffer && armedFor === turn;
  const inspecting = inspect?.key === seat && !c.handoffDue ? inspect.id : null;
  const cancel = () => hand.select(null);
  const select = (fruit: FruitId, pos: number) => {
    if (!canOffer || !(freeDice(s, viewer)[fruit]?.[pos] > 0)) return;
    arm('');
    hand.select({ fruit, pos });
  };
  const pass = () => {
    if (!canOffer || selected || canPassOffer(s, viewer)) return;
    if (!armed && !placedBy(s, viewer).length && canPlaceAny(s, viewer)) {
      arm(turn);
      fx.tap();
      return;
    }
    cancel();
    fx.card();
    c.act({ kind: 'passOffer' });
  };
  const undo = () => {
    if (!canOffer || canTakeBackDie(s, viewer)) return;
    cancel();
    fx.tap();
    c.act({ kind: 'takeBack' });
  };
  const saved = s.fruitAsks?.[viewer];
  const draft = entry?.key === seat ? entry : null;
  const dial: FruitPrices = canPrice ? draft?.prices ?? startPrices(s, viewer)
    : opened || (s.phase === 'bid' && !c.shared && !c.handoffDue && s.asks?.[viewer]) ? saved ?? {} : {};
  const step = (fruit: FruitId, change: number) => {
    if (!canPrice || dial[fruit] === undefined) return;
    const v = Math.max(minAsk(s), Math.min(fruitPriceMax(s, viewer, fruit), dial[fruit] + change));
    if (v === dial[fruit]) return;
    fx.tap();
    setEntry({ key: seat, prices: { ...dial, [fruit]: v }, fruit });
  };
  const lock = () => {
    if (!canPrice || canSubmitPrices(s, viewer, dial)) return;
    fx.card();
    c.act({ kind: 'prices', prices: dial });
  };
  const highlight = (card: Customer) => {
    if (selected) return legal.includes(card.id) ? 'pc-legal' : 'pc-blocked';
    if (s.phase === 'bid' && !card.order) {
      const yours = placedBy(s, viewer, card.id);
      if (!yours.length) return '';
      if (offerAt(s, viewer, card.id, dial).out.length) return 'pc-expensive';
      if (draft && yours.some((d) => d.fruit === draft.fruit)) return 'pc-contested';
    }
    if (opened && at !== null && at > 0) {
      const row = s.results?.rush ?? [];
      if (card.order ? at === row.length + 1 : row[at - 1]?.customerId === card.id) return 'pc-current';
    }
    return '';
  };
  useLayoutEffect(() => {
    setEntry(null);
    setInspect(null);
    arm('');
    setRevealed('');
  }, [seat, c.handoffDue]);
  useEffect(() => {
    if (!armed) return;
    const clear = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      arm('');
    };
    window.addEventListener('keydown', clear);
    return () => window.removeEventListener('keydown', clear);
  }, [armed]);
  useEffect(() => {
    if (!armed) return;
    const timer = window.setTimeout(() => arm(''), 4000);
    return () => window.clearTimeout(timer);
  }, [armed]);
  return {
    at, settled, opened, hand, selected, legal, canOffer, canPrice, dial, step, select, place, lock, cancel,
    highlight, armed, pass, undo, covered, uncover: () => { if (mine) setRevealed(seat); },
    inspecting, inspect: (id: number | null) => setInspect(id === null ? null : { key: seat, id }),
  };
}

const Contest = createContext<ReturnType<typeof useGestures> | null>(null);
export function ContestProvider(props: TableProps & { children: ComponentChildren }) {
  const gestures = useGestures(props);
  return <Contest.Provider value={gestures}>{props.children}</Contest.Provider>;
}
export function useContest() {
  const state = useContext(Contest);
  if (!state) throw new Error('The tabletop needs a ContestProvider');
  return state;
}

interface BookProps {
  offers?: Tile[];
  prices: FruitPrices;
  step?: (f: FruitId, change: number) => void;
  bounds?: (f: FruitId) => [number, number];
  dialId?: 'dd' | 'ob';
  label?: string;
}

/** These are the printed stacks in physical order. Only a focused leaf accepts wheel input. */
export function Book({ prices, offers, step, bounds, dialId = 'dd', label = 'Price book' }: BookProps) {
  return <div class="pc-ledger" role="group" aria-label={label} data-a={dialId === 'dd' ? 'dd-contest' : undefined}>
    <div class="pc-ledger-label">{label}</div>
    <div class="pc-ledger-sheet" data-wood="book">
      {fruits.map((f) => {
        const v = prices[f];
        const placed = offers?.filter(d => d.fruit === f).length;
        const adjustable = !!step && v !== undefined;
        const [min, max] = (v !== undefined && bounds?.(f)) || [1, v ?? 1];
        const word = FRUIT[f].name;
        const id = (action: string) => dialId === 'ob' ? `ob-${action === 'unit' ? 'price' : action}` : `dd-${action}-${f}`;
        const increment = (n: number) => { if (adjustable) step(f, n); };
        return <div class="pc-ledger-cell" key={f} data-a={`${dialId}-dial-${f}`}>
          <div class={`pc-leaf${adjustable ? ' pc-adjust' : ''}`}
            tabIndex={adjustable ? 0 : undefined} role={adjustable ? 'spinbutton' : 'img'}
            aria-label={placed ? `${word}, ${placed} offered` : v === undefined ? `${word} not offered` : adjustable ? `${word} price, dollars per piece` : `${word}, $${v} each`}
            aria-valuemin={adjustable ? min : undefined} aria-valuemax={adjustable ? max : undefined}
            aria-valuenow={adjustable ? v : undefined}
            onClick={(e) => { e.stopPropagation(); if (adjustable) e.currentTarget.focus(); }}
            onKeyDown={(e) => {
              if (!adjustable) return;
              const change = e.key === 'ArrowUp' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowDown' || e.key === 'ArrowLeft' ? -1 : 0;
              if (change) { e.preventDefault(); e.stopPropagation(); increment(change); }
            }}
            onWheel={(e) => {
              if (!adjustable || document.activeElement !== e.currentTarget || e.ctrlKey || !e.deltaY) return;
              e.preventDefault();
              e.stopPropagation();
              increment(e.deltaY < 0 ? 1 : -1);
            }}>
            <img alt="" draggable={false} key={v ?? '-'} src={priceLeaf(f, v ?? null)}
              style={{ animationDuration: `${moveMs(230)}ms` }} />
            {!!placed && <span class="pc-offered-leaf"><b>{placed}</b>offered</span>}
          </div>
          {adjustable && <div class="pc-leaf-step">
            <button type="button" data-a={id('less')} aria-label={`$1 less for ${word}`} disabled={v <= min} onClick={() => increment(-1)}>−</button>
            <b data-a={id('unit')} aria-live="polite">${v}</b>
            <button type="button" data-a={id('more')} aria-label={`$1 more for ${word}`} disabled={v >= max} onClick={() => increment(1)}>+</button>
          </div>}
        </div>;
      })}
    </div>
  </div>;
}

// A returned tile's tiebreak comes from its offer. The card keeper's different
// tiebreak comes from the card. In particular, the two order decisions are opposite.
const returned: Record<RushReason, string> = {
  alone: '', quantity: 'Demand filled', price: 'Lower ask won', haggler: 'Haggler won',
  freshness: 'Fresher fruit won', order: 'Turn order broke the tie',
};
const kept: Record<RushReason, string> = {
  alone: 'Only seller', quantity: 'Most pieces sold', price: 'Lower payment', haggler: 'Haggler',
  freshness: 'Higher freshness total', order: 'Earlier in Offer order',
};
const reason = (r: RushCard) => rushSales(r).length < 2 ? 'Only seller' : r.reason ? kept[r.reason] : '';
function unsold(o: RushOffer, sold?: RushSale | null) {
  const left = [...o.dice];
  for (const d of sold?.dice ?? []) {
    const i = left.findIndex((x) => same(x, d));
    if (i >= 0) left.splice(i, 1);
  }
  return left;
}
function returnWord(r: RushCard, o: RushOffer, over = !!o.out?.length) {
  if (over) return 'Over ceiling';
  if (r.winner === o.player && r.sales) return 'Demand filled';
  return returned[o.why] || 'Demand filled';
}
const reward = (s: GameState, r: RushCard) => r.complete && s.results?.favours.some((x) => x.player === r.winner && x.customer === r.name);
function extraLine(s: GameState, r: RushCard, x: RushSale) {
  const list = [
    x.juice && `Juice Bar +$${x.juice}`, x.premium && `Premium Display +$${x.premium}`,
    x.stand && `Specialty Stand +$${x.stand}`, x.taste && `Taste Test +$${x.taste}`,
  ];
  const tip = s.results?.tipJar?.find((y) => y.customer === r.name && y.player === x.player);
  const ears = s.results?.earful?.find((y) => y.customer === r.name && y.player === x.player);
  if (tip) list.push(`Tip Jar +$${tip.tip}`);
  if (ears) list.push(`Sharp Ears +$${ears.tip}`);
  return list.filter(Boolean).join(' · ');
}

interface OfferView { player: number; dice: Tile[]; prices?: FruitPrices; result?: RushOffer }
/** Never use the result's winner-first array order until this customer's own beat. */
function visibleOffers({ s, viewer }: TableProps, card: Customer, opened: boolean, result: RushCard | undefined, dial: FruitPrices): OfferView[] {
  if (s.phase === 'reveal') {
    if (card.order) {
      const o = s.results?.order;
      return o?.dice?.length ? [{ player: o.holder, dice: o.dice }] : [];
    }
    return s.order.flatMap((player) => {
      const line = result?.offers.find((o) => o.player === player);
      return line ? [{ player, dice: [...line.dice, ...(line.out ?? [])], prices: opened ? line.unit : undefined, result: line }] : [];
    });
  }
  return offersOn(s, card.id).map((o) => ({ ...o, prices: s.phase === 'bid' && viewer === o.player && !card.order ? dial : undefined }));
}

function Marker({ p, props }: { p: number; props: TableProps }) {
  const initial = (i: number) => Array.from(together(props, i).trim())[0]?.toUpperCase();
  const letter = initial(p);
  const repeated = props.s.players.some((_, i) => i !== p && initial(i) === letter);
  return <span class="pc-token-disc" data-wood="disc" data-color={seatColor(p)} style={{ '--pc-token-disc': seatColor(p) }} aria-hidden="true">
    {letter}{repeated ? <small>{p + 1}</small> : null}
  </span>;
}
function TileImage({ d }: { d: Tile }) {
  return <span class="pc-tiny" aria-label={tileName(d)} role="img">
    <img src={pieceImage(d.fruit, dieAt(d.pos))} alt="" draggable={false} />
    <b aria-hidden="true">{dieAt(d.pos)}</b>
  </span>;
}

/** Keep the printed name and the live demand strip uncovered. Offer groups
 * use rack-sized pieces until the number of distinct players or dice demands
 * a tighter fit. Each physical die gets its own anchor, even identical copies. */
function Placed({ offers, card, props, result, delivered }: {
  offers: OfferView[]; card: Customer; props: TableProps; result?: RushCard; delivered: boolean;
}) {
  const g = useContest();
  if (g.settled || delivered) return null;
  const groups = offers.map(o => {
    if (!result || !o.result) return o;
    return { ...o, dice: [...unsold(o.result, rushSaleOf(result, o.player)), ...(o.result.out ?? [])] };
  }).filter(o => o.dice.length);
  if (!groups.length) return null;
  const order = !!card.order;
  // Reserve the strip between the printed demand and the summary. Keep
  // all dice individually selectable and leave the customer face untouched.
  // Contracts have their own printed pocket on the left rail.
  const single = groups.length === 1;
  const pairs = groups.length > 3 || (groups.length === 2 && groups.every(o => o.dice.length === 1));
  // A crowded card reserves one full-width row for the local player's
  // draggable pieces. Only rival pieces shrink into paired half-rows.
  const movable = groups.length >= 3 && g.hand.editable ? groups.find(o => o.player === props.viewer) : undefined;
  const others = groups.length - Number(!!movable);
  const rows = pairs ? Math.ceil(others / 2) : others;
  const compact = !order && (rows > 1 || !!result);
  const budget = result ? 70 : props.s.phase === 'stall' ? 110 : 96;
  const ownHeight = rows === 3 ? 35 : 42;
  const rowHeight = Math.floor((budget - (movable ? ownHeight + 5 : 0) - (rows - 1) * 5) / rows);
  return <div class={`pc-offers${pairs ? ' pc-pairs' : ''}${compact ? ' pc-many' : ''}${order ? ' pc-on-order' : ''}`}
    aria-hidden={!g.hand.editable}>
    {groups.map(o => {
      const n = o.dice.length;
      const prices = fruits.filter(f => o.dice.some(d => d.fruit === f) && o.prices?.[f] !== undefined);
      const cols = order ? Math.min(2, n) : n;
      const height = order ? Math.floor(114 / Math.ceil(n / cols)) - 2 : (o === movable ? ownHeight : rowHeight) - (compact ? 4 : 27);
      const width = order ? 72 : pairs && o !== movable ? 91 : 194;
      const badge = compact ? Math.max(width === 194 ? 66 : 24, Math.min(100, width - cols * (height + 2))) : 0;
      const size = Math.min(76, height, Math.floor((width - badge - (cols-1)*2) / cols));
      const room = !compact || badge >= 60;
      return <div key={o.player} data-a={`dd-of-${card.id}-${o.player}`}
        class={`pc-stack${result ? ' pc-unsold' : o === movable ? ' pc-movable' : ''}`}
        style={{ '--stall': seatColor(o.player), '--die': size+'px', '--cols': cols, '--badge':badge+'px' }}>
        {!order && <div class="pc-owner">
          <Marker props={props} p={o.player}/>
          {room && <span class="pc-seat-name">{together(props, o.player)}</span>}
          {result ? single && <span class="pc-remains">Unsold</span> :
            (!compact || (prices.length === 1 && badge >= 66)) && prices.map(f =>
              <span key={f} class="pc-unit">{prices.length > 1 && <img src={fruitIcon(f)} alt=""/>}${o.prices?.[f]}</span>)}
        </div>}
        <div class="pc-offer-dice">{o.dice.map((d, i) => {
          const copy = o.dice.slice(0, i).filter(other => same(other, d)).length;
          const token = offerId(o.player, card.id, d.fruit, d.pos, copy);
          const piece = <i key={token} data-piece={d.fruit} data-value={dieAt(d.pos)} data-token={token}
            data-zone="offer" data-owner={o.player}/>;
          return g.hand.editable && o.player === props.viewer
            ? <OfferedPiece key={token} hand={g.hand} from={card.id} fruit={d.fruit} pos={d.pos} copy={copy}>{piece}</OfferedPiece>
            : piece;
        })}</div>
      </div>;
    })}
  </div>;
}
function Receipt({ props, r }: { props: TableProps; r: RushCard }) {
  const sales = rushSales(r);
  const shown = sales.slice(0, 4);
  const mine = sales.find((x) => x.player === props.viewer);
  if (mine && !shown.includes(mine)) shown[shown.length - 1] = mine;
  const back = r.offers.filter((o) => o.out?.length || unsold(o, rushSaleOf(r, o.player)).length);
  return <>
    <span class="pc-chit-top">{!sales.length ? 'No sale' : !r.complete || r.winner === null ? 'Partial sale'
      : <><b>{together(props, r.winner)}</b> · Card{reward(props.s, r) && ' + Favour'}</>}</span>
    {shown.map((x) => <span class="pc-payout" key={x.player}>
      <Marker props={props} p={x.player} /><b>{together(props, x.player)}</b><span>×{x.dice.length}</span><strong>+${x.paid + saleExtras(x)}</strong>
    </span>)}
    {sales.length > shown.length ? <span>+ {sales.length - shown.length} more</span>
      : back.length ? <span class="pc-return">{returnWord(r, back[0])}</span>
      : sales.length > 1 && r.complete ? <span>{reason(r)}</span> : !sales.length && <span>No offers</span>}
  </>;
}

/** Full detail is available to keyboard and pointer, including on crowded six-seat cards. */
function Inspection({ props, offers, card, resolved, close }: {
  props: TableProps; offers: OfferView[]; card: Customer; resolved?: RushCard; close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const { settled } = useContest();
  useLayoutEffect(() => {
    const node = ref.current;
    node?.showModal();
    return () => node?.close();
  }, []);
  return <dialog ref={ref} class="pc-audit" aria-label={`${title(card)} offers`} onCancel={close}
    onClick={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) close(); }}>
    <div class="pc-audit-page">
      <div class="pc-audit-hd"><strong>{title(card)}</strong><button type="button" onClick={close} aria-label="Close offer detail">Close</button></div>
      {offers.length === 0 && <p>No offers.</p>}
      {offers.map((o) => {
        const sale = resolved ? rushSaleOf(resolved, o.player) : null;
        const left = resolved && o.result ? unsold(o.result, sale) : [];
        const extras = resolved && sale ? extraLine(props.s, resolved, sale) : '';
        return <div key={o.player} class="pc-audit-entry">
          <div class="pc-audit-player"><Marker props={props} p={o.player} /><b>{together(props, o.player)}</b>
            {resolved && <strong>+${sale ? sale.paid + saleExtras(sale) : 0}</strong>}</div>
          <div class="pc-audit-tiles">{o.dice.map((d, i) => {
            const v = o.prices?.[d.fruit];
            return <span key={i}><TileImage d={d} />{tileName(d)}{v !== undefined && ` · $${v}`}</span>;
          })}</div>
          {sale && <p>Sold {sale.dice.map(tileName).join(', ')} for ${sale.paid}.</p>}
          {extras && <p>{extras}</p>}
          {left.length > 0 && resolved && o.result && <p class="pc-return">{left.map(tileName).join(', ')} {settled ? 'unsold' : 'held until the Rush ends'}. {returnWord(resolved, o.result, false)}.</p>}
          {resolved && !!o.result?.out?.length && <p class="pc-return">{o.result.out.map(tileName).join(', ')} above the ceiling.</p>}
        </div>;
      })}
      {resolved && <strong>{resolved.complete && resolved.winner !== null
        ? `${together(props, resolved.winner)} · Card${reward(props.s, resolved) ? ' + Favour' : ''} · ${reason(resolved)}`
        : 'Incomplete. No card or Favour.'}</strong>}
    </div>
  </dialog>;
}

/** A button covering a legal face is also a drop target. Never deserialize an external drag. */
export function CardContest(props: TableProps & { card: Customer; index: number }) {
  const { s, card, viewer } = props;
  const g = useContest();
  if (s.phase !== 'stall' && s.phase !== 'bid' && s.phase !== 'reveal') return null;
  const row = s.results?.rush ?? [];
  const index = card.order ? row.length : row.findIndex((r) => r.customerId === card.id);
  const result = s.phase === 'reveal' && index >= 0 ? row[index] : undefined;
  const resolved = index >= 0 && (g.settled || (g.at !== null && g.at > index));
  const offers = visibleOffers(props, card, g.opened, result, g.dial);
  const legal = g.legal.includes(card.id);
  const order = card.order;
  const total = offers.reduce((sum, o) => sum + o.dice.length, 0);
  const yours = offers.find((o) => o.player === viewer);
  const preview = s.phase === 'bid' && yours && !order && Object.keys(g.dial).length ? offerAt(s, viewer, card.id, g.dial) : null;
  const out = preview?.out[0];
  const canInspect = !order && !g.selected && (offers.length > 0 || !!result);
  const sold = resolved && result;
  const stamp = order && resolved && s.phase === 'reveal' ? s.results?.order : null;
  const summary = offers.map((o) => `${together(props, o.player)} offered ${o.dice.map(tileName).join(', ')}`).join('. ');
  const receipt = sold ? rushSales(sold).map((x) => `${together(props, x.player)} sold ${x.dice.length} for $${x.paid + saleExtras(x)}`).join('. ') : '';
  const notice = receipt || (preview?.out.length ? `${preview.out.length} above ceiling will return.` : '');
  const text = legal ? `Place ${g.selected ? tileName(g.selected) : 'fruit'} on ${title(card)}`
    : `${title(card)}. ${summary || 'No offers'}. ${notice} ${canInspect ? 'Review details' : ''}`;
  const blocked = !legal && !canInspect;
  return <>
    <Placed offers={offers} card={card} props={props} result={sold || undefined} delivered={!!stamp} />
    <button type="button" class={`pc-tray${order ? ' pc-delivery-tray' : ''}${legal ? ' pc-place' : ''}${sold || stamp ? ' pc-paid' : ''}`}
      data-a={order ? 'dd-tray-order' : `dd-tray-${card.id}`} aria-label={text} disabled={blocked}
      aria-haspopup={canInspect ? 'dialog' : undefined}
      onKeyDown={preventRepeat}
      onClick={(e) => { e.stopPropagation(); if (legal) g.place(card.id); else if (canInspect) g.inspect(card.id); }}
      >
      {!total && !order && s.phase === 'stall' && <span class="pc-no-fruit">{legal ? 'Place here' : 'No offers yet'}</span>}
      <span class="pc-chit" data-a={sold ? `dd-res-${card.id}` : s.phase === 'bid' && !order ? `dd-line-${card.id}` : undefined}>
        {s.phase === 'stall' && !order ? <>
          <b>{legal ? 'Place' : 'Offered'}</b>
          <OfferCounts s={s} card={card} offers={offers} />
        </> : legal ? <><b>Place here</b><span>{total} {order ? 'delivered' : 'offered'} · {cardPieces(card)} wanted</span></>
          : order ? stamp ? <><b>${(stamp.qty - stamp.short) * stamp.price} revenue</b>
            <span>${stamp.stake} stake {stamp.back ? 'returned' : 'lost'}</span></>
            : <><b>{total} of {cardPieces(card)} placed</b><span>Fixed at ${order.price} each</span></>
          : sold ? <Receipt props={props} r={sold} />
          : <>
            {!(out && preview?.dice.length) && <b>{total ? `${total} offered · ${cardPieces(card)} wanted` : 'No offers yet'}</b>}
            {out && <span class="pc-return">${g.dial[out.fruit]} &gt; ${cardPrice(s, card, out.fruit)} · {preview?.out.length} back</span>}
            {preview && preview.dice.length > 0 && <span>${preview.ask} if all eligible sell</span>}
            {!preview && !!offers.length && <span>{g.opened ? 'View asks' : `${offers.length} stall${offers.length === 1 ? '' : 's'} · View offers`}</span>}
          </>}
      </span>
    </button>
    {g.inspecting === card.id && canInspect && <Inspection props={props} card={card} offers={offers} resolved={sold || undefined} close={() => g.inspect(null)} />}
  </>;
}

function preventRepeat(e: KeyboardEvent) {
  if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault();
}

/** The hand showing on the book and the committed actions are separate. */
function OfferActions(props: TableProps) {
  const { s, viewer, c } = props;
  const g = useContest();
  const n = placedBy(s, viewer).length;
  if (!g.canOffer) return <div role="status">{g.covered && c.activeHuman ? 'Reveal your rack to offer.' : c.active >= 0 ? `${s.players[c.active]?.name} is offering.` : 'Waiting for offers.'}</div>;
  if (g.armed) return <>
    <b>Offer nothing today?</b>
    <span>Your fruit stays on the rack.</span>
    <button type="button" data-a="dd-ask-back" onClick={g.cancel}>Back to my rack</button>
    <button type="button" data-a="dd-ask-keep" class="pc-confirm" onClick={g.pass}>Keep my fruit</button>
  </>;
  if (g.selected) {
    const d = g.selected;
    const target = g.legal.length === 1 ? placeCard(s, g.legal[0]) : null;
    if (d.from !== undefined) return <>
      <b>Move {tileName(d)}</b>
      <span role="status">{g.legal.length ? 'Choose a highlighted card or return to your rack.' : 'No other card takes this fruit.'}</span>
      <button type="button" class="pc-confirm" data-a="dd-return" onClick={() => g.place(null)}>Return to rack</button>
      <button type="button" data-a="dd-cancel" onClick={g.cancel}>Cancel</button>
    </>;
    const forecast = s.day < s.config.days ? rackTonight(s, viewer).find((x) => x.f === d.fruit && x.now === d.pos) : null;
    const note = stageAt(d.fruit, d.pos) === 'unripe' ? 'Still green.' : !g.legal.length ? 'No matching card.' : 'Choose a highlighted card.';
    return <>
      <b>{tileName(d)}</b>
      <span role="status">{note} {forecast ? forecast.then === null ? 'Spoils overnight.' : `On the rack tomorrow · ${dieAt(forecast.then)}` : s.day === s.config.days ? 'No value after today.' : ''}</span>
      {target && <button type="button" class="pc-confirm" data-a="dd-place-only" onClick={() => g.place(target.id)}>Place with {title(target)}</button>}
      <button type="button" data-a="dd-cancel" onClick={g.cancel}>Cancel</button>
    </>;
  }
  return <>
    <b>{n ? `${n} offered` : 'Offer your fruit'}</b>
    <span>{n ? 'Drag or click your fruit to move it.' : canPlaceAny(s, viewer) ? 'Pick a piece, then a customer.' : 'No more eligible fruit.'}</span>
    <button type="button" data-a="dd-pass" class="pc-confirm" onClick={g.pass}>{n ? 'Done offering' : 'Offer nothing'}</button>
    <div class="pc-offer-tools">
      <button type="button" data-a="dd-back" disabled={!!canTakeBackDie(s, viewer)} onClick={g.undo}>Take back last</button>
      {g.hand.editable && <button type="button" data-a="dd-auto" disabled={!g.hand.canAuto} title="Offer remaining eligible fruit. Review before finishing." onClick={g.hand.auto}>Auto offer</button>}
    </div>
  </>;
}

function PriceActions({ s, viewer }: TableProps) {
  const g = useContest();
  if (!g.canPrice) return <div role="status">{s.asks?.[viewer] ? 'Prices locked' : 'Pricing'} · Waiting for other stalls</div>;
  const offers = priceLines(s, viewer, g.dial);
  const n = offers.reduce((sum, row) => sum + row.offer.out.length, 0);
  return <>
    <b>One price per fruit</b>
    <span role="status" class={n > 0 ? 'pc-return' : ''}>{n > 0
      ? `${n} over the ceiling will return.`
      : 'Your prices stay secret until the bell.'}</span>
    <button type="button" class="pc-confirm" data-a="dd-confirm" disabled={!!canSubmitPrices(s, viewer, g.dial)} onClick={g.lock}>Lock prices</button>
    <span>Use + / − or focus a leaf to scroll.</span>
  </>;
}

function RushActions(props: TableProps) {
  const { s, c, viewer } = props;
  const g = useContest();
  const row = s.results?.rush ?? [];
  const order = s.results?.order;
  const current = g.at !== null && g.at > 0 ? row[g.at - 1] : null;
  const delivery = order && g.at === row.length + 1;
  if (!g.settled) return <>
    <b aria-live="polite">{current ? lookOf(current.name).title : delivery ? order.name : 'Revealing prices'}</b>
    <span>{current ? !current.complete ? 'Incomplete · no Favour' : current.winner !== null && `${together(props, current.winner)} · ${reason(current)}`
      : delivery ? `$${(order.qty - order.short) * order.price} · $${order.stake} stake ${order.back ? 'back' : 'lost'}` : 'Settling from left to right.'}</span>
    <button type="button" class="pc-confirm" data-a="dd-skip" onClick={c.hurry}>Settle all</button>
  </>;
  return <>
    <b data-a="dd-mine">{c.shared ? 'Rush complete' : `Takings · $${s.results?.income[viewer] ?? 0}`}</b>
    <span>Open a receipt to review a sale.</span>
    {c.votedMe ? <span data-a="dd-waiting">Waiting for {c.waitingFor(c.humansNotVoted)}</span>
      : <button type="button" class="pc-confirm" data-a="dd-continue" onClick={c.proceed}>{s.day === s.config.days ? 'See the results' : 'Continue to evening'}</button>}
  </>;
}

export function ContestControls(props: TableProps) {
  const { s, viewer } = props;
  const g = useContest();
  if (s.phase !== 'stall' && s.phase !== 'bid' && s.phase !== 'reveal') return null;
  const prices = s.phase === 'bid' || g.opened ? g.dial : {};
  const offered = s.phase === 'bid' ? priceFruits(s, viewer).length : 0;
  const pieces = s.phase === 'stall' && !g.covered && (!props.c.shared || g.canOffer) ? placedBy(s, viewer) : undefined;
  const label = pieces ? 'Your offers' : g.opened ? 'Prices revealed' : s.phase === 'bid' ? offered ? 'Private price book' : 'No prices to set' : 'Price book';
  return <div class="pc-contest" data-a="dice-day" onClick={(e) => e.stopPropagation()} onKeyDownCapture={preventRepeat}>
    <Book prices={prices} offers={pieces} label={label} step={g.canPrice ? g.step : undefined}
      bounds={(f) => [minAsk(s), fruitPriceMax(s, viewer, f)]} />
    <div class="pc-decide">
      {s.phase === 'stall' ? <OfferActions {...props} /> : s.phase === 'bid' ? <PriceActions {...props} /> : <RushActions {...props} />}
    </div>
  </div>;
}
