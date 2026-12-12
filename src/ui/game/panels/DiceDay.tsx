// Dice Market 2.0: the day's three steps after buying, on one board in the middle of the table.
//   Offer: the customers' cards with every die each stall has placed on them, in the open. On your turn you tap a die
//          on your rack, the customers who would take it light up, and a tap on one places it. Pass is final.
//   Price: a private sheet with one row for each customer you offered to: one total asking price each.
//   Rush:  every asking price turned over together, then the customers one at a time: who they bought from, why,
//          what was paid and the stars; the dice of every other offer go back to their racks.
// Everything drawn here comes from the game as this stall may see it (publicView): a rival's asking prices are not in
// it until the rush. Pure helpers are exported for tests.
import { useEffect, useRef, useState } from 'preact/hooks';
import { FRUIT, FRUITS, PREF_INFO, STAGE_WORD, lookOf, prefOf, stageAt, type FruitId, type Pref } from '../../../engine/data';
import {
  askOf, cardPrice, dieAt, freeDice, legalCustomers, maxAsk, minAsk, placedBy, rowCustomers, validateAsks, vpOf,
  type Ask, type Customer, type GameState, type Placement, type RushCard, type RushOffer, type RushReason,
} from '../../../engine/game';
import { customerArt, customerFocus, focusCss, guestArt, guestFocus } from '../../deckArt';
import { useDiceRush } from '../../diceRushShown';
import { FruitSvg } from '../../fruitIcons';
import { fx } from '../../fx';
import { Gem, VpStars } from '../../gem';
import { shownAvatar } from '../../looks';
import { Swatch } from '../../ticket';
import type { GameController } from '../useGameController';
import '../../diceDay.css';

/** What a customer of each kind takes, as the lowest number a die may show, and in words. */
export const PREF_FROM: Record<Pref, string> = { premium: '3+', everyday: '2+', bargain: '1+' };
export const prefLine = (pref: Pref): string => `${PREF_INFO[pref].short} (dice showing ${pref === 'premium' ? '3 or more' : pref === 'everyday' ? '2 or more' : 'any number'})`;

/** The same in two words, for a card's head. */
export const PREF_SHORT: Record<Pref, string> = { premium: 'Fresh only', everyday: 'Fresh, Okay', bargain: 'Any die' };

/** Why the customer bought from the winner, in a few words. */
export const REASON_WORD: Record<RushReason, string> = {
  alone: 'the only offer', quantity: 'more dice', price: 'lower price', freshness: 'fresher dice', haggler: 'Haggler', order: 'earlier in the buying order',
};
/** The same from a losing stall's side. */
export const LOST_WORD: Record<RushReason, string> = {
  alone: '', quantity: 'fewer dice', price: 'asked more', freshness: 'older dice', haggler: 'no Haggler', order: 'later in the buying order',
};

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** More than one person plays on this phone (Pass & Play): everything on the shared board names its stall; nobody is "You". */
export const sharedPhone = (s: GameState): boolean => s.players.filter((p) => p.kind === 'human').length > 1;
const who = (s: GameState, p: number, viewer: number) => (p === viewer && !sharedPhone(s) ? 'You' : s.players[p]?.name ?? 'A stall');
const titleOf = (c: { name: string }) => lookOf(c.name).title;
/** How many pieces a card wants in all. */
export const cardPieces = (c: Customer): number => (c.original?.length ? c.original : c.wants).reduce((a, w) => a + w.qty, 0);

/** One stall's dice on a customer during the Offer and Price steps, in today's buying order. */
export interface BoardOffer { player: number; dice: { fruit: FruitId; pos: number }[] }
export function offersOn(s: GameState, customerId: number): BoardOffer[] {
  const all = (s.placements ?? []).filter((x) => x.customer === customerId);
  return s.order.filter((p) => all.some((x) => x.player === p)).map((p) => ({ player: p, dice: all.filter((x) => x.player === p).map(({ fruit, pos }) => ({ fruit, pos })) }));
}

/** A die button's spoken name: "Apple die showing 4, Fresh". */
export const dieWords = (f: FruitId, pos: number): string => `${FRUIT[f].name} die showing ${dieAt(pos)}, ${STAGE_WORD[stageAt(f, pos)]}`;

/** The quick prices of a row on the price sheet: the least, about half, and the most (no repeats). */
export function quickAsks(min: number, max: number): number[] {
  return [...new Set([min, Math.max(min, Math.round(max / 2)), max])].filter((x) => x >= min && x <= max);
}

/** Each stall's day at the end of the rush: cash taken and stars won. */
export function rushTotals(s: GameState): { player: number; cash: number; vp: number; cards: number }[] {
  const r = s.results;
  return s.order.map((p) => ({
    player: p, cash: r?.income[p] ?? 0,
    vp: (r?.rush ?? []).reduce((a, c) => a + (c.winner === p ? c.vpAwarded : 0), 0),
    cards: (r?.rush ?? []).filter((c) => c.winner === p && c.complete).length,
  }));
}

function CustFace({ name, guest, size }: { name: string; guest?: boolean; size: number }) {
  const src = guest ? guestArt(name) : customerArt(name);
  return (
    <span class="dd-face" style={`--s:${size}px`} aria-hidden="true">
      {src && <img src={src} alt="" decoding="async" draggable={false} style={{ objectPosition: focusCss(guest ? guestFocus(name) : customerFocus(name)) }} />}
    </span>
  );
}

function Stars({ n, won }: { n: number; won?: boolean }) {
  return <b class={`dd-vp ${won ? 'won' : ''}`} role="img" aria-label={plural(n, 'star')}><VpStars n={n} /></b>;
}

/** A stall's dice on a card, with its mark: whose they are, how many of the card's pieces, and its price where known. */
function OfferChip({ s, viewer, o, of, ask, res }: {
  s: GameState; viewer: number; o: BoardOffer; of: number;
  /** The asking price to print: a number, 'in' (set, still secret), 'wait' (not set yet), undefined (the Offer step). */
  ask?: number | 'in' | 'wait';
  res?: { won: boolean; text: string };
}) {
  const pl = s.players[o.player];
  const name = who(s, o.player, viewer);
  const priced = typeof ask === 'number' ? `, asks $${ask}` : ask === 'in' ? ', price set' : '';
  return (
    <span class={`dd-of seat${o.player % 6} ${o.player === viewer ? 'me' : ''} ${res ? (res.won ? 'won' : 'lost') : ''}`} role="img"
      aria-label={`${name}: ${o.dice.map((d) => dieWords(d.fruit, d.pos)).join('; ')}. ${o.dice.length} of ${of} pieces${priced}${res ? `. ${res.text}` : ''}`}>
      <Swatch p={o.player} who={o.player === viewer ? shownAvatar(s.players, o.player) : pl?.avatar} look={pl?.look} size={20} />
      <span class="dd-of-dice" aria-hidden="true">{o.dice.map((d) => <Gem f={d.fruit} pos={d.pos} size={18} />)}</span>
      <span class="dd-of-n" aria-hidden="true">{o.dice.length}/{of}</span>
      {ask !== undefined && <b class={`dd-of-ask ${typeof ask === 'number' ? '' : 'hid'}`} aria-hidden="true">{typeof ask === 'number' ? `$${ask}` : ask === 'in' ? '$?' : '…'}</b>}
      {res && <em class="dd-of-res" aria-hidden="true">{res.text}</em>}
    </span>
  );
}

/** What a card says under its offers once its customer has been settled in the rush. */
export function rushLineOf(s: GameState, r: RushCard, viewer: number): string {
  if (r.winner === null) return 'No offer. The customer left.';
  const name = who(s, r.winner, viewer);
  const paid = `$${r.paid}${r.juice ? ` + $${r.juice} juice` : ''}`;
  const reason = r.reason && r.reason !== 'alone' ? ` (${REASON_WORD[r.reason]})` : '';
  const got = r.complete ? `whole card: ${plural(r.vpAwarded, 'star')}` : 'part order: no star';
  return `${name} sold for ${paid}${reason} · ${got}${r.offers.length > 1 ? ' · other dice go back' : ''}`;
}

interface CardProps {
  s: GameState; viewer: number; c: Customer;
  /** A die is picked and this customer would take it: the card is a button. */
  legal?: boolean; dim?: boolean; onPick?: () => void;
  /** The rush: this customer's result, and whether it is settled yet, being settled now, or still to come. */
  rush?: RushCard; stage?: 'wait' | 'now' | 'done';
}

function BoardCard({ s, viewer, c, legal, dim, onPick, rush, stage }: CardProps) {
  const pref = c.pref ?? prefOf(c.name);
  const of = cardPieces(c);
  const vp = c.vp ?? rush?.vp ?? 0;
  const settled = rush && stage !== 'wait';
  const bid = s.phase === 'bid';
  const offers: { o: BoardOffer; ask?: number | 'in' | 'wait'; res?: { won: boolean; text: string } }[] = rush
    ? rush.offers.map((x: RushOffer) => ({
      o: { player: x.player, dice: x.dice }, ask: x.ask,
      res: settled ? { won: x.won, text: x.won ? 'sold' : `back · ${LOST_WORD[x.why]}` } : undefined,
    }))
    : offersOn(s, c.id).map((o) => {
      const mine = bid ? askOf(s, o.player, c.id) : null;
      return { o, ask: !bid ? undefined : mine !== null && o.player === viewer ? mine : s.asks?.[o.player] === null ? 'wait' as const : 'in' as const };
    });
  const wants = c.original?.length ? c.original : c.wants;
  const label = `${titleOf(c)}${c.guest ? ', guest' : ''}. ${plural(vp, 'star')} for the whole card. Wants ${wants.map((w) => `${w.qty} ${(w.qty === 1 ? FRUIT[w.fruit].name : FRUIT[w.fruit].plural).toLowerCase()} at $${priceOf(s, c, w.fruit, w.max)} each`).join(' and ')}. ${prefLine(pref)}.`;
  const inner = (
    <>
      <span class="dd-hd">
        <CustFace name={c.name} guest={c.guest} size={30} />
        <span class="dd-id">
          <span class="dd-name">{titleOf(c)}</span>
          <span class="dd-sub"><i class={`dd-pref pref-${pref}`} title={prefLine(pref)}>{PREF_FROM[pref]}</i><span>{PREF_SHORT[pref]}</span></span>
        </span>
        <Stars n={vp} won={!!rush && settled && rush.complete} />
      </span>
      <span class="dd-wants">
        {wants.map((w) => (
          <span class={`dd-want ${w.fruit}`}>
            <span class="dd-want-pcs">{Array.from({ length: w.qty }, () => <FruitSvg id={w.fruit} size={15} alt="" />)}</span>
            <b>${priceOf(s, c, w.fruit, w.max)}{w.qty > 1 && <small> each</small>}</b>
          </span>
        ))}
      </span>
      <span class="dd-offers">
        {offers.length ? offers.map((x) => <OfferChip key={x.o.player} s={s} viewer={viewer} o={x.o} of={of} ask={x.ask} res={x.res} />)
          : <span class="dd-none">{rush ? (settled ? 'No offer · left' : 'No offer') : 'No dice yet'}</span>}
      </span>
      {rush && settled && rush.winner !== null && (
        <span class={`dd-res ${rush.complete ? 'whole' : 'part'}`}>
          <b>+${rush.paid + rush.juice}</b>
          <span>{rush.reason && rush.reason !== 'alone' ? `${REASON_WORD[rush.reason]} · ` : ''}{rush.juice ? `$${rush.juice} juice · ` : ''}{rush.complete ? <>whole card <b class="dd-vp won"><VpStars n={rush.vpAwarded} /></b></> : 'part order, no star'}</span>
        </span>
      )}
    </>
  );
  const cls = `dd-card ${legal ? 'legal' : ''} ${dim ? 'dim' : ''} ${c.guest ? 'guest' : ''} ${stage ? `rs-${stage}` : ''} ${rush && settled ? (rush.winner === null ? 'left' : rush.complete ? 'whole' : 'part') : ''}`;
  if (onPick) {
    return <button type="button" class={cls} data-a={`dd-c${c.id}`} aria-label={`Place the die on ${label}`} onClick={(e) => { e.stopPropagation(); onPick(); }}>{inner}</button>;
  }
  return (
    <div class={cls} data-a={`dd-c${c.id}`} role="group" aria-label={`${label}${rush && settled ? ` ${rushLineOf(s, rush, viewer)}` : ''}`} ref={stage === 'now' ? intoView : undefined}>
      {inner}
    </div>
  );
}

/** The customer being settled is brought into view where the board scrolls. */
function intoView(el: HTMLElement | null) {
  if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'nearest' });
}

/** A card's price for one die today (the game's own figure: events included, a guest's price fixed); what is printed
 *  for a customer no longer in the row. */
function priceOf(s: GameState, c: Customer, f: FruitId, printed: number): number {
  const live = rowCustomers(s).find((x) => x.id === c.id);
  return (live && cardPrice(s, live, f)) || printed;
}

/** My dice on a customer, drawn small (the price sheet and its spoken name). */
function MyDice({ dice }: { dice: Placement[] }) {
  return <span class="dd-my-dice" aria-hidden="true">{dice.map((d) => <Gem f={d.fruit} pos={d.pos} size={22} />)}</span>;
}

/** The Price step's private sheet: one row for each customer this stall offered to. */
function PriceSheet({ s, viewer, shared, onConfirm }: { s: GameState; viewer: number; /** A shared phone: the sheet names whose it is. */ shared: boolean; onConfirm: (asks: Ask[]) => void }) {
  const rows = rowCustomers(s).filter((c) => placedBy(s, viewer, c.id).length > 0);
  const min = minAsk(s);
  const [prices, setPrices] = useState<Record<number, number>>(() => Object.fromEntries(rows.map((c) => [c.id, maxAsk(s, viewer, c.id)])));
  const asks: Ask[] = rows.map((c) => ({ customer: c.id, price: prices[c.id] ?? maxAsk(s, viewer, c.id) }));
  const why = validateAsks(s, viewer, asks);
  const total = asks.reduce((a, x) => a + x.price, 0);
  // A row out of sight below must not be missed: while the list can still be scrolled down, a mark says so.
  const list = useRef<HTMLDivElement>(null);
  const [below, setBelow] = useState(false);
  const measure = () => { const el = list.current; if (el) setBelow(el.scrollHeight - el.scrollTop - el.clientHeight > 8); };
  useEffect(() => {
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);
  const set = (id: number, v: number, max: number) => { fx.tap(); setPrices((p) => ({ ...p, [id]: Math.max(min, Math.min(max, v)) })); };
  return (
    <div class={`dd-sheet ${rows.length > 2 ? 'tight' : ''}`} role="group" aria-label="Your asking prices, secret until every stall has set theirs">
      <div class="dd-sheet-hd">
        <b class="tk-label">{shared ? `${s.players[viewer]?.name}: your asking prices` : 'Your asking prices'}</b>
        <span>{rows.length > 2 ? `One total price for each of your ${rows.length} customers. Secret until all are in.` : 'One total price per customer. Secret until all are in. Most dice wins, then the lowest price.'}</span>
      </div>
      <div class="dd-rows-box">
      <div class="dd-rows" ref={list} onScroll={measure}>
        {rows.map((c) => {
          const mine = placedBy(s, viewer, c.id);
          const max = maxAsk(s, viewer, c.id);
          const v = prices[c.id] ?? max;
          const of = cardPieces(c);
          const whole = mine.length === of;
          const rivals = offersOn(s, c.id).filter((o) => o.player !== viewer);
          const most = Math.max(0, ...rivals.map((o) => o.dice.length));
          const rivalsLine = rivals.length
            ? `${rivals.map((o) => `${s.players[o.player]?.name}: ${plural(o.dice.length, 'die', 'dice')}`).join(', ')}${most > mine.length ? ' · more dice than you: you cannot win this one' : most === mine.length ? ' · level on dice: the lowest price wins' : ' · you have the most dice'}`
            : 'No rival offer';
          return (
            <div class="dd-row" data-a={`dd-row-${c.id}`}>
              <span class="dd-row-who">
                <CustFace name={c.name} guest={c.guest} size={34} />
                <span class="dd-id">
                  <span class="dd-name">{titleOf(c)}</span>
                  <span class="dd-sub">{whole ? <>Whole card <b class="dd-vp won"><VpStars n={c.vp ?? 0} /></b></> : `${mine.length} of ${of} · cash only`}</span>
                </span>
                <MyDice dice={mine} />
              </span>
              <span class="dd-row-rivals">{rivalsLine}</span>
              <span class="dd-row-set">
                <span class="dd-quick">
                  {quickAsks(min, max).map((q) => (
                    <button type="button" class={`dd-q ${q === v ? 'on' : ''}`} aria-pressed={q === v} aria-label={`Ask ${titleOf(c)} $${q}${q === max ? ', the most' : q === min ? ', the least' : ''}`}
                      onClick={() => set(c.id, q, max)}>${q}{q === max ? <small>max</small> : q === min ? <small>min</small> : null}</button>
                  ))}
                </span>
                <span class="dd-step" role="group" aria-label={`Asking price for ${titleOf(c)}: $${v}, from $${min} to $${max}`}>
                  <button type="button" class="dd-pm" aria-label={`$1 less for ${titleOf(c)}`} disabled={v <= min} onClick={() => set(c.id, v - 1, max)}>−</button>
                  <b class="dd-price" data-a={`dd-price-${c.id}`} aria-live="polite">${v}</b>
                  <button type="button" class="dd-pm" aria-label={`$1 more for ${titleOf(c)}`} disabled={v >= max} onClick={() => set(c.id, v + 1, max)}>+</button>
                </span>
              </span>
            </div>
          );
        })}
      </div>
      {below && <span class="dd-more" data-a="dd-more" aria-hidden="true">▼ more below</span>}
      </div>
      <button type="button" class="btn primary big dd-go" data-a="dd-confirm" disabled={!!why} title={why ?? undefined}
        onClick={(e) => { e.stopPropagation(); fx.card(); onConfirm(asks); }}>
        Lock prices <small class="dd-go-sub">{plural(rows.length, 'customer')} · asking ${total} in all</small>
      </button>
    </div>
  );
}

/** Your rack in the Offer step: every free die is a button on your turn. */
function Hand({ s, viewer, myTurn, sel, onSel, onPass, armed, note }: {
  s: GameState; viewer: number; myTurn: boolean; sel: { f: FruitId; pos: number } | null; onSel: (d: { f: FruitId; pos: number } | null) => void;
  onPass: () => void; armed: boolean; note: string;
}) {
  const free = freeDice(s, viewer);
  const dice: { f: FruitId; pos: number; k: number }[] = [];
  for (const f of FRUITS) for (let pos = free[f].length - 1; pos >= 0; pos--) for (let k = 0; k < free[f][pos]; k++) dice.push({ f, pos, k });
  const placed = placedBy(s, viewer).length;
  const passed = !!s.offerPassed?.[viewer];
  return (
    <div class={`dd-hand ${myTurn ? 'turn' : ''}`}>
      <div class="dd-hand-hd">
        <span class="dd-hand-note" role="status">{note}</span>
        {myTurn && (
          <button type="button" class={`btn dd-pass ${armed ? 'armed' : ''}`} data-a="dd-pass" aria-label={armed ? 'Confirm: pass, and place no more dice today' : 'Pass: place no more dice today'}
            onClick={(e) => { e.stopPropagation(); onPass(); }}>
            {armed ? 'Sure? Pass for today' : placed ? 'Pass · done' : 'Pass'}
          </button>
        )}
      </div>
      <div class="dd-hand-dice" role="group" aria-label={`Your rack: ${dice.length ? plural(dice.length, 'die', 'dice') : 'no dice'} not placed, ${placed} placed`}>
        {dice.map((d) => {
          const green = stageAt(d.f, d.pos) === 'unripe';
          const takers = myTurn && !green ? legalCustomers(s, viewer, d.f, d.pos).length : 0;
          const on = !!sel && sel.f === d.f && sel.pos === d.pos && d.k === 0;
          const off = !myTurn || green || takers === 0;
          const why = green ? 'green, not ripe yet' : passed ? 'you passed' : !myTurn ? 'not your turn' : takers === 0 ? 'no customer takes it today' : `${plural(takers, 'customer')} would take it`;
          return (
            <button type="button" key={`${d.f}-${d.pos}-${d.k}`} class={`dd-die ${on ? 'on' : ''} ${green ? 'green' : ''} ${off ? 'off' : ''}`} data-a={`dd-die-${d.f}-${d.pos}`}
              aria-pressed={on} aria-disabled={off} aria-label={`${dieWords(d.f, d.pos)}: ${why}`}
              onClick={(e) => { e.stopPropagation(); if (off) return; fx.tap(); onSel(on ? null : { f: d.f, pos: d.pos }); }}>
              <Gem f={d.f} pos={d.pos} size={34} />
            </button>
          );
        })}
        {!dice.length && <span class="dd-none">{placed ? 'Every die is placed.' : 'No dice on your rack.'}</span>}
      </div>
    </div>
  );
}

/** The day's end on the board: what each stall took and the stars it won, in buying order. */
function Totals({ s, viewer }: { s: GameState; viewer: number }) {
  const hawker = s.results?.hawker ?? [];
  return (
    <div class="dd-totals" role="table" aria-label="Today, stall by stall">
      {rushTotals(s).map((t) => {
        const pl = s.players[t.player];
        const hk = hawker.filter((h) => h.player === t.player).reduce((a, h) => a + h.price, 0);
        return (
          <div class={`dd-tot ${t.player === viewer && !sharedPhone(s) ? 'me' : ''}`} role="row">
            <Swatch p={t.player} who={t.player === viewer ? shownAvatar(s.players, t.player) : pl.avatar} look={pl.look} size={20} />
            <span class="dd-tot-name" role="cell">{who(s, t.player, viewer)}</span>
            <b class="dd-tot-cash" role="cell">+${t.cash}</b>
            <span class="dd-tot-vp" role="cell">{t.vp ? <b class="dd-vp won" aria-label={`${plural(t.vp, 'star')} today`}>+<VpStars n={t.vp} /></b> : <span class="dd-nil">no star</span>}</span>
            <span class="dd-tot-all" role="cell">{hk ? `hawker $${hk} · ` : ''}{plural(vpOf(s, t.player), 'star')} · ${pl.cash}</span>
          </div>
        );
      })}
    </div>
  );
}

/** What the line over the board says: the step, and whose move it is. */
export function stepLine(s: GameState, viewer: number, myTurn: boolean, shared: boolean): { step: string; text: string } {
  const active = s.phase === 'stall' ? s.order[s.offerTurn ?? -1] : -1;
  const name = (p: number) => s.players[p]?.name ?? 'A stall';
  if (s.phase === 'stall') {
    if (myTurn) return { step: 'Offer', text: shared ? `${name(viewer)}: tap a die, then a customer` : 'Your turn: tap a die, then a customer' };
    // (your own turn is about to be handed to you: the board is still showing the last move)
    if (active === viewer && !shared) return { step: 'Offer', text: 'Your turn next…' };
    return { step: 'Offer', text: active >= 0 ? `${name(active)} is placing…` : 'Placing dice' };
  }
  if (s.phase === 'bid') {
    const left = s.order.filter((p) => s.asks?.[p] === null);
    if (myTurn) return { step: 'Price', text: 'Set one price for each customer' };
    return { step: 'Price', text: left.length ? `Waiting for ${left.map(name).join(', ')}` : 'Every price is in' };
  }
  return { step: 'Rush', text: 'Most dice wins, then the lowest price' };
}

/**
 * The board and what lies under it. `s` is the game as `viewer` may see it.
 */
export function DiceDay({ s, c }: { s: GameState; c: GameController }) {
  const { viewer } = c;
  const at = useDiceRush();
  const [sel, setSel] = useState<{ f: FruitId; pos: number } | null>(null);
  const [armed, setArmed] = useState(false);
  const shared = c.humans.length > 1;
  const human = s.players[viewer]?.kind === 'human';
  const mine = c.activeHuman && c.active === viewer && !c.busy && !c.handoffDue;
  const myTurn = s.phase === 'stall' && mine;
  const pricing = s.phase === 'bid' && mine;
  // A die stays picked only while it can still be placed (the turn, the die and the day are the same).
  const key = `${s.day}-${s.phase}-${s.placements?.length ?? 0}-${s.offerTurn ?? -1}`;
  const last = useRef(key);
  if (last.current !== key) { last.current = key; if (sel) setSel(null); if (armed) setArmed(false); }
  // An armed Pass falls back by itself, so a later tap is never read as its confirmation.
  useEffect(() => {
    if (!armed) return;
    const t = window.setTimeout(() => setArmed(false), 4000);
    return () => window.clearTimeout(t);
  }, [armed]);
  const customers = rowCustomers(s);
  const legal = myTurn && sel ? legalCustomers(s, viewer, sel.f, sel.pos) : [];
  const rush = s.phase === 'reveal' ? s.results?.rush ?? [] : null;
  const done = s.phase === 'reveal' && at === null && !c.busy;
  const line = stepLine(s, viewer, myTurn || pricing, shared);
  const place = (id: number) => {
    if (!sel) return;
    fx.buy();
    c.act({ kind: 'place', customer: id, fruit: sel.f, pos: sel.pos });
    setSel(null);
  };
  const pass = () => {
    if (!armed) { fx.tap(); setArmed(true); return; }
    fx.card();
    setArmed(false);
    c.act({ kind: 'passOffer' });
  };
  const passed = !!s.offerPassed?.[viewer];
  const note = myTurn ? (sel ? `${dieWords(sel.f, sel.pos)}: tap a lit customer` : 'Your rack · tap a die to offer it')
    : passed ? 'You have passed for today' : s.phase === 'stall' ? 'Your rack · wait for your turn' : 'Your rack';
  const cards = rush
    ? rush.map((r, i) => {
      const cust: Customer = customers.find((x) => x.id === r.customerId) ?? { id: r.customerId, name: r.name, wants: [], original: [], vp: r.vp, guest: r.guest };
      return <BoardCard key={r.customerId} s={s} viewer={viewer} c={cust} rush={r} stage={at === null ? 'done' : i < at - 1 ? 'done' : i === at - 1 ? 'now' : 'wait'} />;
    })
    : customers.map((cu) => {
      const ok = legal.includes(cu.id);
      return <BoardCard key={cu.id} s={s} viewer={viewer} c={cu} legal={ok} dim={!!sel && !ok} onPick={ok ? () => place(cu.id) : undefined} />;
    });
  return (
    <div class={`dd dd-${s.phase} n${cards.length} ${cards.length > 4 ? 'many' : ''} ${pricing ? 'pricing' : ''}`} data-a="dice-day">
      <div class={`dd-step-line ${myTurn || pricing ? 'turn' : ''}`}>
        <b class="dd-step-name">{line.step}</b>
        <span role="status" aria-live="polite">{rush && at !== null ? (at === 0 ? 'Every price is turned over' : `Customer ${at} of ${rush.length}`) : rush ? 'The day is settled' : line.text}</span>
        {rush && !done && <button type="button" class="dd-skip" onClick={(e) => { e.stopPropagation(); c.hurry(); }}>Skip</button>}
      </div>
      {pricing
        ? <PriceSheet key={`ps-${s.day}-${viewer}`} s={s} viewer={viewer} shared={shared} onConfirm={(asks) => c.act({ kind: 'asks', asks })} />
        : <div class="dd-board" role="group" aria-label="Today's customers and the dice offered to them">{cards}</div>}
      {s.phase === 'stall' && human && <Hand s={s} viewer={viewer} myTurn={myTurn} sel={sel} onSel={(d) => { setArmed(false); setSel(d); }} onPass={pass} armed={armed} note={note} />}
      {done && (
        <div class="dd-end">
          <Totals s={s} viewer={viewer} />
          <button type="button" class="btn primary big dd-go" data-a="dd-continue" onClick={(e) => { e.stopPropagation(); c.proceed(); }}>
            {s.day >= s.config.days ? 'See the results' : 'Continue to the evening'}
          </button>
        </div>
      )}
    </div>
  );
}
