// Market Ticket pieces shared by the game screen (PLAN-072): the freshness letters, the stall patterns and the
// customer ticket. They are the printed game's own marks (the board's F, O, S, G boxes, the six stall-sheet patterns,
// the customer card's rows), so the phone and the table read the same way. Drawing only: nothing here changes a rule.
import { PREF_DIE, PREF_DIE_WORDS, diceMode, pieceMark } from './diceMode';
import { FRUIT, lookOf, prefOf, type FruitId, type Pref, type Stage } from '../engine/data';
import { partsOf, type LookSet } from '../net/looks';
import { Face, Fruit } from './art';
import { FruitSvg } from './fruitIcons';
import { VpStars } from './gem';
import { LANES } from './boardModel';
import { byLane, customerNumber, laneClass, prefClass, prefWords } from './cards';
import { GUEST_EVENT, customerArt, customerFocus, focusCss, guestArt, guestFocus } from './deckArt';

/** The letters printed on the board's boxes. */
export const STAGE_LETTER: Record<Stage, string> = { unripe: 'G', fresh: 'F', okay: 'O', notso: 'S' };
export { STAGE_WORD } from './stageWords';

/** A freshness letter in a round lamp: filled when it applies, hollow when it does not. */
export function Lamp({ stage, on = true, size = 16, pos }: { stage: Stage; on?: boolean; size?: number; /** The piece's shelf position, where known: a Dice Market shows its die number. */ pos?: number }) {
  return <i class={`tk-lamp ${on ? 'on' : ''} ${pos !== undefined && diceMode() ? 'dice-sq' : ''}`} style={`--s:${size}px`} aria-hidden="true">{pos === undefined ? STAGE_LETTER[stage] : pieceMark(stage, pos)}</i>;
}

/** The six stall-sheet patterns of the printed game, one per seat. */
export const PATTERNS = ['stripes', 'dots', 'checks', 'zigzag', 'bars', 'diamonds'] as const;
export const seatPattern = (p: number) => PATTERNS[((p % PATTERNS.length) + PATTERNS.length) % PATTERNS.length];

/** A stall's mark: its sheet pattern with the shopkeeper's face on it. */
export function Swatch({ p, who, look, size = 30 }: { p: number; who?: string; look?: LookSet; size?: number }) {
  return (
    <span class={`tk-swatch pat-${seatPattern(p)}`} style={`--s:${size}px`} aria-hidden="true">
      {who && <Face who={who} size={Math.round(size * 0.74)} worn={look ? partsOf(look) : undefined} />}
    </span>
  );
}

export interface TicketLine { fruit: FruitId; qty: number; max: number; done?: boolean; move?: 'up' | 'down' }

const two = (n: number) => String(n).padStart(2, '0');
const cx = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join(' ');

/**
 * A ticket shows a picture of the fruit for each piece (PLAN-135; a dot each before) when its rows have room for them,
 * and one picture with a number ("×3") when they do not: a row of five tickets on a phone can be too narrow. These are the narrowest tickets, measured inside
 * the border in px, whose rows hold the dots: `roomy` with the spacing of the approved ticket, `tight` with the closer
 * spacing of a narrow one. The stylesheet compares them with the ticket's real width (cards.css, --nr and --nt).
 */
export function dotsNeed(lines: { qty: number; max: number; done?: boolean }[]): { roomy: number; tight: number } {
  // A price is a dollar sign and its figures, each two thirds of an em wide; a bought row ends with a tick.
  const chars = (x: { max: number }) => String(x.max).length + 1;
  const tick = (x: { done?: boolean }) => (x.done ? 11 : 0);
  // PLAN-135: a piece is a picture of the fruit (14 px, 13 on a narrow ticket), 2 px apart.
  const roomy = Math.max(0, ...lines.map((x) => 4 + x.qty * 14 + (x.qty - 1) * 2 + 3 + chars(x) * 8 + tick(x) + 4));
  const tight = Math.max(0, ...lines.map((x) => 3 + x.qty * 13 + (x.qty - 1) * 2 + 2 + chars(x) * 7.34 + tick(x) + 3));
  return { roomy: Math.ceil(roomy), tight: Math.ceil(tight) };
}

/**
 * A customer as a ticket in the row (the approved phone screens): the number and name on a heading in the customer
 * type's colour (black for a standing order), the picture,
 * one row per fruit in the board's lane order (a picture of the fruit for each piece, and the most they pay for a fresh piece today),
 * and the legend: which freshness they buy. `order`: a standing order collected today, which stands in the row like a
 * customer; it takes Fresh or Okay pieces at its own price, so its legend is not a price key.
 */
export function Ticket({ who, lines, class: cls, order, vp, pref: own }: { who: string; lines: TicketLine[]; class?: string; order?: boolean; /** Dice Market 2.0: the stars the card gives the stall that fills all of it. */ vp?: number; /** PLAN-172: the customer's type where the game's deck sets it. */ pref?: Pref }) {
  const look = lookOf(who);
  const guest = !!GUEST_EVENT[who];
  const num = guest ? undefined : customerNumber(who);
  const src = guest ? guestArt(who) : customerArt(who);
  const pref = own ?? prefOf(who);
  const rows = byLane(lines);
  const need = dotsNeed(rows);
  return (
    <article class={cx('tkc', 'tk-cust', !order && prefClass(pref), guest && 'guest', cls)} style={{ '--nr': need.roomy, '--nt': need.tight }}>
      <header class="tkc-hd">{num !== undefined && <b>{`${two(num)} `}</b>}{look.title}</header>
      <div class="tkc-pc">
        {src && <img src={src} alt="" decoding="async" draggable={false} style={{ objectPosition: focusCss(guest ? guestFocus(who) : customerFocus(who)) }} />}
      </div>
      {rows.map((x) => (
        <div class={cx('tkc-rw', laneClass(x.fruit), x.done && 'done', x.move)}>
          <span class="tkc-q" role="img" aria-label={`${x.qty} ${x.qty === 1 ? FRUIT[x.fruit].name : FRUIT[x.fruit].plural}`}>
            {/* PLAN-135: one picture of the fruit for each piece; on a ticket too narrow for them, one picture and "×3" */}
            <span class="tkc-dots">{Array.from({ length: x.qty }, () => <FruitSvg id={x.fruit} size={14} alt="" />)}</span>
            <em class="tkc-n"><FruitSvg id={x.fruit} size={14} alt="" />×{x.qty}</em>
          </span>
          <b>${x.max}</b>
        </div>
      ))}
      {diceMode() && !order ? (
        <footer class="tkc-bd dice-ft" role="img" aria-label={`${PREF_DIE_WORDS[pref]}${vp ? ` ${vp} ${vp === 1 ? 'star' : 'stars'} for the whole card.` : ''}`}><i class="tkc-lamp dice-sq dice-wide">{PREF_DIE[pref]}</i>{vp ? <b class="dice-stars" aria-hidden="true"><VpStars n={vp} /></b> : <em class="dice-whole">dice</em>}</footer>
      ) : (
        <footer class="tkc-bd" role="img" aria-label={order ? 'Takes Fresh or Okay fruit at its price' : prefWords(pref)}>
          <i class="tkc-lamp">F</i>
          <i class={cx('tkc-lamp', pref === 'premium' && 'off')}>O</i>
          <i class={cx('tkc-lamp', pref !== 'bargain' && 'off')}>S</i>
        </footer>
      )}
    </article>
  );
}

/**
 * A face-down walk-in: four fixed squares, one per fruit in the board's lane order, filled for each fruit the card
 * wants. It takes no name on purpose, so it cannot show a name, type, number, amount, price or picture.
 */
export function TicketBack({ fruits, label }: { fruits: FruitId[]; label: string }) {
  const wanted = LANES.filter((f) => fruits.includes(f));
  return (
    <article class="tkc tk-cust back" role="img" aria-label={`A customer, face down${wanted.length ? `. Wants ${wanted.map((f) => FRUIT[f].name.toLowerCase()).join(', ')}` : ''}`}>
      <header class="tkc-hd">{label}<br />wants</header>
      <div class="tkc-dn">{LANES.map((f) => <span class={wanted.includes(f) ? 'on' : ''}>{wanted.includes(f) && <Fruit id={f} size={17} />}</span>)}</div>
    </article>
  );
}
