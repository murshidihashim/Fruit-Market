// PLAN-146, Dice Market: the parts of the four selling screens (Offer, Price, Rush, Settled), drawn to the approved
// "revision 4" drawings (sell.html). The customers are the poster cards of the buying screens (dicePoster.tsx), in one
// row at one place on all four screens; under each card lies a zone of one fixed height whose content is the step's:
//   OfferZone   the rivals' dice on the card, then this stall's tray: one 44px slot for each piece the card takes
//   PriceZone   this stall's dice on the card with the price of each, what is too dear, the total and what it wins
//   LaneZone    the rush: one lane for each stall that offered (its dice, how many, its total)
//   SoldZone    the result: who sold and for how much, the stars, and one tag for each stall that lost
// Under the row: the line of what the rivals are doing, the price book (four flip cards), the table of every stall's
// prices, the day's standings; and the dock: your rack with Pass, or the step's main button.
// Everything here draws what it is given: the game as the stall on this phone may see it (a rival's prices are not in
// it before the rush, nor its dice that stand on no customer). The board that puts these together, and the words they
// share, are in game/panels/DiceDay.tsx. Styles: diceSell.css.
import { render, type ComponentChild, type ComponentChildren } from 'preact';
import { OfferedPiece, type OfferHand } from './offerHand';
import { useEffect, useRef, useState } from 'preact/hooks';
import { FRUIT, FRUITS, stageAt, type FruitId } from '../engine/data';
import {
  cardPrice, cashPerStar, saleExtras, cashStarsNow, diceFavourGain, diceRules, dieAt, fruitPriceMax, minAsk, ranking, rushSales, vpOf,
  type Customer, type FruitPrices, type GameState, type PricedOffer, type RushCard, type RushOffer, type RushReason,
} from '../engine/game';
import { STAGE_WORD } from '../engine/data';
import { FruitSvg } from './fruitIcons';
import { FavourGain, Gem, VpStar } from './gem';
import { DiceReward, hasStars } from './diceReward';
import { shownAvatar } from './looks';
import { Swatch } from './ticket';
import './diceSell.css';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export interface Die { fruit: FruitId; pos: number }
/** A die's spoken name: "Apple die showing 4, Fresh". */
export const dieWords = (f: FruitId, pos: number): string => `${FRUIT[f].name} die showing ${dieAt(pos)}, ${STAGE_WORD[stageAt(f, pos)]}`;
const diceWords = (dice: Die[]) => dice.map((d) => dieWords(d.fruit, d.pos)).join('; ');
/** Prices by fruit in words, in the fruits' order: "apple $4, mango $7". */
export function unitWords(unit: FruitPrices): string {
  return FRUITS.filter((f) => unit[f] !== undefined).map((f) => `${FRUIT[f].name.toLowerCase()} $${unit[f]}`).join(', ');
}

// ---------- sizes ----------

/** The heights of what lies under the row of cards, in px (diceSell.css draws them at these). */
export const SELL = {
  /** A slot of a tray, the tray's head, a line of a rival's dice over it. */
  slot: 44, trayHead: 17, rival: 24,
  /** The least and the most a zone is tall. */
  zoneMin: 142, zoneMax: 250,
  /** The space kept between the zones and what lies under them, and at the foot. */
  gap: 16,
} as const;

/** The tallest of what lies under the cards on any of the four screens, the dock included: the price book with its
 *  facts, the rivals' line and Lock prices; or, with many stalls, the day's standings and Continue. The zones get the
 *  height this leaves, so they are as tall on every step. */
export function sellBelow(stalls: number, order = false): number {
  const price = 18 + 116 + 34 + 30 + 68;
  const rush = 30 + 25 * stalls + 8 + 66;
  // (PLAN-149: on an order's due day its line stands over the standings)
  const settled = 20 + (stalls > 4 ? 28 : 32) * stalls + 8 + 68 + (order ? 34 : 0);
  return Math.max(price, rush, settled);
}

/** The least a zone may be: the tray of the day's largest card (two slots to a row) under one line of rivals' dice
 *  (two with five or six stalls). */
export function zoneLeast(stalls: number, pieces: number): number {
  const rows = Math.max(1, Math.ceil(pieces / 2));
  return Math.max(SELL.zoneMin, (stalls > 4 ? 2 : 1) * SELL.rival + 4 + SELL.trayHead + rows * SELL.slot + 6);
}

export interface SellSize {
  /** Every zone's height in px. */
  zone: number;
  /** The screen is too short for the cards, a zone and what lies under them: the page scrolls (the dock stays put). */
  long: boolean;
  /** The size of a die in a zone's lines: larger where the zone has the room. */
  die: number;
}

/** The zone's height for a screen that leaves `room` px under the cards (null: not measured yet). */
export function sellSize(room: number | null, stalls: number, pieces: number, order = false): SellSize {
  const least = zoneLeast(stalls, pieces);
  const free = room === null ? 222 : room - sellBelow(stalls, order) - SELL.gap;
  const zone = Math.round(Math.max(least, Math.min(SELL.zoneMax, free)));
  return { zone, long: free < least, die: zone >= 200 ? 20 : zone >= 168 ? 18 : 14 };
}

/** How the lanes of the rush are drawn so that the card with the most offers shows them all: 'roomy' (two lines, the
 *  larger dice), 'two' (two lines, small dice), 'one' (one line: the stall, how many, its total). */
export type LaneMode = 'roomy' | 'two' | 'one';
export function laneMode(zone: number, die: number, lanes: number): LaneMode {
  const room = zone - 22;
  if (lanes * (2 * die + 18) + (lanes - 1) * 3 <= room && die > 14) return 'roomy';
  if (lanes * 46 + (lanes - 1) * 3 <= room) return 'two';
  return 'one';
}

// ---------- small parts ----------

const who = (s: GameState, p: number, viewer: number, shared: boolean) => (p === viewer && !shared ? 'You' : s.players[p]?.name ?? 'A stall');
function Av({ s, p, viewer, size = 17 }: { s: GameState; p: number; viewer: number; size?: number }) {
  const pl = s.players[p];
  return <Swatch p={p} who={p === viewer ? shownAvatar(s.players, p) : pl?.avatar} look={pl?.look} size={size} />;
}
const seat = (p: number) => `sl-s${((p % 6) + 6) % 6}`;
/** Dice in a line; with four or more they stand closer. */
function Dice({ dice, size, dim }: { dice: Die[]; size: number; dim?: boolean }) {
  return <>{dice.map((d) => <i class={`sl-d ${dim ? 'dim' : ''}`}><Gem f={d.fruit} pos={d.pos} size={size} /></i>)}</>;
}
/** A zone with nothing to show but a word ("No offer from you", "No offers"). */
export function Quiet({ a, b, label }: { a: string; b?: string; label?: string }) {
  return <div class="sl-quiet" role="img" aria-label={label ?? `${a}${b ? ` ${b}` : ''}`}><b>{a}</b>{b && <small>{b}</small>}</div>;
}

// ---------- the rivals' dice on a card (PLAN-155) ----------

/** How the rivals' dice on a card are drawn in `room` px (null: as large as they come, the zone scrolls): large dice,
 *  smaller dice, or each stall with its number of dice. A line holds 3 large dice or 4 small ones beside the face. */
export function rivalFit(counts: number[], room: number | null): { mode: 'big' | 'small' | 'count'; die: number } {
  const need = (per: number, line: number) => counts.reduce((a, n) => a + Math.max(1, Math.ceil(n / per)) * line, 0);
  if (room === null || need(3, 26) <= room) return { mode: 'big', die: 22 };
  if (need(4, 20) <= room) return { mode: 'small', die: 16 };
  return { mode: 'count', die: 16 };
}

/**
 * The rivals' dice on a card, under it in the Offer and the Price steps: each stall's face and its dice, as large as
 * the room allows (rivalFit). A tap shows every stall's dice on the card large, yours beside them, with the names.
 * Never a price: the dice are offered in the open, the prices are secret.
 */
export function RivalDice({ s, viewer, shared, id, title, of, rivals, own, room, none, stand }: {
  s: GameState; viewer: number; shared: boolean; id: number; title: string; of: number; rivals: BoardOffer[];
  /** This stall's dice on the card, for the large view (null: none shown). */
  own: Die[] | null; room: number | null; none: string; stand?: string;
}) {
  const [open, setOpen] = useState(false);
  const fit = rivalFit(rivals.map((o) => o.dice.length), room);
  const said = (o: BoardOffer) => `${who(s, o.player, viewer, shared)}: ${diceWords(o.dice)}. ${o.dice.length} of ${of} pieces`;
  const standWords = stand ? <em class={stand === 'Fewer dice' ? 'bad' : ''}>{stand}</em> : null;
  if (!rivals.length) {
    return <div class="sl-rd none" style={room !== null ? `height:${room}px` : undefined}><span class="sl-rv none">{none}</span>{standWords}</div>;
  }
  return (
    <>
      <button type="button" class={`sl-rd ${fit.mode}`} style={room !== null ? `height:${room}px` : undefined} data-a={`dd-rivals-${id}`}
        aria-label={`Rival dice on ${title}: ${rivals.map(said).join('; ')}. Show them large`} onClick={(e) => { e.stopPropagation(); setOpen(true); }}>
        {rivals.map((o) => (fit.mode === 'count'
          ? <span class={`sl-rvc ${seat(o.player)}`} data-a={`dd-of-${id}-${o.player}`}><Av s={s} p={o.player} viewer={viewer} size={15} /><b>{o.dice.length}</b></span>
          : (
            <span class={`sl-rd-l ${seat(o.player)}`} data-a={`dd-of-${id}-${o.player}`}>
              <Av s={s} p={o.player} viewer={viewer} size={fit.mode === 'big' ? 18 : 15} /><span class="sl-rd-d"><Dice dice={o.dice} size={fit.die} /></span>
            </span>
          )))}
        {standWords}
      </button>
      {open && <OnBody><RivalPeek s={s} viewer={viewer} shared={shared} title={title} of={of} rivals={rivals} own={own} onClose={() => setOpen(false)} /></OnBody>}
    </>
  );
}

/** Draws its child in a layer on the page's body, over everything: the zones are containers, which would hold a
 *  fixed layer inside the card's column. */
function OnBody({ children }: { children: ComponentChild }) {
  const layer = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = document.createElement('div');
    document.body.appendChild(el);
    layer.current = el;
    return () => { render(null, el); el.remove(); layer.current = null; };
  }, []);
  useEffect(() => { if (layer.current) render(children, layer.current); });
  return null;
}

/** The large view of the dice on one card: every stall's, yours first. A tap anywhere closes it. */
function RivalPeek({ s, viewer, shared, title, of, rivals, own, onClose }: {
  s: GameState; viewer: number; shared: boolean; title: string; of: number; rivals: BoardOffer[]; own: Die[] | null; onClose: () => void;
}) {
  const rows = [...(own && own.length ? [{ player: viewer, dice: own }] : []), ...rivals];
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);
  return (
    <div class="sl-peek" role="dialog" aria-modal="true" aria-label={`Dice offered to ${title}`} data-a="dd-peek" onClick={onClose}>
      <div class="sl-peek-in">
        <div class="sl-peek-hd"><b>{title}</b><small>{`takes ${of} ${of === 1 ? 'piece' : 'pieces'} · dice offered so far`}</small></div>
        {rows.map((o) => (
          <div class={`sl-peek-r ${seat(o.player)} ${o.player === viewer ? 'me' : ''}`}>
            <span class="sl-peek-who"><Av s={s} p={o.player} viewer={viewer} size={26} /><b>{who(s, o.player, viewer, shared)}</b><small>{`${o.dice.length} of ${of}`}</small></span>
            <span class="sl-peek-d"><Dice dice={o.dice} size={32} /></span>
          </div>
        ))}
        <button type="button" class="sl-peek-x" data-a="dd-peek-close" onClick={onClose}>Close</button>
      </div>
    </div>
  );
}

// ---------- Offer ----------

export interface BoardOffer { player: number; dice: Die[] }

/**
 * Under a card in the Offer step. The rivals' dice on this card (each stall on its own line while they fit; otherwise
 * each stall with its number of dice), then this stall's tray. `lit`: the picked die may go here, and the tray is a
 * button that places it. `room`: the height the rivals' lines have.
 */
export function OfferZone({ s, viewer, shared, c, of, offers, mine, lit, off, room, onPlace, hand }: {
  hand?: OfferHand;
  s: GameState; viewer: number; shared: boolean; c: { id: number; title: string }; of: number; offers: BoardOffer[];
  /** Whether a tray is drawn (the stall on this phone is a person's), and whose it is. */
  mine: boolean; lit: boolean; off: boolean; room: number; onPlace?: () => void;
}) {
  const own = offers.find((o) => o.player === viewer)?.dice ?? [];
  const rivals = offers.filter((o) => o.player !== viewer || !mine);
  // PLAN-186 (the owner's UX mockups): the tray shows the dice placed on it and one place for the next, or, while the
  // picked die may go here, "+ Place here"
  const next = own.length < of;
  const tray = (
    <>
      <span class="sl-tray-hd"><b>{shared ? `${s.players[viewer]?.name}'s tray` : 'Your tray'} · {own.length}</b></span>
      <span class={`sl-slots ${own.length ? 'has' : ''}`} aria-hidden={!hand || lit}>
        {own.map((d,i) => {
          const gem = <Gem f={d.fruit} pos={d.pos} size={own.length > 2 ? 30 : 38} />;
          return <span class="sl-slot full">{hand && !lit ? <OfferedPiece hand={hand} from={c.id} fruit={d.fruit} pos={d.pos} copy={i}>{gem}</OfferedPiece> : gem}</span>;
        })}
        {next && (lit ? <span class="sl-here">+ Place here</span> : !own.length && <span class="sl-slot next" />)}
      </span>
    </>
  );
  const trayWords = `${shared ? `${s.players[viewer]?.name}'s` : 'Your'} tray for ${c.title}: ${own.length ? `${diceWords(own)}. ` : ''}${own.length} of ${of} pieces`;
  return (
    <div class={`sl-oz ${off ? 'off' : ''} ${lit ? 'lit' : ''}`}>
      <RivalDice s={s} viewer={viewer} shared={shared} id={c.id} title={c.title} of={of} rivals={rivals} own={mine ? own : null} room={room} none={mine ? 'No rival offers' : 'No offers yet'} />
      {mine && (lit && onPlace
        ? <button type="button" class="sl-tray lit" data-a={`dd-tray-${c.id}`} aria-label={`${c.title}: place the picked die on this tray. ${own.length} of ${of} pieces are yours`} onClick={(e) => { e.stopPropagation(); onPlace(); }}>{tray}</button>
        : <div class="sl-tray" data-a={`dd-tray-${c.id}`} role={hand ? "group" : "img"} aria-label={trayWords}>{tray}</div>)}
    </div>
  );
}

/** What a stall has done in the Offer step, in words. */
function offerSaid(n: number, passed: boolean, turn: boolean, once = false): string {
  // (PLAN-150: with one turn each, a stall that has had its turn is "done")
  const out = once ? 'done' : 'passed';
  return passed ? (n ? `placed ${n} · ${out}` : out) : n ? `placed ${n}` : turn ? 'placing…' : once ? 'waiting' : 'no dice yet';
}

/**
 * The line under the cards in the Offer step: what each other stall has done ("Pak Din placed 2 · Benny passed"). It
 * is one line on every screen: where the names do not fit it (five or six stalls; four on a narrow phone, or long
 * names) each stall is its mark with the number of dice it has placed and a tick once it has passed, then how many
 * stalls are still placing. `wide`: the board's width (the line is measured again when it changes).
 */
export function OfferLine({ s, viewer, shared, placed, wide }: { s: GameState; viewer: number; shared: boolean; placed: (p: number) => number; wide?: number }) {
  const turn = s.order[s.offerTurn ?? -1];
  const once = diceRules(s.config).offerTurns === 'once';
  const others = s.order.filter((p) => p !== viewer);
  // The names are written out where they fit one line. Whether they do is reckoned from their length first (so the
  // line is drawn right the first time), then measured: a line found too long stays short for the rest of the step.
  const words = others.map((p) => `${who(s, p, viewer, shared)} ${offerSaid(placed(p), !!s.offerPassed?.[p], p === turn, once)}`);
  const reckoned = words.reduce((a, w) => a + 21 + 5.6 * w.length, 14 * (others.length - 1)) > (wide ?? 390) - 24;
  const key = `${wide ?? 0}|${s.day}`;
  const said = words.join('|');
  const line = useRef<HTMLDivElement | null>(null);
  const [tight, setTight] = useState<string | null>(null);
  const brief = others.length > 3 || reckoned || tight === key;
  useEffect(() => {
    const el = line.current;
    if (!el || brief || typeof getComputedStyle !== 'function') return;
    let need = 0;
    for (const it of Array.from(el.children)) need += it.getBoundingClientRect().width;
    const cs = getComputedStyle(el);
    const room = el.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0) - (parseFloat(cs.columnGap) || 0) * (el.children.length - 1);
    if (need > room + 0.5) setTight(key);
  }, [brief, key, said]);
  if (!others.length) return null;
  const left = others.filter((p) => !s.offerPassed?.[p]).length;
  return (
    <div class={`sl-line one ${brief ? 'brief' : ''}`} ref={line} role="status" aria-label="The other stalls">
      {others.map((p) => {
        const n = placed(p);
        const passed = !!s.offerPassed?.[p];
        const name = who(s, p, viewer, shared);
        return (
          <span class={`sl-line-it ${passed ? 'out' : ''} ${p === turn ? 'now' : ''}`} data-a={`dd-st-${p}`}>
            <Av s={s} p={p} viewer={viewer} />
            {brief
              ? <><span class="sl-sr">{name} {offerSaid(n, passed, p === turn, once)}</span><b aria-hidden="true">×{n}</b>{passed ? <i class="sl-tick" aria-hidden="true" /> : p === turn && <i class="sl-dots" aria-hidden="true">…</i>}</>
              : <><b>{name}</b>{' '}{offerSaid(n, passed, p === turn, once)}</>}
          </span>
        );
      })}
      {brief && <span class="sl-line-it" aria-hidden="true"><b>{left ? `${left} placing` : once ? 'all done' : 'all passed'}</b></span>}
    </div>
  );
}

// ---------- Price ----------

/** What the rivals' dice on a card mean for this stall's offer there, in two words (never a price). */
export function standWord(mine: number, most: number): string {
  if (mine === 0) return '';
  return most > mine ? 'Fewer dice' : most === mine && most > 0 ? 'Level' : 'Most dice';
}

/**
 * Under a card in the Price step: this stall's dice there, by fruit, each with the price of one; a fruit priced above
 * the card's own price is faint with a tag saying so ("$4 > $3 max") and is not counted; then the total and what the
 * offer is (part order, whole card). `prices`: null while this stall has set none (its dice stand without a price).
 */
export function PriceZone({ s, viewer, shared = false, c, title, of, placed, offer, prices, rivals, die, label, total }: {
  s: GameState; viewer: number; shared?: boolean; title: string; of: number; c: Customer; placed: Die[]; offer: PricedOffer | null; prices: FruitPrices | null;
  rivals: BoardOffer[]; die: number; label: string;
  /** With one asking price for each customer (the older rule): this stall's price here, once set. */
  total?: number | null;
}) {
  if (!placed.length) {
    return (
      <div class="sl-pz none" data-a={`dd-line-${c.id}`}>
        <RivalDice s={s} viewer={viewer} shared={shared} id={c.id} title={title} of={of} rivals={rivals} own={null} room={null} none="No rival" />
        <Quiet a="No offer" b="from you" label={label} />
      </div>
    );
  }
  const out = offer?.out ?? [];
  const most = Math.max(0, ...rivals.map((o) => o.dice.length));
  const counted = offer ? offer.dice.length : placed.length;
  const stand = standWord(counted, most);
  return (
    <div class={`sl-pz ${offer && !offer.dice.length ? 'dear' : ''}`} data-a={`dd-line-${c.id}`} role="group" aria-label={label}>
      <RivalDice s={s} viewer={viewer} shared={shared} id={c.id} title={title} of={of} rivals={rivals} own={placed} room={null} none="No rival" stand={stand} />
      <div class="sl-pz-rows" aria-hidden="true">
        {FRUITS.filter((f) => placed.some((d) => d.fruit === f)).map((f) => {
          const dear = out.some((d) => d.fruit === f);
          return (
            <>
              <div class={`sl-pz-row ${f} ${dear ? 'dear' : ''}`}>
                {/* three dice or more of one fruit stand smaller, so the price beside them is read whole */}
                <Dice dice={placed.filter((d) => d.fruit === f)} size={placed.filter((d) => d.fruit === f).length > 2 ? Math.min(die, 14) : die} dim={dear} />
                {prices?.[f] !== undefined && <b>${prices[f]}</b>}
              </div>
              {dear && <div class="sl-dtag">${prices?.[f]} &gt; ${cardPrice(s, c, f)} max</div>}
            </>
          );
        })}
      </div>
      <div class="sl-pz-sum" aria-hidden="true">
        {offer
          ? <><b>{offer.dice.length ? `= $${offer.ask}` : 'Too pricey'}</b>{offer.premium > 0 && <i>+${offer.premium} display</i>}{(offer.bonus ?? 0) > 0 && <i>+${offer.bonus} stand</i>}
            <span class={offer.complete ? 'whole' : ''}>{offer.complete ? <>Whole <DiceReward s={s} vp={c.vp ?? 0} /></> : offer.dice.length ? 'Part order' : 'No offer'}</span></>
          : <><b class="wait">{typeof total === 'number' ? `= $${total}` : '$ ?'}</b><span>{placed.length} of {(c.original?.length ? c.original : c.wants).reduce((a, w) => a + w.qty, 0)}</span></>}
      </div>
    </div>
  );
}

/** The rivals' dice on a card as each stall's mark with its number (never which dice cost what), and how this stall's
 *  offer stands against them. */
/**
 * The price book: four flip cards in the fruits' order, one price for each fruit this stall placed (the others lie
 * flat, "not offered"), and under each what every customer it was offered to pays for it and the most it may ask.
 * `onSet` absent: the prices are locked (no buttons).
 */
export function FlipStrip({ s, viewer, shared, mine, prices, low, onSet, facts = true }: {
  s: GameState; viewer: number; shared: boolean; mine: FruitId[]; prices: FruitPrices;
  /** PLAN-185: the small print under each price (off where the contest under the book says it per customer). */
  facts?: boolean;
  /** For each fruit, the highest price every customer it stands on still pays. */
  low: FruitPrices; onSet?: (f: FruitId, v: number) => void;
}) {
  const min = minAsk(s);
  const shown = mine.length ? FRUITS.filter((f) => mine.includes(f)) : FRUITS;
  return (
    <div class="sl-book" role="group" aria-label={`${shared ? `${s.players[viewer]?.name}: your` : 'Your'} prices, secret until every stall has set theirs`}>
      <div class="sl-book-hd"><b class="tk-label">{shared ? `${s.players[viewer]?.name}: your price book` : 'Your price book'}</b><small>one price per fruit · {onSet ? 'secret until all are in' : 'locked'}</small></div>
      {/* PLAN-185 (UX review 10): only the fruits offered today take the room; one fruit gets the whole width */}
      <div class="sl-flip" role="group" aria-label="A price for each fruit" style={`--n:${Math.max(1, Math.min(4, shown.length))}`}>
        {shown.map((f) => {
          if (!mine.includes(f)) {
            return (
              <div class={`sl-fc flat ${f}`} data-a={`dd-dial-${f}`} aria-label={`${FRUIT[f].plural}: not offered today`}>
                <i class="sl-hinge" /><span class="sl-fc-name">{FRUIT[f].name}</span>
                <span class="sl-fc-num"><FruitSvg id={f} size={18} alt="" /><span>—</span></span>
                <span class="sl-fc-flat">not offered</span>
              </div>
            );
          }
          const max = fruitPriceMax(s, viewer, f);
          const v = prices[f] ?? min;
          const word = FRUIT[f].plural.toLowerCase();
          return (
            <div class={`sl-fc ${f} ${onSet ? '' : 'locked'}`} data-a={`dd-dial-${f}`}>
              <i class="sl-hinge" /><span class="sl-fc-name">{FRUIT[f].name}</span>
              <span class="sl-fc-num" role="group" aria-label={`Price for each of your ${word}: $${v}, from $${min} to $${max}`}>
                <FruitSvg id={f} size={18} alt="" /><b data-a={`dd-unit-${f}`} aria-live="polite">${v}</b>
              </span>
              {onSet
                ? (
                  <span class="sl-fc-btns">
                    <button type="button" data-a={`dd-less-${f}`} aria-label={`$1 less for ${word}`} disabled={v <= min} onClick={(e) => { e.stopPropagation(); onSet(f, v - 1); }}><span>−</span></button>
                    <button type="button" data-a={`dd-more-${f}`} aria-label={`$1 more for ${word}`} disabled={v >= max} onClick={(e) => { e.stopPropagation(); onSet(f, v + 1); }}><span>+</span></button>
                  </span>
                )
                : <span class="sl-fc-flat">locked</span>}
            </div>
          );
        })}
      </div>
      {facts && <div class="sl-facts" aria-hidden="true" style={`--n:${Math.max(1, Math.min(4, shown.length))}`}>
        {shown.map((f) => (mine.includes(f)
          ? <span>{priceFacts(low[f] ?? min, fruitPriceMax(s, viewer, f)).map((l, i) => <>{i > 0 && <br />}{l.k} <b>${l.v}</b></>)}</span>
          : <span>&nbsp;</span>))}
      </div>}
    </div>
  );
}

/** PLAN-155: the small print under a fruit's price: the most every customer it stands on pays, and the most any
 *  one of them pays (one line when they are the same). */
export function priceFacts(all: number, top: number): { k: string; v: number }[] {
  return all >= top ? [{ k: 'Everyone pays', v: all }] : [{ k: 'Everyone pays', v: all }, { k: 'Highest', v: top }];
}

/** The line over Lock prices: which stalls have set their prices and which are still at it (never a price). */
export function PricingLine({ s, viewer, shared }: { s: GameState; viewer: number; shared: boolean }) {
  const others = s.order.filter((p) => p !== viewer);
  if (!others.length) return null;
  // with four stalls or more the names do not fit one line: each stall's mark with a tick or dots, then how many are left
  const brief = others.length > 2;
  const left = others.filter((p) => s.asks?.[p] === null).length;
  return (
    <div class={`sl-line ${brief ? 'brief' : ''}`} role="status" aria-label="The other stalls' prices">
      {others.map((p) => {
        const wait = s.asks?.[p] === null;
        const name = who(s, p, viewer, shared);
        return (
          <span class={`sl-line-it ${wait ? 'now' : ''}`}>
            <Av s={s} p={p} viewer={viewer} />{brief ? <span class="sl-sr">{name}</span> : <b>{name}</b>}
            {wait ? (brief ? <i class="sl-dots" role="img" aria-label="still pricing">…</i> : ' pricing…') : <i class="sl-tick" role="img" aria-label="prices set" />}
          </span>
        );
      })}
      {brief && <span class="sl-line-it" aria-hidden="true"><b>{left ? `${left} still pricing` : 'all set'}</b></span>}
    </div>
  );
}

// ---------- Rush ----------

/** Why a stall lost a customer, as the tag under the card says it. */
export const LOST_TAG: Record<RushReason, string> = {
  // PLAN-170: 'quantity' (more dice won the whole offer) cannot happen under the pooled rule; it shows no tag
  alone: '', quantity: '', price: 'Higher price', freshness: 'Less fresh', haggler: 'Haggler', order: 'Later buyer',
};
/** The tag of one losing offer (an offer with no die the customer may buy is too dear, whatever beat it). */
export const lostTag = (o: RushOffer): string => (o.count === 0 ? 'Too pricey' : LOST_TAG[o.why]);
/** The same in one short word, for a zone with many stalls to name (the full words are spoken). */
export const LOST_SHORT: Record<RushReason, string> = { alone: '', quantity: '', price: 'Pricier', freshness: 'Staler', haggler: 'Haggler', order: 'Later' };
export const lostShort = (o: RushOffer): string => (o.count === 0 ? 'Pricey' : LOST_SHORT[o.why]);

/** A rush offer's spoken name: whose, which dice, how many of the card's pieces, its total and its prices. */
export function offerWords(s: GameState, viewer: number, shared: boolean, o: RushOffer, of: number, res?: string): string {
  const units = o.unit && unitWords(o.unit);
  const dear = o.out?.length ? `. Too pricey for this customer, back on the rack: ${diceWords(o.out)}` : '';
  return `${who(s, o.player, viewer, shared)}: ${o.dice.length ? `${diceWords(o.dice)}. ` : ''}${o.dice.length} of ${of} pieces${o.count ? `, asks $${o.ask}` : ', too pricey'}${units ? `. Prices: ${units}` : ''}${dear}${res ? `. ${res}` : ''}`;
}

/** The tag of a fruit priced above what the card pays for it: "$4 > $3 max". */
function dearTags(o: RushOffer, pays: (f: FruitId) => number | undefined): string[] {
  return FRUITS.filter((f) => o.out?.some((d) => d.fruit === f)).map((f) => (o.unit?.[f] !== undefined && pays(f) !== undefined ? `$${o.unit[f]} > $${pays(f)} max` : 'too pricey'));
}

/** Under a card in the rush, before its customer is settled: one lane for each stall that offered. */
export function LaneZone({ s, viewer, shared, r, of, mode, die, pays }: {
  s: GameState; viewer: number; shared: boolean; r: RushCard; of: number; mode: LaneMode; die: number; pays: (f: FruitId) => number | undefined;
}) {
  if (!r.offers.length) return <Quiet a="No offers" />;
  const size = mode === 'roomy' ? die : 14;
  // in buying order, as the offers were made (the result's own order names the winner first: not before it is settled)
  const lanes = [...r.offers].sort((a, b) => s.order.indexOf(a.player) - s.order.indexOf(b.player));
  return (
    <div class={`sl-lanes ${mode}`}>
      {lanes.map((o) => {
        const tags = dearTags(o, pays);
        // a lane is as narrow as its card: three or four dice beside the stall's face are drawn small
        const n = o.dice.length + (o.out?.length ?? 0);
        const sz = n > 2 ? 13 : Math.min(size, 18);
        return (
          <div class={`sl-lane ${seat(o.player)} ${o.player === viewer && !shared ? 'me' : ''} ${o.count ? '' : 'gone'}`} role="img" data-a={`dd-of-${r.customerId}-${o.player}`} aria-label={offerWords(s, viewer, shared, o, of)}>
            {mode === 'one'
              ? <span class="sl-lr"><Av s={s} p={o.player} viewer={viewer} size={15} /><span class="sl-n">{o.count}/{of}</span>{!!o.out?.length && <i class="sl-dearn">+{o.out.length}</i>}<b class="sl-tot">{o.count ? `$${o.ask}` : '–'}</b></span>
              : (
                <>
                  <span class={`sl-lr ${n > 3 ? 'd4' : ''}`}><Av s={s} p={o.player} viewer={viewer} size={n > 2 ? 15 : 17} /><Dice dice={o.out ?? []} size={sz} dim /><Dice dice={o.dice} size={sz} /></span>
                  {tags.map((t) => <span class="sl-dtag">{t}</span>)}
                  <span class="sl-lr"><span class="sl-n">{o.count}/{of}</span><b class="sl-tot">{o.count ? `$${o.ask}` : '–'}</b></span>
                </>
              )}
          </div>
        );
      })}
    </div>
  );
}

/** What a winner was paid on top of its price: the Juice Bar's tip and the Premium Display's bonus. */
export const rushExtras = (r: RushCard): number => saleExtras(r);

/** What a settled card needs of a zone (PLAN-170: a SOLD box for each stall that sold, what was paid on top, a tag for
 *  each stall that lost, the foot). `compact`: the other sellers' boxes on one line. */
export const soldNeed = (r: RushCard, narrow = false, compact = false): number => {
  if (r.winner === null) return 40 + r.offers.length * 33;
  // (on a narrow phone, or with $10 or more, "Sold" and what was paid may stand on two lines)
  const full = (got: number) => 53 + (narrow || got > 9 ? 16 : 0);
  const others = rushSales(r).filter((x) => x.player !== r.winner);
  return full(r.paid + rushExtras(r)) + others.reduce((a, x) => a + (compact ? 27 : full(x.paid + saleExtras(x))), 0)
    + (rushExtras(r) ? 17 : 0) + r.offers.filter((o) => !o.won).length * 33 + 36;
};

/**
 * Under a card once its customer is settled (PLAN-170): a yellow SOLD box for every stall that sold (the stall that
 * keeps the card first: who, the dice, what was paid), what was paid on top (Juice Bar, Premium Display), one tag for
 * each stall that lost saying why, and at the foot what the card gave: "+1 Favour Card" with the face of the stall that
 * gets it, or "No Favour Card". `compact`: the other sellers' boxes on one line (no dice). `tight`: every box on one
 * line and the tags short (the zone has not the height for more).
 */
export function SoldZone({ s, viewer, shared, r, of, tight, compact = false, die, label }: {
  s: GameState; viewer: number; shared: boolean; r: RushCard; of: number; tight: boolean; compact?: boolean; die: number; label: string;
}) {
  const losers = r.offers.filter((o) => !o.won);
  const lost = losers.map((o) => (
    <div class={`sl-lose ${seat(o.player)}`} role="img" data-a={`dd-of-${r.customerId}-${o.player}`} aria-label={offerWords(s, viewer, shared, o, of, lostTag(o) ? `back · ${lostTag(o).toLowerCase()}` : 'back')}>
      <Av s={s} p={o.player} viewer={viewer} size={tight ? 15 : 17} /><b class="sl-why" title={lostTag(o)}>{tight ? lostShort(o) : lostTag(o)}</b>
    </div>
  ));
  if (r.winner === null) {
    if (!r.offers.length) return <Quiet a="No offers" label={label} />;
    return <div class={`sl-sold none ${tight ? 'tight' : ''}`} role="group" aria-label={label}><Quiet a={r.offers.length ? 'No sale' : 'No offers'} />{lost}</div>;
  }
  const top = r.offers.find((o) => o.player === r.winner);
  // the dice the stall that keeps the card sold (the pooled rule: perhaps not all it offered)
  const win = top && (top.sold ? { ...top, dice: top.sold } : top);
  const gain = r.paid + rushExtras(r);
  /** One stall's SOLD box. `one`: on one line (its face, SOLD, what it was paid). */
  const box = (p: number, dice: { fruit: FruitId; pos: number }[], got: number, words: string | undefined, data: string, one: boolean) => (
    <div class={`sl-zs ${one ? 'one' : ''} ${p === viewer && !shared ? 'me' : ''}`} data-a={data}>
      <span class={`sl-lr ${dice.length > 3 ? 'd4' : ''}`} role="img" aria-label={words}>
        <Av s={s} p={p} viewer={viewer} size={one ? 13 : 17} />{!one && <Dice dice={dice} size={dice.length > 3 ? 13 : dice.length === 3 ? 14 : Math.min(die, 18)} />}
        {one && <><b class="sl-sold-w">Sold</b><b class="sl-gain">+${got}</b></>}
      </span>
      {!one && <span class={`sl-lr sl-paid ${got > 9 ? 'wide' : ''}`}><b class="sl-sold-w">Sold</b><b class="sl-gain">+${got}</b></span>}
    </div>
  );
  // PLAN-150 (the pooled rule): the other stalls that sold dice to this customer, under the stall that keeps the card
  const also = rushSales(r).filter((x) => x.player !== r.winner).map((x) => {
    const got = x.paid + saleExtras(x);
    return box(x.player, x.dice, got, `${who(s, x.player, viewer, shared)} sold ${diceWords(x.dice)} for $${got}`, `dd-also-${r.customerId}-${x.player}`, tight || compact);
  });
  return (
    <div class={`sl-sold ${tight ? 'tight' : ''}`} role="group" aria-label={label}>
      {box(r.winner, win?.dice ?? [], gain, win ? offerWords(s, viewer, shared, win, of, 'sold') : undefined, `dd-res-${r.customerId}`, tight)}
      {also}
      {rushExtras(r) > 0 && <div class="sl-extra" aria-hidden="true">{[r.juice ? `$${r.juice} juice` : '', r.premium ? `$${r.premium} display` : '', r.stand ? `$${r.stand} stand` : '', r.taste ? `$${r.taste} taste` : ''].filter(Boolean).join(' · ')}</div>}
      {lost}
      <RewardFoot s={s} viewer={viewer} p={r.complete ? r.winner : null} vp={r.vpAwarded} tight={tight} />
    </div>
  );
}

/**
 * The foot of a settled tray (PLAN-170): "+1 Favour Card" with the face of stall `p`, which gets it (a whole customer
 * card, a standing order delivered in full), or, with `p` null, "No Favour Card". Games under the old rules with stars
 * say the stars instead.
 */
export function RewardFoot({ s, viewer, p, vp, order = false, tight = false }: { s: GameState; viewer: number; p: number | null; vp: number; order?: boolean; tight?: boolean }) {
  const stars = hasStars(s);
  if (s.config.r7 && s.day === s.config.days) return null;
  if (p === null) return <div class="sl-rw sl-foot part" aria-hidden="true"><span>{stars ? 'No star' : 'No Favour Card'}</span></div>;
  return (
    <div class="sl-rw sl-foot whole" aria-hidden="true">
      <span>{!tight && <Av s={s} p={p} viewer={viewer} size={15} />}{stars ? <><b>+{vp}</b> <VpStar /></> : <><b>+{diceFavourGain(s.config, order)}</b> <FavourGain /></>}</span>
      <span class="sl-rw-w">{stars ? (vp === 1 ? 'Star' : 'Stars') : 'Favour Card'}</span>
    </div>
  );
}

/** Every stall's price for each fruit, as turned over at the rush: a row for each stall that set one, in buying order,
 *  the fruits in the price book's order, each price drawn as a small flipped card. */
export function PriceTable({ s, viewer, shared }: { s: GameState; viewer: number; shared: boolean }) {
  const sets = s.order.map((p) => ({ p, unit: s.fruitAsks?.[p] ?? {} })).filter((x) => FRUITS.some((f) => x.unit[f] !== undefined));
  if (!sets.length) return null;
  return (
    <div class={`sl-ptab ${sets.length > 4 ? 'many' : ''}`} role="table" aria-label="Every stall's price for each fruit">
      <div class="sl-pt-row hd" role="row">
        <span class="sl-pt-lbl" role="columnheader">Price each</span>
        {FRUITS.map((f) => <span role="columnheader" aria-label={FRUIT[f].name}><FruitSvg id={f} size={16} alt="" /></span>)}
      </div>
      {sets.map(({ p, unit }) => (
        <div class={`sl-pt-row ${seat(p)} ${p === viewer && !shared ? 'me' : ''}`} role="row" data-a={`dd-units-${p}`} aria-label={`${who(s, p, viewer, shared)}: ${unitWords(unit)}`}>
          <span class="sl-pt-who" role="rowheader"><Av s={s} p={p} viewer={viewer} size={18} /><span>{who(s, p, viewer, shared)}</span></span>
          {FRUITS.map((f) => (unit[f] !== undefined ? <b role="cell">${unit[f]}</b> : <em role="cell" aria-label="none">–</em>))}
        </div>
      ))}
    </div>
  );
}

// ---------- Settled ----------

export interface DayTotal { player: number; cash: number; vp: number; cards: number; /** PLAN-169: favour cards won today. */ fav?: number }

/** The day's standings, the leader first: what each stall took today and the stars it won, then its stars and cash.
 *  PLAN-169: without stars, the favour cards its whole cards gave, then its cash (the score). */
export function Standings({ s, viewer, shared, totals }: { s: GameState; viewer: number; shared: boolean; totals: DayTotal[] }) {
  const hawker = s.results?.hawker ?? [];
  return (
    <div class={`sl-res ${totals.length > 4 ? 'many' : ''}`} role="table" aria-label="Today, stall by stall">
      <div class="sl-res-row hd" role="row"><span role="columnheader">Stalls</span><span role="columnheader">Today</span><span role="columnheader">Total</span></div>
      {ranking(s).map((p) => {
        const stars = hasStars(s);
        const t = totals.find((x) => x.player === p) ?? { player: p, cash: 0, vp: 0, cards: 0, fav: 0 };
        const pl = s.players[p];
        const hk = hawker.filter((h) => h.player === p).reduce((a, h) => a + h.price, 0);
        // PLAN-169: without stars, the favour cards won today, and the total is the cash alone.
        const fav = stars ? 0 : t.fav ?? 0;
        return (
          <div class={`sl-res-row ${seat(p)} ${p === viewer && !shared ? 'me' : ''}`} role="row" data-a={`dd-tot-${p}`}>
            <span class="sl-res-who" role="rowheader"><Av s={s} p={p} viewer={viewer} size={22} /><span>{who(s, p, viewer, shared)}</span></span>
            <span class={`sl-res-gain ${t.cash || t.vp || fav ? '' : 'none'}`} role="cell" aria-label={`today $${t.cash}${stars ? (t.vp ? `, ${plural(t.vp, 'star')}` : ', no star') : fav ? `, ${plural(fav, 'favour card')}` : ''}${hk ? `, the hawker paid $${hk} of it` : ''}`}>
              {t.cash || t.vp || fav ? <>+${t.cash}{t.vp > 0 && <span>+{t.vp}<VpStar /></span>}{fav > 0 && <span>+{fav}<FavourGain /></span>}{hk > 0 && <small>hawker ${hk}</small>}</> : '–'}
            </span>
            {stars
              ? <span class="sl-res-tot" role="cell" aria-label={`${plural(vpOf(s, p), 'star')} and $${pl.cash} in all`}><span><VpStar />{vpOf(s, p)}</span><b>${pl.cash}</b></span>
              : <span class="sl-res-tot" role="cell" aria-label={`$${pl.cash} in all`}><b>${pl.cash}</b></span>}
          </div>
        );
      })}
      {endLine(s, viewer, shared)}
    </div>
  );
}

/** PLAN-155: under the standings, what the stars would be if the game ended now, cash counted (every $10 a star), so
 *  the results' stars are no surprise. None where cash earns no stars. */
function endLine(s: GameState, viewer: number, shared: boolean) {
  const rate = cashPerStar(s);
  if (rate <= 0) return null;
  const all = ranking(s).map((p) => ({ p, n: vpOf(s, p) + cashStarsNow(s, p) }));
  return (
    <p class="sl-res-end" data-a="dd-if-end">
      <b>{s.day >= s.config.days ? 'With cash counted' : 'If the game ended now'}</b> (every ${rate} = 1 <VpStar />):{' '}
      {all.map((x, i) => <>{i > 0 && ' · '}<span class="sl-res-endp">{who(s, x.p, viewer, shared)} <VpStar />{x.n}</span></>)}
    </p>
  );
}

// ---------- the dock ----------

/** The foot of the screen: your rack with Pass, or the step's main button. It stays at the bottom of the screen. */
export function Dock({ cls = '', children }: { cls?: string; children: ComponentChildren }) {
  return <div class={`sl-dock ${cls}`}>{children}</div>;
}

/** The rush's progress: which customer is being settled, as words and as a bar of one piece for each customer. */
export function RushProgress({ at, n, onAll, order }: { at: number | null; n: number; onAll?: () => void; /** PLAN-149: the last piece is the standing order due today. */ order?: boolean }) {
  const k = at ?? n;
  return (
    <>
      <div class="sl-prog">
        <b>{at === 0 ? 'Every price is turned over' : at === null ? 'Settling customers' : order && k >= n ? 'Settling the standing order' : `Settling customers · ${k} of ${order ? n - 1 : n}`}</b>
        <span class="sl-bar" aria-hidden="true">{Array.from({ length: n }, (_, i) => <i class={i < k ? 'on' : ''} />)}</span>
      </div>
      {onAll && <button type="button" class="sl-btn" data-a="dd-skip" onClick={(e) => { e.stopPropagation(); onAll(); }}>Settle all</button>}
    </>
  );
}
