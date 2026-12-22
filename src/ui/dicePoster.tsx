// PLAN-146, Dice Market: the parts every screen of the mode shares (the approved "revision 4" drawings).
//   PosterCard   a customer as the physical poster card: the name on a band in the customer type's colour, the portrait,
//                a row of fruit pips for each fruit with the price printed for one piece, the lowest die taken bottom
//                left and the card's stars bottom right. Built from the game's own card art (deckArt.ts, fruitIcons.tsx).
//   CardRow      the customers side by side at full size. With more cards than fit, the row scrolls sideways and snaps,
//                and the next card shows cut off at the edge; a card is never drawn smaller to fit. Under each card
//                lies its zone (what the step of the day puts there), which scrolls with its card.
//   PhaseBar     the step of the day and whose move it is, at one fixed height under the Tomorrow strip.
//   PickIcon     a die as a small flat shape in its fruit's colour, with no number (what a rival bought this morning).
// Everything here draws what it is given: the game as the stall on this phone may see it. Styles: dicePoster.css.
import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { fruitIcon } from './tabletop/assets';
import { printBack, printCard } from './tabletop/printIndex';
import { isReduced } from './motion';
import { FRUIT, PREF_INFO, acceptsStage, lookOf, prefOf, stageAt, type FruitId, type Pref } from '../engine/data';
import { buyCost, cardVp, diceRules, type Customer, type GameState, type Stock } from '../engine/game';
import { CustomerTag, customerPrice, eventWords, type Quote } from './eventPrice';
import { LANES } from './boardModel';
import { byLane, prefClass } from './cards';
import { GUEST_EVENT, customerArt, customerFocus, focusCss, guestArt, guestFocus } from './deckArt';
import { PREF_DIE, PREF_DIE_WORDS } from './diceMode';
import { FruitSvg } from './fruitIcons';
import { gemSides } from './gem';
import { DiceReward, rewardWords } from './diceReward';
import { C } from './palette';
import { printedCustomerArt, showPrinted } from './printedCards';
import './dicePoster.css';
import './portrait/buy.css';

// The one-file export has no external tabletop assets.
export const printedTable = import.meta.env.MODE !== 'single';
function Pip({ fruit }: { fruit: FruitId }) {
  return printedTable ? <img src={fruitIcon(fruit)} alt="" draggable={false} /> : <FruitSvg id={fruit} size={15} alt="" />;
}

const fruitWord = (f: FruitId, n: number) => (n === 1 ? FRUIT[f].name : FRUIT[f].plural).toLowerCase();

/** One fruit on a poster: how many pieces, and what the card pays for one today. */
export interface PosterLine extends Quote { fruit: FruitId; qty: number }

/** The lines a card prints, in the board's lane order, with today's price for one piece (the game's own figure:
 *  today's event counted, a guest's price fixed). A card whose pieces have been bought keeps what it asked for. */
export function posterLines(s: GameState, c: Customer): PosterLine[] {
  const wants = c.original?.length ? c.original : c.wants;
  return byLane(wants.map((w) => ({ fruit: w.fruit, qty: w.qty, ...customerPrice(s, w, c.generous) }))).filter((l) => l.qty > 0);
}
/** How many pieces a card wants in all. */
export const posterPieces = (lines: PosterLine[]): number => lines.reduce((a, l) => a + l.qty, 0);
/** What the whole card pays at its printed prices. */
export const posterPays = (lines: PosterLine[]): number => lines.reduce((a, l) => a + l.qty * l.price, 0);
/** The stars a card gives the stall that fills all of it. */
export const posterStars = (s: GameState, c: Customer): number => c.vp ?? cardVp(diceRules(s.config), c);
const prefFor = (c: Customer): Pref => c.pref ?? prefOf(c.name);

/** Of a rack, the dice of fruit `f` this customer would take: ripe, and fresh enough for its kind. */
export function takenDice(c: Customer, stock: Stock, f: FruitId): number {
  const pref = prefFor(c);
  return (stock[f] ?? []).reduce((a, n, pos) => a + (pos < FRUIT[f].ripe.length && acceptsStage(pref, stageAt(f, pos)) ? n : 0), 0);
}

/** What a stall holds of a card: for each fruit the pieces its rack could fill (never more than the card wants). */
export interface CardHold { by: Partial<Record<FruitId, number>>; have: number; of: number; whole: boolean }
export function cardHold(s: GameState, c: Customer, stock: Stock): CardHold {
  const lines = posterLines(s, c);
  const by: Partial<Record<FruitId, number>> = {};
  for (const l of lines) by[l.fruit] = Math.min(l.qty, takenDice(c, stock, l.fruit));
  const have = lines.reduce((a, l) => a + (by[l.fruit] ?? 0), 0);
  const of = posterPieces(lines);
  return { by, have, of, whole: of > 0 && have >= of };
}

/** What it costs stall `p` to fill the rest of a card from the market as it stands: the cheapest dice the customer
 *  would take, one for each piece the rack does not cover yet. `short`: pieces the market cannot supply today.
 *  (A Bargain Hunter's first die is counted at its own price for every die, so the figure is "from".) */
export interface CardFill { cost: number; need: number; short: number; pays: number; fruits: FruitId[] }
export function cardFill(s: GameState, p: number, c: Customer, stock: Stock, market: Stock = s.market): CardFill {
  const lines = posterLines(s, c);
  const pref = prefFor(c);
  let cost = 0, need = 0, short = 0;
  const fruits: FruitId[] = [];
  for (const l of lines) {
    let left = l.qty - Math.min(l.qty, takenDice(c, stock, l.fruit));
    if (left <= 0) continue;
    need += left;
    fruits.push(l.fruit);
    const boxes = (market[l.fruit] ?? []).map((n, pos) => ({ n, pos, cost: buyCost(s, p, l.fruit, pos) }))
      .filter((b) => b.n > 0 && b.pos < FRUIT[l.fruit].ripe.length && acceptsStage(pref, stageAt(l.fruit, b.pos)))
      .sort((a, b) => a.cost - b.cost || b.pos - a.pos);
    for (const b of boxes) { const k = Math.min(left, b.n); cost += k * b.cost; left -= k; if (left <= 0) break; }
    short += Math.max(0, left);
  }
  return { cost, need, short, pays: posterPays(lines), fruits };
}

/** A poster's spoken name: who, the stars, each fruit with how many and the price for one, and the dice taken. */
export function posterLabel(s: GameState, c: Customer): string {
  const lines = posterLines(s, c);
  const vp = posterStars(s, c);
  const guest = !!GUEST_EVENT[c.name] || !!c.guest;
  return `${lookOf(c.name).title}${guest ? ', guest' : ''}. ${rewardWords(s, vp)} for the whole card. Wants ${lines.map((l) => `${l.qty} ${fruitWord(l.fruit, l.qty)} at $${l.price} each${eventWords(l)}`).join(' and ')}. ${PREF_DIE_WORDS[prefFor(c)]}`;
}

/**
 * A customer's poster card. `held`: for each fruit, how many of its pips this stall's rack covers (a small tick on each).
 * `onTap`: the card is a button (`pressed` says whether it is the one picked). `state` adds the screen's own class
 * ('sel' picked, 'legal' takes the picked die, 'dim' does not, 'now', 'done'...). `foot`: drawn over the art's corner
 * (a mark such as the walk-in seen through Gossip).
 */
export function PosterCard({ s, c, held, onTap, pressed, state = '', label, anchor, mark }: {
  s: GameState; c: Customer; held?: Partial<Record<FruitId, number>>; onTap?: () => void; pressed?: boolean; state?: string;
  /** The spoken name, when the screen has more to say than the card prints. */
  label?: string;
  /** The name other parts of the table find the card by (animations fly to `c<id>`). */
  anchor?: string; mark?: ComponentChildren;
}) {
  const guest = !!GUEST_EVENT[c.name] || !!c.guest;
  const src = guest ? guestArt(c.name) : customerArt(c.name);
  const face = printedTable && !guest ? printCard('customer', c.name) : '';
  const pref = prefFor(c);
  const lines = posterLines(s, c);
  const vp = posterStars(s, c);
  const said = label ?? posterLabel(s, c);
  const inner = (
    <>
      <span class="dp-name"><span>{lookOf(c.name).title}</span></span>
      <span class="dp-art">
        {face ? <img class="pt-cut" src={face} alt="" decoding="async" draggable={false} /> : src && <img src={src} alt="" decoding="async" draggable={false} style={{ objectPosition: focusCss(guest ? guestFocus(c.name) : customerFocus(c.name)) }} />}
        {mark}
      </span>
      <span class="dp-pips">
        {lines.map((l) => (
          <span class={`dp-pip ${l.qty > 3 ? 'many' : ''}`}>
            <span class="dp-pcs">
              {l.qty > 3
                ? <><i class={`dp-pc ${(held?.[l.fruit] ?? 0) >= l.qty ? 'has' : ''}`}><Pip fruit={l.fruit} /></i><em>×{l.qty}</em></>
                : Array.from({ length: l.qty }, (_, i) => <i class={`dp-pc ${i < (held?.[l.fruit] ?? 0) ? 'has' : ''}`}><Pip fruit={l.fruit} /></i>)}
            </span>
            <CustomerTag quote={l} />
          </span>
        ))}
      </span>
      <span class="dp-ft"><b title={PREF_INFO[pref].text}>{PREF_DIE[pref]}</b><span class="dp-type">{printedTable ? (pref === 'bargain' ? 'Any ripe fruit' : PREF_INFO[pref].short) : PREF_INFO[pref].title}</span><i class="dp-stars"><DiceReward s={s} vp={vp} /></i></span>
    </>
  );
  const cls = `dp-card ${prefClass(pref)} ${guest ? 'guest' : ''} ${state}`;
  // PLAN-181 (the owner: "make every customer cards clickable so players can click and view the actual physical card"):
  // a card with a printed card opens it over the table. A card that does something else on a tap (picked while buying,
  // a die placed on it) gets a small Card button on its picture instead.
  const print = printedCustomerArt(c.name, guest) ? () => { showPrinted({ name: c.name, guest, lines }); } : undefined;
  // the row keeps one height: every card has room for as many fruit rows as the tallest (--dp-lines, set by CardRow)
  if (onTap) {
    return (
      <>
        <button type="button" class={cls} data-a={anchor} data-c={c.id} aria-pressed={pressed} aria-label={said} onClick={(e) => { e.stopPropagation(); onTap(); }}>{inner}</button>
        {print && <SeeCard name={lookOf(c.name).title} onSee={print} />}
      </>
    );
  }
  if (print) {
    return <button type="button" class={`${cls} dp-printable`} data-a={anchor} data-c={c.id} aria-label={`${said} Tap to see the printed card.`} aria-haspopup="dialog" onClick={(e) => { e.stopPropagation(); print(); }}>{inner}</button>;
  }
  return <div class={cls} data-a={anchor} data-c={c.id} role="img" aria-label={said}>{inner}</div>;
}

/** PLAN-181: the small button on a card's picture that opens its printed card (the card's own tap does something else). */
function SeeCard({ name, onSee }: { name: string; onSee: () => void }) {
  return (
    <button type="button" class="dp-see" aria-haspopup="dialog" aria-label={`See ${name}'s printed card`} onClick={(e) => { e.stopPropagation(); onSee(); }}>
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
        <rect x="2.5" y="1.5" width="9" height="12.5" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.6" />
        <path d="M5 5h4M5 7.6h4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
        <circle cx="11" cy="11" r="2.6" fill="var(--x-ink)" stroke="currentColor" stroke-width="1.6" />
        <path d="m12.9 12.9 1.8 1.8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
      </svg>
    </button>
  );
}

/** A walk-in still face down: the back of a customer card with the four fruit squares, lit for the fruit it wants. */
export function PosterBack({ c, label = 'Walk-in' }: { c: Customer; label?: string }) {
  const fruits = LANES.filter((f) => c.wants.some((w) => w.fruit === f));
  // The back depends only on public fruit types. Never fetch the walk-in's face here.
  const back = printedTable && printBack(fruits);
  return (
    <div class="dp-card back" data-c={c.id} role="img" aria-label={`${label}, face down${fruits.length ? `. Wants ${fruits.map((f) => FRUIT[f].plural.toLowerCase()).join(' and ')}` : ''}`}>
      <span class="dp-name"><span>{label}</span></span>
      {back ? <span class="pt-clue"><img src={back} alt="" draggable={false} /></span> : <span class="dp-sqs">{LANES.map((f) => <i class={fruits.includes(f) ? 'on' : ''}>{fruits.includes(f) && <FruitSvg id={f} size={18} alt="" />}</i>)}</span>}
      {printedTable && <span class="pt-after">After buying</span>}
    </div>
  );
}

/** One card of the row: the card itself and what lies under it. */
export interface RowItem { key: string | number; card: ComponentChildren; zone?: ComponentChildren; cls?: string;
  /** PLAN-164: a card walking in from its chip in the Tomorrow strip at night (table.tsx walkIn) */
  walk?: { id: number; ms: number; ref: (el: HTMLElement | null) => void } }

/**
 * The customer row. Up to four cards share the row's width; with more, each keeps that size, the row scrolls sideways
 * with a snap at each card, and the next card shows cut off at the edge so the scroll is found. `lines`: the most fruit
 * rows on any card (the cards keep one height). `zone`: 'none' (no zone), 'auto' (as tall as the tallest zone of the
 * row), or a height in px (every zone exactly that tall: the selling screens, so the cards never move between steps).
 */
export function CardRow({ items, lines = 2, zone = 'auto', label, cls = '', children, rowRef, pageSize = 4 }: {
  pageSize?: 3 | 4; items: RowItem[]; lines?: number; zone?: 'none' | 'auto' | number; label: string; cls?: string;
  /** The scrolling row itself (the selling screens bring a card into view and count the ones out of sight). */
  rowRef?: (el: HTMLDivElement | null) => void;
  /** Drawn after the last card, inside the scrolling row. */
  children?: ComponentChildren;
}) {
  const style = `--dp-n:${items.length};--dp-lines:${Math.max(1, lines)}${typeof zone === 'number' ? `;--dp-zone:${zone}px` : ''}`;
  const scrolls = items.length > pageSize;
  // (no state of its own: the row marks on itself whether cards still lie to the right, for the mark at its edge)
  const mark = (el: HTMLDivElement | null) => { if (el && scrolls) el.dataset.more = el.scrollWidth - el.clientWidth - el.scrollLeft > 8 ? '1' : '0'; };
  return (
    <>
    <div class={`dp-row n${items.length} ${scrolls ? 'scrolls' : ''} ${typeof zone === 'number' ? 'fixed' : `zone-${zone}`} ${cls}`} style={style} role="group" aria-label={label}
      ref={(el) => { mark(el); rowRef?.(el); }} onScroll={scrolls ? (e) => mark(e.currentTarget) : undefined}
      tabIndex={scrolls ? 0 : undefined}
      // a card or a tray half out of sight that takes the keyboard is brought into view
      onFocusCapture={scrolls ? (e) => { const t = e.target as HTMLElement; if (t !== e.currentTarget) t.closest<HTMLElement>('.dp-col')?.scrollIntoView?.({ inline: 'nearest', block: 'nearest' }); } : undefined}>
      {items.map((it) => (
        <div class={`dp-col ${it.cls ?? ''}`} key={it.key} data-offer-target={typeof it.key === 'number' ? it.key : undefined} data-walk={it.walk?.id} data-walk-ms={it.walk?.ms} ref={it.walk?.ref}>
          {it.card}
          {zone !== 'none' && <div class="dp-zone">{it.zone}</div>}
        </div>
      ))}
      {children}
      {scrolls && pageSize === 4 && <i class="dp-more" aria-hidden="true">›</i>}
    </div>
    {scrolls && pageSize === 3 && <RowPager total={items.length} />}
    </>
  );
}

/** Keep every customer legible at three across. Follow native swipes, keyboard
 * focus and the automatic move to the customer currently served in the Rush. */
function RowPager({ total }: { total: number }) {
  const pager = useRef<HTMLDivElement>(null);
  const [first, setFirst] = useState(0);
  const last = total - 3;
  useLayoutEffect(() => {
    const el = pager.current?.previousElementSibling;
    if (!el) return;
    const sync = () => {
      const max = el.scrollWidth - el.clientWidth;
      setFirst(max > 0 ? Math.round(Math.max(0, Math.min(1, el.scrollLeft / max)) * last) : 0);
    };
    sync();
    el.addEventListener('scroll', sync, { passive: true });
    window.addEventListener('resize', sync);
    return () => { el.removeEventListener('scroll', sync); window.removeEventListener('resize', sync); };
  }, [last]);
  const page = (step: number) => {
    const el = pager.current?.previousElementSibling;
    if (!el) return;
    // Keep one card in view as an anchor on longer Market Days.
    el.scrollTo({ left: (el.scrollWidth - el.clientWidth) * (first + 2 * step) / last, behavior: isReduced() ? 'auto' : 'smooth' });
  };
  return (
    <div class="pt-pages" ref={pager}>
      <button type="button" aria-label="Previous customers" disabled={first === 0} onClick={() => page(-1)}>‹</button>
      <span aria-live="polite">{first + 1}–{first + 3} of {total} · Swipe the row</span>
      <button type="button" aria-label="Next customers" disabled={first === last} onClick={() => page(1)}>›</button>
    </div>
  );
}

/** The most fruit rows on any of these cards (never under two), for `CardRow`. */
export const rowLines = (s: GameState, cards: Customer[]): number => Math.max(2, ...cards.map((c) => posterLines(s, c).length));

/** The step bar: the step's name on a tag (mustard when the move is this stall's) and one line of words. `children`:
 *  what hangs at its right end (a Skip button). The bar is 32px tall on every screen of the mode. */
export function PhaseBar({ step, text, turn, children }: { step: string; text: string; turn?: boolean; children?: ComponentChildren }) {
  return (
    <div class={`dp-phase ${turn ? 'turn' : ''} ${children ? 'has-more' : ''}`} data-a="dice-phase">
      <b class="dp-step">{step}</b>
      <span role="status" aria-live="polite">{text}</span>
      {children}
    </div>
  );
}

const pt = (r: number, deg: number): string => `${(r * Math.cos(deg * Math.PI / 180)).toFixed(2)},${(-r * Math.sin(deg * Math.PI / 180)).toFixed(2)}`;
const PICK: Record<FruitId, [string, string]> = {
  grape: [C.gemGrape, C.gemGrapeEdge], watermelon: [C.gemWatermelon, C.gemWatermelonEdge], mango: [C.gemMango, C.gemMangoEdge], apple: [C.gemApple, C.gemAppleEdge],
};
/** A die as a small flat shape in its fruit's colour, with no number: the shape and colour say which fruit, and
 *  nothing says how fresh. `green`: a mango bought green (pale, as its die's number is). */
export function PickIcon({ f, size = 14, green }: { f: FruitId; size?: number; green?: boolean }) {
  const n = gemSides(f);
  const pts = Array.from({ length: n }, (_, k) => pt(11.5, -90 + 180 / n + k * 360 / n)).join(' ');
  const [fill, edge] = PICK[f];
  return (
    <svg class="dp-pick" width={size} height={size} viewBox="-13 -13 26 26" aria-hidden="true">
      <polygon points={pts} transform={n % 2 ? 'translate(0 1.6)' : undefined} fill={green ? C.gemGreen : fill} stroke={green ? C.xMelonDark : edge} stroke-width="2.4" stroke-linejoin="round" />
    </svg>
  );
}
