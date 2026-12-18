// The visual table (PLAN-085, drawn to the approved Buying screen): today's customers at the top, the Wholesale
// Market as the board's lanes of 3, 4, 5 and 6 boxes in the middle, the stalls in buying order under it (PLAN-128),
// your shelf under them.
// data-a attributes are animation anchors (see anim.ts). What is drawn of a piece on its way is held back until it
// lifts off or lands (tableShown.ts). Styles: table.css (loaded here, so after the older table styles).
import { PREF_DIE, PREF_DIE_WORDS, diceMode } from './diceMode';
import { traitText } from './diceWords';
import { Gem, HiddenRack, Rack, VpStar, hiddenRackWords, rackWords } from './gem';
import { useEffect, useRef, useState } from 'preact/hooks';
import { FAVOURS, FRUIT, FRUITS, PREF_INFO, TRAITS, UPGRADES, lookOf, prefOf, trackSlots, type FruitId, type Stage } from '../engine/data';
import {
  activePlayer, buyCost, buyLimit, cardVp, count, diceOn, diceRules, effectiveMax, eventGuest, eveningOpen, forSale, fruitPricingOn, outCount, rackHidden, shelfSize, starsOn, vpOf,
  type Customer, type GameState, type Stock,
} from '../engine/game';
import { partsOf, stallOf, type LookSet } from '../net/looks';
import { chosenColour, shownAvatar } from './looks';
import { Face, Fruit } from './art';
import { FavourChip } from './phoneCards';
import { PayBadge, prefWords } from './cards';
import { marketChipFruit, marketChips } from './eventChips';
import { FruitSvg } from './fruitIcons';
import { boughtNote, tonightNote } from './rackWords';
import { Lamp, STAGE_LETTER, STAGE_WORD, Swatch, Ticket, TicketBack, type TicketLine } from './ticket';
import { shownCash, useCashShown } from './cashShown';
import { shownRackCount, shownSold, shownStock, useStockShown } from './stockShown';
import { shownFavours, shownWants } from './rushShown';
import { cardShown, heldBuyer, shownBought, shownBoughtCount, shownMarket } from './tableShown';
import { TRAIT_ICON, UP_ICON } from './panel';
import { SEEN_WALK_IN, marketDayTomorrow, nextLorry, nextLorryName, pulse, shownColumn, wantText, LANES } from './boardModel';
import { NIGHT_EASE, buyState, deliveryBoxes, marketBefore, shelfChips, ticketLines, tonightHead, walkFrames, walkMs, walkTable, walkers } from './tableModel';
import { nth } from './game/pricingTable';
import { closingNote } from '../engine/story';
import { C } from './palette';
import { Icon, LorrySprite, RoofBand } from './icons';
import { BEAT, FRAME, isReduced, moveMs } from './motion';
import { firstSaid, seatNo } from './firstBuyer';
import { DiceCrates, RackBuyHead, TagsBelow, awnPill, buyingRow, useClearing, useDicePick } from './diceBuy';
import { cardFill } from './dicePoster';
import { marketDayAhead } from './diceOrder';
import { shownToken, tokenOnItsWay } from './firstShown';
import './table.css';

/** Each player's awning colour (deck-art red, green, mustard and blue, DEC-066). */
// PLAN-090: six of them, one for each of up to six stalls, so the fifth and sixth stall no longer share the first and
// second stall's colour (on their awnings, and as their line on the results' cash chart).
export const SEAT_COLOURS = [C.xRed, C.xGreen, C.xMustardDark, C.xSkyDark, C.xInk, C.xFlesh];
export const seatColour = (p: number) => SEAT_COLOURS[p % SEAT_COLOURS.length];

/**
 * A stall's awning as a strip (DEC-103): over your own shelf, and thin on a stall's box as its rivals see it. It is
 * drawn from the look the player already has: the stall's colour and the roof they wear. Only for show.
 */
export function Awning({ p, look, thin }: { p: number; look?: LookSet; thin?: boolean }) {
  return <RoofBand cls={`tb-awn ${thin ? 'thin' : ''}`} colour={chosenColour(look) ?? seatColour(p)} roof={stallOf(look).roof} scale={thin ? 1 : 2} />;
}

// ---------- market ----------

export { LANES, STAGE_LETTER };

/** The night on the lanes: how many boxes every piece slides, whether the slide has started, and whether it is over. */
export interface NightLanes { steps: number; go: boolean; rest: boolean }

/**
 * The board's lanes (DEC-094): one lane for each fruit in the board's order (watermelon 3 boxes, grape 4, mango 5,
 * apple 6), one box for each day of a fruit's life, the freshest at the top. On top of a lane: how many pieces are
 * wanted today. In a box: its letter (G, F, O, S), the piece with how many there are, and what one costs. An empty box
 * is drawn as an empty box. `market`: the pieces to draw (held back while a piece is on its way). `night`: every piece
 * slides along its lane and a piece leaving the last box tips off (the night's own script says when).
 */
export function MarketLanes({ s, p, market, onPick, canPick, onPulse, night, due, why, foot }: {
  s: GameState; p: number; market: Stock; onPick?: (f: FruitId, pos: number) => void; canPick?: (f: FruitId, pos: number) => boolean;
  onPulse?: () => void; night?: NightLanes;
  /** PLAN-123 (finding 1): pieces on today's lorry that have not landed yet, by box. Such a box is drawn with a faint
   *  piece and says it is coming, never as an empty, sold-out box. */
  due?: Stock;
  /** PLAN-123: why a box that holds fruit cannot be bought from now ("Not your turn", "Not enough cash"), said with
   *  the box (null: nothing to say). */
  why?: (f: FruitId, pos: number) => string | null;
  /** Whose turn it is, under the first lane: read by screen readers only since the owner asked for the words to go (2026-11-24),
   *  instead of beside the market's label where it clashed with today's price chip. */
  foot?: preact.ComponentChildren;
}) {
  const pz = pulse(s);
  const view = market === s.market ? s : { ...s, market };
  // PLAN-138: in a Dice Market the lorry leaves every night, so a lane is the one box the lorry fills, and a piece is its gem.
  const dice = diceMode();
  return (
    <div class="tk-lanes tb-lanes">
      {LANES.map((f) => {
        const want = wantText(pz[FRUITS.indexOf(f)]);
        return (
          <div class={`tk-lane tb-lane ${f}`}>
            <button type="button" class="pz tk-lane-head tb-lh" data-a={`mk-${f}`} disabled={!onPulse} onClick={(e) => { e.stopPropagation(); onPulse?.(); }}
              aria-label={`${FRUIT[f].plural}: ${want} wanted today`}>
              <i class="tb-lh-ico"><Fruit id={f} size={14} /></i>
              <span>{want}<span class="tb-lh-w"> wanted</span></span>
            </button>
            {laneBoxes(view, f, dice, due).map(({ pos, stage, n }) => {
              const ok = !night && !!onPick && n > 0 && (!canPick || canPick(f, pos));
              const cost = buyCost(s, p, f, pos);
              const slide = !!night && night.go && night.steps > 0;
              // The night (PLAN-090): a box reads as empty once its piece has slid away, and as filled once a piece
              // has arrived in it (a box that loses one piece and gets another stays filled all through).
              const after = slide ? market[f][pos + night.steps] ?? 0 : n;
              const has = !slide ? n > 0 : night.rest ? after > 0 : n > 0 && after > 0;
              const coming = night ? 0 : due?.[f]?.[pos] ?? 0;
              const left = coming ? (n ? `${n} here, ${coming} more on today's lorry` : `${coming} on today's lorry`) : `${n} left`;
              const no = !ok && n > 0 && !night ? why?.(f, pos) ?? null : null;
              return (
                <button type="button" class={`mk-cell tk-box tb-box st-${stage} ${ok ? 'pick' : ''} ${has ? 'has' : ''} ${coming ? 'due' : ''} ${trackSlots(f).find((t) => t.pos === pos)?.entry ? 'entry' : ''}`}
                  data-a={`m-${f}-${pos}`} disabled={!ok} onClick={() => ok && onPick!(f, pos)}
                  aria-label={`${FRUIT[f].name}, ${STAGE_WORD[stage]}, $${cost}, ${left}${no ? `. ${no}` : ''}`} title={no ?? undefined}>
                  {dice ? (!n && !coming && <span class="tb-pc" aria-hidden="true"><Gem f={f} pos={pos} size={22} ghost /></span>) : <Lamp stage={stage} on={has || coming > 0} size={14} pos={pos} />}
                  {/* not landed yet: a faint piece with how many are coming */}
                  {!n && coming > 0 && <span class="tb-pc tb-due" aria-hidden="true"><i class="tb-tkn">{dice ? <Gem f={f} pos={pos} size={22} /> : <Fruit id={f} size={17} stage={stage} />}</i>{coming > 1 && <b class="tb-n">×{coming}</b>}</span>}
                  {n > 0 && (
                    <span class={`tb-pc ${night ? `ns-piece ${slide ? 'moved' : ''} ${slide && pos - night.steps < 0 ? 'gone' : ''} ${night.rest ? 'rest' : ''}` : ''}`}
                      style={night ? `--steps:${Math.min(night.steps, pos + 1)}` : undefined}>
                      <i class="tb-tkn">{dice ? <Gem f={f} pos={pos} size={22} /> : <Fruit id={f} size={17} stage={stage} />}</i>{n > 1 && <b class="tb-n">×{n}</b>}{coming > 0 && <b class="tb-n tb-due-n" aria-hidden="true">+{coming}</b>}
                    </span>
                  )}
                  <span class="price">${cost}</span>
                </button>
              );
            })}
            {foot && f === LANES[0] && <span class="tk-side tb-turn" role="status">{foot}</span>}
          </div>
        );
      })}
    </div>
  );
}

/** The boxes of a lane to draw. PLAN-138, Dice Market: only the boxes that hold fruit (or will, off today's lorry);
 *  an empty lane keeps the box its lorry fills. */
function laneBoxes(view: GameState, f: FruitId, dice: boolean, due?: Stock) {
  const col = shownColumn(view, f);
  if (!dice) return col;
  const live = col.filter(({ pos, n }) => n > 0 || (due?.[f]?.[pos] ?? 0) > 0);
  return live.length ? live : col.filter(({ pos }) => !!trackSlots(f).find((t) => t.pos === pos)?.entry).slice(0, 1);
}

/** PLAN-141, Dice Market: how many dice a tray draws one by one; with more, the last place says how many more. */
export const TRAY_SHOWN = 6;
/** What a tray draws for `n` dice here and `coming` still on the lorry: the dice drawn solid, the dice drawn faint, and
 *  how many are not drawn. Pure, so tests can check it. */
export function trayDice(n: number, coming: number): { here: number; due: number; more: number } {
  const all = n + coming;
  const room = all > TRAY_SHOWN ? TRAY_SHOWN - 1 : TRAY_SHOWN;
  const here = Math.min(n, room);
  const due = Math.min(coming, room - here);
  return { here, due, more: all - here - due };
}

/** Dice Market 2.0: how many rows of cells the fullest tray needs (two numbers to a row; a tray with one number has
 *  one cell). The table keeps that much height for the market (dice.css --mk-rows). */
export function diceMarketRows(s: GameState): number {
  return Math.max(1, ...FRUITS.map((f) => Math.ceil(s.market[f].filter((n) => n > 0).length / 2)));
}

/** How many boxes the longest lane has (the apple's six), for the height of a box. */
export const laneRows = (s: GameState): number => (diceMode() ? 1 : Math.max(...FRUITS.map((f) => shownColumn(s, f).length)));

/**
 * The Wholesale Market in the middle of the table. Tap a box to buy one piece. Until today's crates have landed the
 * lanes show the market as it stood before the lorry (tableModel.marketBefore), and a box's number drops as a piece
 * lifts out of it (tableShown.ts).
 */
export function Market({ s, p, onPick, canPick, onPulse, lorry, note, mover, why, opening, night }: {
  s: GameState; p: number; onPick?: (f: FruitId, pos: number) => void; canPick?: (f: FruitId, pos: number) => boolean;
  onPulse?: () => void;
  /** PLAN-146, Dice Market: the lorry is still unloading (or the First token is on its way): the crates are shut. */
  opening?: boolean;
  /** A line under the market's label (the evening's warning: what spoils tonight). */
  note?: { text: string; good: boolean };
  /** The lorry stands beside the market's label from the delivery until the last stall has bought. */
  lorry?: boolean;
  /** PLAN-123: the stall whose purchases are travelling now (the game has already moved on to the next stall). */
  mover?: number | null;
  /** PLAN-123: why a box cannot be bought from now (MarketLanes). */
  why?: (f: FruitId, pos: number) => string | null;
  /** PLAN-164, Dice Market: the night's slide (undefined by day): the market is closed and its dice are cleared. */
  night?: ShelfNight;
}) {
  // The lorry's load is in the game from dawn; on the table it is unloaded as buying starts.
  const market = s.phase === 'morning' || s.phase === 'order' ? marketBefore(s) : shownMarket(s.market);
  const due = lorryDue(s, market);
  const buyer = s.phase === 'buy' ? s.players[s.order[s.turn]] : null;
  const me = s.players[p];
  // PLAN-104: not while the First token is on its way (it would give away where it lands).
  // S13 (PLAN-110): on a narrow phone, or beside a price chip, "bought" is left out (the Done button says the rest).
  // PLAN-123 (finding 1): whose turn it is, from the stall whose pieces are travelling while they travel, and on a
  // rival's turn why this stall cannot buy now: when its own turn comes, or that it has bought.
  const now = mover ?? heldBuyer() ?? (buyer ? s.order[s.turn] : null);
  const turn = now === null || tokenOnItsWay() ? null
    : now === p ? <>Your turn · <span class="tb-nw">{shownBoughtCount(p, me.boughtToday)} of {buyLimit(me)}</span><span class="tk-side-w"> bought</span></>
    : waitLine(s, p, now);
  const lorryLine = (s.phase === 'morning' || s.phase === 'order') && due ? 'Lorry unloads as buying starts' : null;
  // PLAN-146, Dice Market: the market is an awning over wooden crates (its own component: it keeps a hook, and the
  // standard market stays free of them for the print kit's static render).
  if (diceMode()) {
    return <DiceMarket s={s} p={p} market={market} due={due} onPick={onPick} canPick={canPick} onPulse={onPulse} note={note} why={why} opening={opening} now={now} foot={turn} night={night} />;
  }
  return (
    <div class="market-stall tk-market tb-market" style={{ '--rows': laneRows(s) }}>
      <div class="tk-label-row tb-mk-head">
        <b class="tk-label" data-a="truck">Wholesale Market</b>
        {lorry !== undefined && <Lorry here={lorry} />}
        {/* today's price changes here, with the event card's badge for a price at the Wholesale Market (REP-122 S20, C-08) */}
        {marketChips(s.event).map((c) => (
          <span class={`tk-chip ${c.up ? 'warn' : 'good'}`}><PayBadge pay="market" />{c.text}{c.fruit && <FruitSvg class="tk-chip-f" id={c.fruit} size={12} alt={marketChipFruit(c.fruit)} />}</span>
        ))}
        {/* beside the label, so the lanes keep their place: whose turn it is, or the evening's warning */}
        {turn ? null
          : lorryLine ? <span class="tk-side">{lorryLine}</span>
          : note && <span class={`tk-side ${note.good ? 'good' : 'warn'}`} role="status">{note.text}</span>}
      </div>
      <MarketLanes s={s} p={p} market={market} onPick={onPick} canPick={canPick} onPulse={onPulse} due={due ?? undefined}
        why={why && !tokenOnItsWay() ? why : undefined} foot={turn ?? undefined} />
      {/* Shown where the lanes leave room for it (table.css): the letters, and tomorrow's lorry. PLAN-141: not in a
          Dice Market, whose dice carry numbers, not letters, and whose Tomorrow strip names the lorry. */}
      <div class="tb-mk-foot">
        <div class="tk-legend" role="note" aria-label="The letters on the boxes: G is green and not ripe yet, F is fresh, O is okay, S is soft">
          {(['unripe', 'fresh', 'okay', 'notso'] as Stage[]).map((st) => <span><Lamp stage={st} size={14} />{STAGE_WORD[st]}</span>)}
        </div>
        <NextLorry s={s} />
      </div>
    </div>
  );
}

/** PLAN-146, Dice Market: the Wholesale Market as an awning over wooden crates (diceBuy.tsx). A customer picked in the
 * row lights the crates of the fruit it still needs. */
function DiceMarket({ s, p, market, due, onPick, canPick, onPulse, note, why, opening, now, foot, night }: {
  s: GameState; p: number; market: GameState['market']; due: ReturnType<typeof lorryDue>;
  onPick?: (f: FruitId, pos: number) => void; canPick?: (f: FruitId, pos: number) => boolean; onPulse?: () => void;
  note?: { text: string; good: boolean }; why?: (f: FruitId, pos: number) => string | null;
  opening?: boolean; now: number | null; foot: preact.ComponentChildren; night?: ShelfNight;
}) {
  const pick = useDicePick();
  const sel = onPick && pick !== null ? buyingRow(s).find((c) => c.id === pick) ?? null : null;
  const lit = sel && s.players[p] ? cardFill(s, p, sel, shownStock(p, s.players[p].stock), market).fruits : undefined;
  const shut = s.phase !== 'buy' || !!opening;
  // PLAN-164: at night the market is closed, and its leftover dice are cleared as tomorrow's customers walk in
  const dark = night !== undefined;
  const root = useRef<HTMLDivElement>(null);
  const cleared = useClearing(root, night);
  return (
    <div class="market-stall dk-stall" ref={root}>
      <DiceCrates s={s} p={p} market={market} due={dark ? null : due} onPick={dark ? undefined : onPick} canPick={canPick} onPulse={onPulse} shut={shut} lit={dark ? undefined : lit}
        why={why && !tokenOnItsWay() && !dark ? why : undefined} foot={dark ? undefined : foot ?? undefined} night={night} cleared={cleared}
        pill={dark ? { kind: 'stop', text: 'Closed tonight' } : awnPill(s, p, shut, !!onPick, sel, now)} />
      {note && <span class={`dk-note ${note.good ? 'good' : 'warn'}`} role="status">{note.text}</span>}
      {onPick && !shut && <TagsBelow turn={`${s.config.seed}:${s.day}:${p}`} />}
    </div>
  );
}

/**
 * PLAN-123 (finding 1): today's lorry pieces not yet drawn in the lanes, by box (null: none). From the morning until
 * its crates have landed, a box the lorry fills is drawn as coming, not as empty. Public: everyone sees the lorry.
 */
export function lorryDue(s: GameState, shown: Stock): Stock | null {
  const early = s.phase === 'morning' || s.phase === 'order' || (s.phase === 'buy' && s.turn === 0 && !s.players.some((x) => x.boughtToday > 0));
  if (!early) return null;
  const out = Object.fromEntries(LANES.map((f) => [f, s.market[f].map(() => 0)])) as Stock;
  let any = false;
  for (const c of deliveryBoxes(s)) {
    const k = Math.max(0, Math.min(c.n, (s.market[c.f][c.pos] ?? 0) - (shown[c.f][c.pos] ?? 0)));
    if (k > 0) { out[c.f][c.pos] += k; any = true; }
  }
  return any ? out : null;
}

/** On a rival's buying turn, why this stall cannot buy now: "Rosa's turn · you buy next" (PLAN-123). */
export function waitLine(s: GameState, p: number, now: number): string {
  const who = s.players[now]?.name ?? 'A rival';
  const at = s.order.indexOf(p);
  const nowAt = s.order.indexOf(now);
  const mine = at < 0 ? '' : at < nowAt ? 'you have bought' : at === nowAt + 1 ? 'you buy next' : `you buy ${nth(at + 1)}`;
  return mine ? `${who}'s turn · ${mine}` : `${who}'s turn`;
}

/** What tomorrow's lorry brings (public: everyone sees the same). */
export function NextLorry({ s, cls = '' }: { s: GameState; cls?: string }) {
  const lines = nextLorry(s);
  if (s.phase === 'over') return null;
  if (!lines) return null;
  return (
    <div class={`next-lorry ${marketDayTomorrow(s) ? 'market-day ' : ''}${cls}`} aria-label={`Tomorrow's lorry: ${lines.map((l) => `${l.n} ${FRUIT[l.f].plural}${l.green ? ' (green)' : ''}`).join(', ')}`}>
      <span class="nl-head">
        <span class="nl-title">Tomorrow's lorry{nextLorryName(s) ? ':' : ''}</span>
        {nextLorryName(s) && <span class="nl-name">{nextLorryName(s)}</span>}
      </span>
      <span class="nl-fruits">
        {lines.map((l) => (
          <span class={`nl-f ${l.plenty ? 'plenty' : 'few'}`}><Fruit id={l.f} size={16} stage={l.green ? 'unripe' : 'fresh'} />×{l.n}</span>
        ))}
      </span>
    </div>
  );
}

// ---------- price boards ----------

/** A shop's price board for the current showdown: sealed while pricing, flipped open at the reveal. */
export interface Board { state: 'thinking' | 'sealed' | 'open'; price?: number; res?: 'won' | 'lost'; tag?: string; /** A computer prices after the people at the table. */ ai?: boolean }

// ---------- the stalls ----------

/** What a rival's box says after their cash. Rules 15: stalls are secret, so nothing about the shelf; once every stall
 *  is open, how many pieces this one put out; in the rush, how many of them are left. Public facts only. */
export function rivalNote(s: GameState, p: number, active: boolean): string {
  // Rules 19: in the evening every stall decides at the same time; a stall that has said Lights out says so ("closed": the
  // browser tests find the Lights out button by its words, so the box must not repeat them).
  if (s.phase === 'evening') return active ? 'deciding…' : 'closed';
  if (s.phase === 'bid') { const n = outCount(s, p) ?? 0; return n ? `${n} out` : 'none out'; }
  if (s.phase === 'reveal') {
    // At the bell the crates are open; the pieces still out drop as each customer is served (stockShown.ts).
    const out = FRUITS.reduce((a, f) => a + Math.max(0, forSale(s, p, f) - shownSold(s.results, p, f)), 0);
    return out ? `${out} out` : 'none out';
  }
  return '';
}

/** One fruit a stall bought today: how many pieces, and how many of them are still green. */
export interface Bought { f: FruitId; n: number; green: number }

/**
 * What a stall took from the market today, by fruit, as the screen draws it. The owner's ruling (it replaces "on show
 * until the bell", DEC-086): "players can only see what others buy during buying phase, it is hidden afterwards". So
 * this is empty from stocking onwards: beside a crate being filled, the marks read as what is in the crate. Every
 * place on screen that lists today's purchases reads it from here (the stalls' boxes, your own box, a rival's
 * details, their spoken labels). Only the drawing changed: the game, what a stall may know (publicView) and what the
 * room sends are as they were, and a computer stall still remembers what it saw bought. Older stock stays secret.
 */
export function boughtToday(s: GameState, p: number): Bought[] {
  if (s.phase !== 'buy') return [];
  const b = s.players[p].boughtFruit;
  if (!b) return [];
  return LANES.map((f) => {
    const t = b[f] ?? [];
    // As drawn: a piece counts once it has landed on the stall (PLAN-085, tableShown.ts).
    const n = shownBought(p, f, t.reduce((a, x) => a + x, 0));
    return { f, n, green: Math.min(n, t.slice(FRUIT[f].ripe.length).reduce((a, x) => a + x, 0)) };
  }).filter((x) => x.n > 0);
}
/** "1 mango (green), 2 apples": today's purchases in words, for the box's spoken label and the pop-up. */
export const boughtWords = (buys: Bought[]) => buys.map((b) => `${b.n} ${(b.n === 1 ? FRUIT[b.f].name : FRUIT[b.f].plural).toLowerCase()}${b.green ? (b.green === b.n ? ' (green)' : ` (${b.green} green)`) : ''}`).join(', ');

/** Today's purchases as drawn: a piece counts once it has landed on the stall (boughtToday reads tableShown.ts). */
const shownBuys = (s: GameState, p: number): Bought[] => boughtToday(s, p);

/**
 * A stall's purchases as marks: a picture for each piece while they fit beside the stall's cash (`room` pieces: four
 * in a row of four boxes, three when the cash has three figures, five in a wider box), and otherwise a picture for
 * each fruit with how many (a picture alone is one piece, so the marks read the same way in both forms).
 */
function BuyMarks({ buys, compact, room = 5 }: { buys: Bought[]; compact: boolean; room?: number }) {
  const total = buys.reduce((a, b) => a + b.n, 0);
  if (!total) return null;
  const each = !compact && total <= room;
  return (
    <span class={`tk-seat-buys tb-buys ${each ? 'each' : ''}`} aria-hidden="true">
      {buys.map((b) => (each
        ? Array.from({ length: b.n }, (_, i) => <Fruit id={b.f} size={14} stage={i < b.green ? 'unripe' : 'fresh'} />)
        : <span><Fruit id={b.f} size={compact ? 11 : 13} stage={b.green === b.n ? 'unripe' : 'fresh'} />{b.n > 1 && b.n}</span>))}
    </span>
  );
}
/** How many piece pictures fit beside a stall's cash: `brief` is a row of four or more boxes. */
const marksRoom = (brief: boolean | undefined, cash: number): number => (!brief ? 5 : cash >= 100 ? 3 : 4);

/** A shopkeeper's face in a square frame (the stall's mark on its box: other parts of the table look for .tk-swatch). */
function StallFace({ who, look, size }: { who: string; look?: LookSet; size: number }) {
  return <span class="tk-swatch tb-face" style={`--s:${size}px`} aria-hidden="true"><Face who={who} size={size - 3} worn={look ? partsOf(look) : undefined} /></span>;
}

/** While stalls buy (and before, in the morning and at the bid), the row holds every stall in buying order, you among them. */
const inBuyingOrder = (s: GameState): boolean => s.phase === 'morning' || s.phase === 'order' || s.phase === 'buy';

/**
 * A rival as a box in the stalls' row (the approved Buying and Pricing screens): the thin awning strip, the
 * shopkeeper's face, the name and cash and, only while stalls buy, what it bought today (boughtToday).
 * While stalls buy the box carries its seat round the table (PLAN-104; the row stands in buying order) and says "buying now" or "waiting"; once crates are
 * shut it keeps its cash and says how many pieces it put out ("3 out", "filling…", "ready"), and nothing else. Tap it to open the stall's details. `rv-chip` and `rival-stall` are the
 * names the browser tests know a rival's box by.
 */
export function RivalStall({ s, p, open, onOpen, board, off, compact, brief, first }: { s: GameState; p: number; open?: boolean; onOpen: () => void; board?: Board; off?: boolean; compact?: boolean;
  /** Four or more boxes in the row: "buying" for "buying now". */
  brief?: boolean;
  /** PLAN-104: on the first buyer's box, once the First token lies there: who buys first and why, for a screen reader. */
  first?: string | null }) {
  useCashShown();
  useStockShown();
  const pl = s.players[p];
  const cash = shownCash(p, pl.cash);
  const buying = inBuyingOrder(s);
  const state = buyState(s, p, heldBuyer());
  const active = s.phase === 'evening' ? eveningOpen(s, p) : s.phase === 'buy' && (heldBuyer() ?? s.order[s.turn]) === p;
  const base = rivalNote(s, p, active);
  // Stocking: only whether a stall has opened is public. Pricing: how many pieces it put out.
  const note = s.phase === 'stall' && board ? (board.state === 'thinking' ? 'filling…' : 'ready') : base;
  const said = !board ? '' : board.state === 'thinking' ? (board.ai ? ', prices next, after you' : ', still deciding') : board.state === 'sealed' ? ', sealed' : '';
  const buys = shownBuys(s, p);
  const got = !buying ? '' : s.phase !== 'buy' || state === 'waiting' ? 'waiting' : state === 'now' ? (brief ? 'buying' : 'buying now') : buys.length ? '' : 'nothing';
  // Words and purchases do not fit one line of a box (measured at 390 and 360 wide with 3 to 6 stalls: the words
  // were cut off behind the fruit). So while crates are shut the box's word ("3 out", "ready") stands in its corner,
  // where its number stood while stalls bought; and a stall that is buying shows what it has bought so far on its
  // mustard box, with "buying now" beside it only where the box is wide enough (two stalls).
  const shut = s.phase === 'stall' || s.phase === 'bid';
  // PLAN-104: while stalls buy the corner holds the stall's seat round the table, the same all game and on every phone;
  // the boxes stand in buying order, so the seats read on clockwise from the first buyer (3, 4, 1, 2).
  const corner = buying ? String(seatNo(p)) : shut ? note : '';
  const word = buying ? (buys.length && s.players.length > 2 ? '' : got) : shut ? '' : note;
  return (
    <button type="button" class={`rival-stall rv-chip tb-stall ${compact ? 'compact' : ''} ${active ? 'active' : ''} ${open ? 'open' : ''} ${board ? `b-${board.state}` : ''} ${off ? 'off' : ''} ${buys.length ? 'has-buys' : ''} ${buying ? `buy-${state}` : ''}`} data-a={`p${p}`}
      onClick={(e) => { e.stopPropagation(); onOpen(); }} aria-expanded={!!open}
      aria-label={`${pl.name}'s stall: $${cash}${buying ? `, seat ${seatNo(p)}` : ''}${note ? `, ${note}` : ''}${got ? `, ${got}` : ''}${said}${buys.length ? `, bought today: ${boughtWords(buys)}` : ''}.${first ? ` ${first}` : ''} Tap for more`}>
      <Awning p={p} look={pl.look} thin />
      <span class="tb-who">
        <StallFace who={pl.avatar} look={pl.look} size={compact ? 20 : 26} />
        {/* the name takes up to two lines, so "Uncle Benny" reads in full at four stalls */}
        <span class="tb-id"><span class="tk-seat-name">{pl.name}</span></span>
      </span>
      {/* the cash, then what the stall bought today or what it is doing, on one line across the box */}
      <span class="tb-line">
        <b class="tb-cash" data-a={`p${p}-cash`}>${cash}</b>
        <span class="tb-got"><BuyMarks buys={buys} compact={!!compact} room={marksRoom(brief, cash)} />{word && <span>{word}</span>}</span>
      </span>
      {corner && <i class={`tb-ord ${buying ? '' : 'tb-note'}`} aria-hidden="true">{corner}</i>}
    </button>
  );
}

/** Your own stall in the buying order: the same box, on mustard while you buy. It opens nothing (your shelf is below). */
function MyBox({ s, p, compact, brief, first }: { s: GameState; p: number; compact: boolean; brief: boolean; first?: string | null }) {
  useCashShown();
  const pl = s.players[p];
  const state = buyState(s, p, heldBuyer());
  const buys = shownBuys(s, p);
  const got = s.phase !== 'buy' || state === 'waiting' ? 'waiting' : state === 'now' ? (brief ? 'buying' : 'buying now') : buys.length ? '' : 'nothing';
  const cash = shownCash(p, pl.cash);
  // As a rival's box: once you have bought, the fruit stands for the word, except where the box is wide (two stalls).
  const word = buys.length && s.players.length > 2 ? '' : got;
  return (
    <div class={`tb-stall me ${compact ? 'compact' : ''} buy-${state}`} data-a="me-stall" role="img"
      aria-label={`Your stall: $${cash}, seat ${seatNo(p)}${got ? `, ${got}` : ''}${buys.length ? `, bought today: ${boughtWords(buys)}` : ''}${first ? `. ${first}` : ''}`}>
      <Awning p={p} look={pl.look} thin />
      <span class="tb-who">
        <StallFace who={shownAvatar(s.players, p)} look={pl.look} size={compact ? 20 : 26} />
        <span class="tb-id"><span class="tk-seat-name">You</span></span>
      </span>
      <span class="tb-line">
        <b class="tb-cash">${cash}</b>
        <span class="tb-got"><BuyMarks buys={buys} compact={compact} room={marksRoom(brief, cash)} />{word && <span>{word}</span>}</span>
      </span>
      <i class="tb-ord" aria-hidden="true">{seatNo(p)}</i>
    </div>
  );
}

/**
 * The stalls' row (the approved Buying and Pricing screens). While stalls buy: every stall with its place in the order,
 * you among them, and what each bought today. While crates are shut: your rivals with how many pieces each put out, and
 * no purchases. The rest of the day: your rivals and their cash. PLAN-127: the row has no heading on the screen (the
 * First token, the turn numbers, the cash and the fruit carry it); its name says it to a screen reader ("Stalls in
 * buying order", "Rival crates, shut until the bell", "Your rivals"). The row keeps its place and its height all day.
 * While stalls buy each box's corner holds its seat round the table, so the clockwise order from the first buyer can be
 * read, and the First token lies on the first buyer's box (PLAN-104; who buys first and why is said to a screen reader there, not written on the screen). 2 to 6
 * stalls: five or six stand closer, in smaller boxes.
 */
export function Stalls({ s, viewer, boards, open, onOpen, onClose, off, mute }: {
  s: GameState; viewer: number; boards: Record<number, Board>; open: number | null; onOpen: (p: number) => void; onClose: () => void; off: number[];
  /** PLAN-112, online: whether a person's reactions are muted on this phone, and a way to change it (null: not a person). */
  mute?: (p: number) => { on: boolean; toggle: () => void } | null;
}) {
  // PLAN-141, Dice Market: the stalls and their open shelves are one list.
  if (diceMode()) return <DiceStalls s={s} viewer={viewer} boards={boards} open={open} onOpen={onOpen} onClose={onClose} off={off} mute={mute} />;
  const buying = inBuyingOrder(s);
  const shut = s.phase === 'stall' || s.phase === 'bid';
  const list = buying ? s.order.filter((p) => !!s.players[p]) : seats(s.players.length, viewer).map((x) => x.p);
  const compact = list.length > 4;
  // PLAN-104: the First token on today's first buyer. It waits for the day's beat (firstShown.ts): it is not drawn where
  // it is going before it gets there, and the first box says who buys first and why only once it lies there.
  const token = buying ? shownToken(s) : null;
  const at = token && token.at !== null ? list.indexOf(token.at) : -1;
  const said = token?.landed ? firstSaid(s, viewer) : null;
  const first = (p: number) => (p === s.order[0] ? said : null);
  return (
    <div class={`seats tb-stalls n${list.length} ${compact ? 'compact' : ''} ${buying ? 'buying' : ''} ${token && !token.landed ? 'tb-drawing' : ''}`} role="group" aria-label={buying ? 'Stalls in buying order' : shut ? 'Rival crates, shut until the bell' : 'Your rivals'}>
      <div class="tb-stall-row" style={`--n:${list.length}`}>
        {list.map((p) => (p === viewer
          ? <MyBox key={p} s={s} p={p} compact={compact} brief={list.length > 3} first={first(p)} />
          : <RivalStall key={p} s={s} p={p} board={boards[p]} open={open === p} off={off.includes(p)} compact={compact} brief={list.length > 3} first={first(p)} onOpen={() => onOpen(p)} />))}
        {at >= 0 && <i class="tb-first" data-a="first-token" style={`--k:${at}`} aria-hidden="true">First</i>}
      </div>
      {open !== null && <RivalDrop s={s} p={open} onClose={onClose} mute={mute?.(open) ?? null} />}
    </div>
  );
}

/** PLAN-141, Dice Market: what a stall's row says after its cash: where it is in today's buying, whether it has chosen
 *  what to sell, how many dice it has out at the bell, the evening's word. Public facts only. */
export function diceStallWord(s: GameState, p: number, viewer: number, board?: Board): string {
  if (inBuyingOrder(s)) {
    const state = buyState(s, p, heldBuyer());
    return s.phase !== 'buy' || state === 'waiting' ? 'waiting' : state === 'now' ? 'buying' : 'done';
  }
  void board; void viewer;
  // Dice Market 2.0: the Offer step (whose turn, who has passed), the Price step (whose price is in) and the rush.
  if (s.phase === 'stall') return s.offerPassed?.[p] ? 'passed' : activePlayer(s) === p ? 'placing' : 'waiting';
  if (s.phase === 'bid') return !(s.placements ?? []).some((x) => x.player === p) ? 'no offer' : s.asks?.[p] === null ? 'pricing' : 'price in';
  if (s.phase === 'reveal') return '';
  const active = s.phase === 'evening' ? eveningOpen(s, p) : false;
  return rivalNote(s, p, active);
}

/**
 * PLAN-141, Dice Market: the stalls and their shelves as one list (the owner: the stalls' boxes and the rival shelves
 * "serves similar purpose, combine the info here"). One row for each stall, in today's buying order from top to bottom
 * all day (the order also settles equal offers at the bell): its place in the order, the First token on the first
 * buyer, the shopkeeper, the name, cash and what it is doing, and its rack with every die it owns. Your own row has no
 * rack: your shelf is drawn under the list. Tap a rival's row for its details.
 */
/** PLAN-142: what your own row says in place of a rack (your shelf is drawn large under the list): while you buy,
 *  how many pieces of today's allowance you have bought; the rest of the day, where your dice are (on your shelf, or on
 *  the choosing sheet that lies over it). */
export function ownWord(s: GameState, p: number): string {
  const pl = s.players[p];
  if (s.phase === 'buy' && pl && s.order[s.turn] === p) return `bought ${shownBoughtCount(p, pl.boughtToday)} of ${buyLimit(pl, s.config)}`;
  return 'your dice are below';
}

function DiceStalls({ s, viewer, boards, open, onOpen, onClose, off, mute }: {
  s: GameState; viewer: number; boards: Record<number, Board>; open: number | null; onOpen: (p: number) => void; onClose: () => void; off: number[];
  mute?: (p: number) => { on: boolean; toggle: () => void } | null;
}) {
  useCashShown();
  useStockShown();
  const list = s.order.filter((p) => !!s.players[p]);
  const buying = inBuyingOrder(s);
  // The First token's beat (firstShown.ts): while it is on its way the row does not say who buys first.
  const token = buying ? shownToken(s) : null;
  const firstAt = buying ? (token && token.at !== null ? token.at : null) : s.order[0];
  const said = token?.landed ? firstSaid(s, viewer) : null;
  // Pass & Play: the strip is read by everyone at the phone, so every stall goes by its name.
  const named = s.players.filter((x) => x.kind === 'human').length > 1;
  // PLAN-145, hidden racks: a rival's rack is drawn from how many dice it holds, and nothing else. On a shared phone
  // nobody's rack stands open in the list (the person whose turn it is shows their own, see DiceDay's cover).
  const hidden = rackHidden(s.config);
  return (
    <div class="seats tb-stalls" role="group" aria-label={hidden ? 'The stalls in buying order. A rival\'s rack is hidden: only how many dice it holds is shown' : 'The stalls in buying order, each with its rack, open to the table'}>
      {/* PLAN-142: the zone has a name, as the market and your shelf have */}
      <div class={`dice-st-top ${list.length > 4 ? 'many' : ''}`} aria-hidden="true"><b class="tk-label">Stalls</b><span class="dice-st-hint">in buying order · tap a rival</span></div>
      <div class={`dice-stalls n${list.length} ${list.length > 4 ? 'many' : ''}`}>
        {list.map((p, k) => {
          const pl = s.players[p];
          const me = p === viewer;
          const cash = shownCash(p, pl.cash);
          const active = s.phase === 'evening' ? eveningOpen(s, p) : s.phase === 'stall' ? activePlayer(s) === p
            : s.phase === 'bid' ? s.asks?.[p] === null : s.phase === 'buy' && (heldBuyer() ?? s.order[s.turn]) === p && (!token || token.landed);
          // Dice Market 2.0: the stars of the customer cards a stall has completed stand with its cash all day.
          // PLAN-169: without stars, cash alone is the score shown.
          const vp = vpOf(s, p);
          const stars = starsOn(s.config);
          // From the Offer step to the end of the rush your own rack is in your row too (your shelf is not drawn then).
          const board = s.phase === 'stall' || s.phase === 'bid' || s.phase === 'reveal';
          const word = token && !token.landed ? '' : diceStallWord(s, p, viewer, boards[p]);
          const stock = shownStock(p, pl.stock);
          const secret = hidden && (!me || named);
          const held = secret ? shownRackCount(p, s.rackCount?.[p] ?? count(pl.stock)) : 0;
          // Where the box has no room for the rack (five or six stalls on a short phone: dice.css), the number of dice
          // a hidden rack holds stands with the cash and the stars: it is all a rival's rack tells, so it is at a glance.
          const counted = hiddenCountShown(secret, me, board);
          const label = `${me && !named ? 'Your stall' : `${pl.name}'s stall`}: buys ${nth(k + 1)}, $${cash}${stars ? `, ${vp} ${vp === 1 ? 'star' : 'stars'}` : ''}${word ? `, ${word}` : ''}${me && !board ? '' : `. Rack: ${secret ? hiddenRackWords(held) : rackWords(stock)}`}${p === s.order[0] && said ? `. ${said}` : ''}`;
          const inner = (
            <>
              <i class="dice-st-ord" aria-hidden="true">{k + 1}</i>
              <span class="dice-st-face"><StallFace who={me ? shownAvatar(s.players, p) : pl.avatar} look={pl.look} size={24} /></span>
              <span class="dice-st-id">
                <span class="dice-st-name">{me && !named ? 'You' : pl.name}</span>
                <span class="dice-st-sub"><b class="dice-st-cash" data-a={`p${p}-cash`}>${cash}</b> {stars && <b class="dice-st-vp" data-a={`p${p}-vp`}><VpStar />{vp}</b>}{counted && <b class="dice-st-held" data-a={`p${p}-held`}>{held}</b>}{word && <span> · {word}</span>}</span>
              </span>
              {me && !board ? <span class="dice-st-own" aria-hidden="true">{ownWord(s, p)}</span>
                : (
                  <span class="dice-st-rack" aria-hidden="true">
                    {secret ? <HiddenRack n={held} slots={shelfSize(pl, s.config)} size={22} label={`${pl.name}'s rack`} />
                      : <Rack stock={stock} slots={shelfSize(pl, s.config)} size={22} label={`${me && !named ? 'Your' : `${pl.name}'s`} rack`} />}
                  </span>
                )}
              {!me && <i class="dice-st-go" aria-hidden="true">›</i>}
              {firstAt === p && <i class="dice-st-first" data-a={buying ? 'first-token' : undefined} aria-hidden="true">First</i>}
            </>
          );
          const cls = `dice-st ${me ? 'me' : ''} ${active ? 'active' : ''} ${open === p ? 'open' : ''} ${off.includes(p) ? 'off' : ''}`;
          return me
            ? <div key={p} class={cls} data-a="me-stall" role="img" aria-label={label}>{inner}</div>
            : (
              <button key={p} type="button" class={cls} data-a={`p${p}`} aria-expanded={open === p} aria-label={`${label}. Tap for more`}
                onClick={(e) => { e.stopPropagation(); onOpen(p); }}>{inner}</button>
            );
        })}
      </div>
      {open !== null && <RivalDrop s={s} p={open} onClose={onClose} mute={mute?.(open) ?? null} />}
    </div>
  );
}

/** Dice Market, hidden racks (PLAN-145): does a stall's box carry the number of dice on its rack as a figure? It does
 *  wherever the box would draw the hidden rack (a rival's all day; your own on a shared phone from the Offer step to
 *  the rush). The figure shows only where the rack itself has no room (dice.css: `.dice-st-held`). */
export function hiddenCountShown(secret: boolean, me: boolean, board: boolean): boolean {
  return secret && !(me && !board);
}

/**
 * PLAN-146, Dice Market: the stalls as a sheet that drops from the top bar's rank and cash button (the owner: no rivals
 * row on the table). It is the list the table drew before (`DiceStalls`): every stall in buying order with its cash,
 * its stars and what it is doing; a rival's rack stays hidden as the game's rules have it. A tap outside, Close or
 * Escape puts it away.
 */
export function DicePeek({ s, viewer, boards, open, onOpen, onCloseRival, onClose, off }: {
  s: GameState; viewer: number; boards: Record<number, Board>; open: number | null; onOpen: (p: number) => void; onCloseRival: () => void; onClose: () => void; off: number[];
}) {
  const close = useRef<HTMLButtonElement>(null);
  // (the sheet listens for Escape for as long as it is up, with whatever closes it at that moment)
  const away = useRef(onClose);
  away.current = onClose;
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    close.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { away.current(); return; }
      if (e.key !== 'Tab') return;
      // the sheet is a dialog: Tab goes round what is in it and never to the table under it
      const stops = [...(box.current?.querySelectorAll<HTMLElement>('button:not([disabled]), [tabindex="0"]') ?? [])];
      if (!stops.length) return;
      const at = stops.indexOf(document.activeElement as HTMLElement);
      const to = e.shiftKey ? (at <= 0 ? stops.length - 1 : -1) : at === stops.length - 1 || at < 0 ? 0 : -1;
      if (to >= 0) { e.preventDefault(); stops[to].focus(); }
    };
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('keydown', key);
      // put away: the keyboard is back on the button that opened it
      document.querySelector<HTMLElement>('[data-a="dice-peek"]')?.focus();
    };
  }, []);
  return (
    <div class="dice-peek" data-a="dice-peek-sheet" onClick={(e) => { e.stopPropagation(); onClose(); }}>
      <div class="dice-peek-box" ref={box} role="dialog" aria-modal="true" aria-label="The stalls" onClick={(e) => e.stopPropagation()}>
        <div class="dice-peek-hd">
          <b class="tk-label">The stalls</b><span class="dice-st-hint">in buying order · tap a rival</span>
          <button type="button" class="dice-peek-x" ref={close} onClick={onClose} aria-label="Close the stalls">×</button>
        </div>
        <DiceStalls s={s} viewer={viewer} boards={boards} open={open} onOpen={onOpen} onClose={onCloseRival} off={off} />
      </div>
    </div>
  );
}

/** Dice Market: what a rival's pop-up says of its rack and its prices, by the game's rules (PLAN-145). */
export function rackNote(s: GameState): string {
  const prices = fruitPricingOn(s.config) ? 'Prices' : 'Asking prices';
  return rackHidden(s.config)
    ? `The rack is hidden: you see how many dice it holds, and each die once it is placed on a customer. ${prices} stay secret until the rush.`
    : `The rack is open to all; ${prices.toLowerCase()} stay secret until the rush.`;
}

/** Dice Market: a rival's rack in its pop-up, die for die as it stands on the table (on a short phone with five or
 *  six stalls the rows have no room for racks, so this is where they are read). */
function RivalRack({ s, p }: { s: GameState; p: number }) {
  useStockShown();
  const pl = s.players[p];
  const stock = shownStock(p, pl.stock);
  // PLAN-145, hidden racks: a rival's dice are not in what this stall is given; the rack is drawn from their number.
  if (rackHidden(s.config)) {
    const n = shownRackCount(p, s.rackCount?.[p] ?? count(stock));
    return (
      <div class="tk-drop-crate dice-rd-rack" aria-label={`Rack: ${hiddenRackWords(n)}`}>
        <span class="tk-label">Rack</span>
        <HiddenRack n={n} slots={shelfSize(pl, s.config)} size={24} label={`${pl.name}'s rack`} />
      </div>
    );
  }
  return (
    <div class="tk-drop-crate dice-rd-rack" aria-label={`Rack: ${rackWords(stock)}`}>
      <span class="tk-label">Rack</span>
      <Rack stock={stock} slots={shelfSize(pl, s.config)} size={24} label={`${pl.name}'s rack`} />
    </div>
  );
}

/** A rival's stall, opened from their seat. Rules 15: the shelf stays behind the shutter, so this shows cash, the perk,
 *  what is built, and today's crate: how many pieces before the bell, which fruit once it has rung. */
export function RivalDrop({ s, p, onClose, mute }: { s: GameState; p: number; onClose: () => void; mute?: { on: boolean; toggle: () => void } | null }) {
  useCashShown();
  const pl = s.players[p];
  const out = outCount(s, p);
  const open = s.phase === 'reveal';
  const crate = open ? LANES.filter((f) => forSale(s, p, f) > 0) : [];
  const buys = shownBuys(s, p);
  // A favour card won in the rush counts once it has reached the stall (rushShown.ts).
  const favours = shownFavours(p, pl.favours).length;
  // PLAN-149, Dice Market: everyone knows who holds the standing order and when it is due.
  // PLAN-183: on Day 5 a stall may hold two; the one shown is the later (the one due today is on the row).
  const holds = diceOn(s.config) && s.phase !== 'over' ? [s.standing, s.delivering].find((o) => o && o.holder === p) ?? null : null;
  return (
    <div class="rival-drop tk-drop" role="dialog" aria-label={`${pl.name}: stall`} onClick={(e) => e.stopPropagation()}>
      <div class="rd-head">
        <Swatch p={p} who={pl.avatar} look={pl.look} size={34} />
        <b>{pl.name}{pl.name.endsWith('s') ? "'" : "'s"} stall</b>
        <span class="tk-cash">${shownCash(p, pl.cash)}</span>
        <button type="button" class="rd-close" onClick={onClose} aria-label="Close">×</button>
      </div>
      {open && crate.length > 0 ? (
        <div class="tk-drop-crate" aria-label={`Today's crate: ${crate.map((f) => `${forSale(s, p, f)} ${FRUIT[f].plural.toLowerCase()}`).join(', ')}`}>
          <span class="tk-label">Today's crate</span>
          {crate.map((f) => <span class="tk-dk-n"><Fruit id={f} size={22} /><b>{forSale(s, p, f)}</b></span>)}
        </div>
      ) : diceOn(s.config) ? (
        // Dice Market: nothing of a stall is behind a shutter but its asking prices. What it has won is said here.
        <span class="tk-note">
          {pl.cards?.length
            ? `${starsOn(s.config) ? `${vpOf(s, p)} ${vpOf(s, p) === 1 ? 'star' : 'stars'} from ` : ''}${pl.cards.length} ${pl.cards.length === 1 ? 'card' : 'cards'}${starsOn(s.config) ? '' : ' filled'}: ${pl.cards.map((c) => (c.order ? `${c.name} (an order)` : lookOf(c.name).title)).join(', ')}. `
            : 'No whole customer card yet. '}
          {rackNote(s)}
        </span>
      ) : (
        <span class="tk-note">
          {s.phase === 'bid' && out !== null ? `${out ? `${out} ${out === 1 ? 'piece' : 'pieces'}` : 'Nothing'} in the crate today. You'll see which fruit at the bell. ` : open ? 'Nothing in the crate today. ' : ''}
          {/* the shutter is a piece of the printed game: on the phone the shelf "stays secret" (the glossary's word) */}
          The shelf stays secret.
        </span>
      )}
      {diceOn(s.config) && <RivalRack s={s} p={p} />}
      {buys.length > 0 && (
        <div class="tk-drop-crate tk-drop-buys" aria-label={`Bought today: ${boughtWords(buys)}`}>
          <span class="tk-label">Bought today</span>
          {buys.map((b) => <span class="tk-dk-n"><Fruit id={b.f} size={22} stage={b.green === b.n ? 'unripe' : 'fresh'} /><b>{b.n}</b></span>)}
        </div>
      )}
      {(pl.trait || pl.upgrades.length > 0 || favours > 0 || holds) && (
        <div class="rd-extra">
          {holds && <span class="tk-chip" data-a="rd-order">Holds an order due {holds.due <= s.day ? 'today' : `Day ${holds.due}`}</span>}
          {pl.trait && <span class="tk-chip" title={traitText(pl.trait)}>{TRAITS[pl.trait].title}</span>}
          {pl.upgrades.map((u) => <span class="tk-chip">{UPGRADES[u].title}</span>)}
          {favours > 0 && <span class="tk-chip">{favours} favour card{favours > 1 ? 's' : ''}</span>}
        </div>
      )}
      {/* PLAN-112: an online player's reactions can be muted from their stall, on this phone, for this room. */}
      {mute && (
        <div class="rd-mute">
          <button type="button" class={`rx-mute ${mute.on ? 'on' : ''}`} aria-pressed={mute.on} onClick={(e) => { e.stopPropagation(); mute.toggle(); }}>
            {mute.on ? 'Unmute reactions' : 'Mute reactions'}
          </button>
        </div>
      )}
    </div>
  );
}

// ---------- your stall: the shelf ----------

/** The night's slide, as the night's own script sets it (game/animator.tsx): null at dusk, its length in ms while
 *  every piece moves, 'done' once the pieces rest. Undefined: it is not night. */
export type ShelfNight = number | 'done' | null | undefined;

/**
 * Your shelf, under the market and always in view (the approved Buying screen): your awning as a strip, "Your shelf ·
 * 3 of 8", and a chip for each group of pieces with what tonight does to it ("okay tomorrow", "ripe tomorrow",
 * "spoils tonight"; a Heatwave, a Monsoon and your Shade Cloth are counted, tableModel.shelfChips). The favour cards
 * you hold lie beside them. Each fruit has a place here that a bought piece travels to (data-a), also when you hold
 * none of it; a piece is counted once it has landed (tableShown.ts). At night a chip that spoils tips off and the
 * others take tomorrow's letter. Your cash is in the top bar.
 */
/**
 * Your shelf, at the foot of the table. `hidden` (S8, PLAN-110): several people share this phone and the step on
 * screen is everybody's (the morning, the rush and the takings, the night), so no one person's shelf or favour cards
 * are drawn; each person sees their own once the phone is passed to them.
 */
export function MyStall({ s, p, onCard, flashCards, night, hidden }: { s: GameState; p: number; onCard?: (i: number) => void; flashCards?: boolean; night?: ShelfNight; hidden?: boolean }) {
  const pl = s.players[p];
  if (hidden) {
    return (
      <section class="my-stall dock tk-dock tb-dock c0 shared" aria-label="Shelves hidden">
        <div class="tb-dock-head"><b class="tk-label">Shelves hidden</b><span class="tb-side">The phone is shared</span></div>
        <div class="stk tb-chips" />
      </section>
    );
  }
  // During the rush the shelf drops as each customer is served, and while a bought piece is on its way it is not on
  // the shelf yet (stockShown.ts); otherwise this is the real shelf.
  const shelf = shownStock(p, pl.stock);
  const active = s.phase === 'evening' ? eveningOpen(s, p) : s.phase === 'buy' && (heldBuyer() ?? s.order[s.turn]) === p;
  const cap = shelfSize(pl);
  // The last day: fruit left on the shelf tonight is worth nothing ("Unsold = $0").
  const closing = closingNote(s, p)?.chip;
  // A favour card won in the rush lies here once it has reached the stall (rushShown.ts).
  const favours = shownFavours(p, pl.favours);
  const groups = shelfChips(s, p, shelf);
  const head = tonightHead(s, p);
  const n = groups.reduce((a, g) => a + g.chips.length, 0) + favours.length;
  const go = night !== undefined && night !== null;
  // The shelf follows the night as the lanes do (PLAN-090): a chip whose pieces leave tips off as the slide ends, and
  // once the pieces rest the others carry tomorrow's letter and the pieces that left are no longer counted.
  const rest = night === 'done';
  const used = count(shelf) - (rest ? groups.reduce((a, g) => a + g.chips.reduce((x, c) => x + (c.gone ? c.n : 0), 0), 0) : 0);
  return (
    <section class={`my-stall dock tk-dock tb-dock c${Math.min(n, 8)} ${active ? 'active' : ''} ${go ? 'night' : ''} ${night === 'done' ? 'rest' : ''}`} data-a={`p${p}`} aria-label="Your shelf"
      style={typeof night === 'number' ? `--ns-ms:${Math.round(night)}ms` : undefined}>
      <Awning p={p} look={pl.look} />
      <div class="tb-dock-head">
        <b class={`tk-label tk-shelf ${used >= cap ? 'full' : ''}`} aria-label={`${diceMode() ? 'Rack' : 'Shelf'} space: ${used} of ${cap} used`}>{diceMode() ? 'Your rack' : 'Your shelf'}<i> · </i><span>{used} of {cap}</span></b>
        {(pl.trait || pl.upgrades.length > 0) && (
          <span class="tk-dock-marks">
            {pl.trait && <span title={`${TRAITS[pl.trait].title}: ${traitText(pl.trait)}`}><Icon name={TRAIT_ICON[pl.trait]} size={13} /></span>}
            {pl.upgrades.map((u) => <span title={UPGRADES[u].title}><Icon name={UP_ICON[u]} size={13} /></span>)}
          </span>
        )}
        {/* With a Shade Cloth the line has two parts ("After tonight's Heatwave · Shade Cloth on mangoes") and no room
            for both: the Shade Cloth's is shown, as nothing else on the table says which fruit it is on (the event is
            named in the top bar); the whole line is the hover text. */}
        {/* PLAN-146, Dice Market: while the stalls buy, the line says how many of today's dice you bought and your cash left */}
        {closing ? <span class="tk-chip warn">{closing}</span>
          : diceMode() && s.phase === 'buy' ? <RackBuyHead s={s} p={p} mine={active} />
          : head && <span class="tb-side" title={head}>{diceMode() ? diceTonight(head) : head.split(' · ').pop()}</span>}
      </div>
      {/* PLAN-142: the rack takes the stall's whole width (dice.css sizes its dice to fit), and an empty place shows */}
      {diceMode() && <div class="dice-shelf"><Rack cls="mine" size={38} slots={cap} label="Your rack" stock={rackStock(groups, rest)} /></div>}
      {diceMode() && s.phase === 'buy' && active && boughtNote(s, p) && <p class="tb-bought" role="status" data-a="buy-note">{boughtNote(s, p)}</p>}
      {diceMode() && s.phase === 'evening' && active && tonightNote(s, p) && <p class="tb-bought" data-a="night-note">{tonightNote(s, p)}</p>}
      <div class={`stk tb-chips ${flashCards ? 'glow' : ''} ${diceMode() ? 'dice-chips' : ''}`}>
        {groups.map(({ f, chips }) => (chips.length && !diceMode()
          ? chips.map((c, i) => (
            <span class={`tb-chip ${i === 0 ? 'stk-f' : ''} ${c.tone} ${go && c.gone ? 'gone' : ''}`} data-a={i === 0 ? `p${p}-${f}` : undefined}
              role="img" aria-label={`${c.n} ${(c.n === 1 ? FRUIT[f].name : FRUIT[f].plural).toLowerCase()}, ${STAGE_WORD[c.stage]}: ${c.words}`} title={c.words}>
              <Fruit id={f} size={16} stage={rest && c.next ? c.next : c.stage} />
              <Lamp stage={rest && c.next ? c.next : c.stage} size={13} pos={rest && c.next ? c.nextPos : c.pos} />
              {c.n > 1 && <b>×{c.n}</b>}
              <span class="tb-chip-w">{c.words}</span>
              {/* a shelf with more kinds of piece than the full words have room for: the first word alone ("okay", "spoils") */}
              <span class="tb-chip-s" aria-hidden="true">{c.words.split(' ')[0]}</span>
              {/* the short form, where the words have no room: the letter the pieces carry tomorrow, or a cross */}
              {!go && (c.gone || (c.next && c.next !== c.stage)) && <span class="tb-chip-to" aria-hidden="true">➜{c.next ? <Lamp stage={c.next} size={13} pos={c.nextPos} /> : <i>{c.tone === 'good' ? '$' : '✕'}</i>}</span>}
            </span>
          ))
          : <i class="tb-place stk-f" data-a={`p${p}-${f}`} aria-hidden="true" />))}
        {favours.map((id, i) => <FavourChip id={id} usable={!!onCard && active && FAVOURS[id].when === s.phase} onOpen={() => onCard?.(i)} />)}
      </div>
    </section>
  );
}

/** PLAN-142, Dice Market: the line beside "Your shelf". The standard game's "After tonight" names what its chips say;
 *  a Dice Market shelf has no chips, so the plain line says what the night does. An event's or a Shade Cloth's line
 *  is kept as it is. */
export const diceTonight = (head: string): string => (head === 'After tonight' ? 'Every die drops 1 tonight' : head.split(' · ').pop() ?? head);

/** PLAN-138: the shelf's chips as the pieces on a rack (after the night: each piece one day down, the spoiled gone). */
function rackStock(groups: ReturnType<typeof shelfChips>, rest: boolean): Stock {
  const out = {} as Stock;
  for (const { f, chips } of groups) {
    out[f] = new Array<number>(FRUIT[f].ripe.length + FRUIT[f].unripeSlots).fill(0);
    for (const c of chips) {
      if (c.pos === undefined || (rest && c.gone)) continue;
      const at = rest && c.nextPos !== undefined ? c.nextPos : c.pos;
      if (at >= 0 && at < out[f].length) out[f][at] += c.n;
    }
  }
  return out;
}

// ---------- delivery lorry ----------

/**
 * The lorry beside the market's label: it drives in as buying starts, stands there while stalls buy, and drives off
 * after the last (table.css; the lengths are the clock's, motion.ts). A crate of each fruit slides from it to that
 * fruit's entry box (animator.delivery). It is taken away on the clock, a frame after it has driven off.
 */
export function Lorry({ here }: { here: boolean }) {
  const was = useRef(here);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    const left = was.current && !here;
    was.current = here;
    if (!left) { if (here) setLeaving(false); return undefined; }
    setLeaving(true);
    const t = window.setTimeout(() => setLeaving(false), moveMs(BEAT.lorry.off) + FRAME);
    return () => window.clearTimeout(t);
  }, [here]);
  if (!here && !leaving) return null;
  return (
    <span class={`tb-lorry ${here ? 'here' : 'leaving'}`} aria-hidden="true" data-a={here ? 'lorry' : undefined}>
      <LorrySprite />
    </span>
  );
}

// ---------- customers ----------

export function face(name: string) {
  return lookOf(name).icon;
}

type Kind = 'waiting' | 'new' | 'today' | 'tomorrow' | 'mystery';

export function CustomerChar({ s, c, kind, onTip, later, heard, onPick, rush, turn, walk, gone }: {
  s: GameState; c?: Customer | null; kind: Kind; onTip?: (c: Customer) => void; later?: boolean; heard?: boolean; onPick?: () => void;
  /** PLAN-128: the card walks in from its chip in the Tomorrow strip at night, over this many ms (the night's slide). */
  walk?: number | null;
  /** PLAN-128: the card fades away at dusk (today's customer, leaving the row to tomorrow's). */
  gone?: boolean;
  /** In the rush: 'away' while the card is up in the pop-up, 'served' once it is back with a tick. */
  rush?: 'away' | 'served';
  /** The card is being turned face up as the customers arrive: its back turns away ('out'), then its face shows
   *  ('in'); the standing order's card is dealt to the front of the row ('deal'). */
  turn?: 'out' | 'in' | 'deal';
}) {
  if (kind === 'mystery' || !c) {
    // Face down: only the card's back shows, with the fruit printed on it. No name, type, amount, price or
    // portrait, and no picture is requested until the card is face up for this player. Its spoken name says the same.
    const backs = c ? [...new Set(c.wants.map((w) => w.fruit))] : [];
    const said = backs.length ? `Walk-in, wants ${backs.map((f) => FRUIT[f].plural).join(' and ')}` : 'Walk-in';
    const cls = `cust mystery ${later ? 'tomorrow' : ''} ${onPick ? 'pickable' : ''}${turn ? ` tb-turn-${turn}` : ''}${walk !== undefined ? ' tb-walk' : ''}`;
    const back = <TicketBack fruits={backs} label={later ? 'Tomorrow' : 'Walk-in'} />;
    // B-09 (PLAN-130): a walk-in that can be picked (Scout) is a real button, so the keyboard can pick it too.
    if (onPick) {
      return (
        <button type="button" class={cls} data-c={c ? c.id : undefined} aria-label={`${said}. Tap to look at it`} onClick={(e) => { e.stopPropagation(); onPick(); }}>
          {back}
        </button>
      );
    }
    return (
      <div class={cls} data-c={c ? c.id : undefined} data-walk={walk !== undefined && c ? c.id : undefined}
        data-walk-ms={walk ?? undefined} ref={walk !== undefined ? walkIn : undefined} aria-label={said}>
        {back}
      </div>
    );
  }
  // In the rush a fruit is ticked only once that customer's sale has been shown (rushShown.ts): until then the ticket
  // reads as it did when the bell rang.
  const wants = shownWants(s.results, c);
  const done = wants.every((w) => w.qty <= 0);
  const special = c.name === s.event?.extra?.name;
  // S10 (PLAN-110): back in the row after their turn, a customer who bought something is ticked; one who left with
  // nothing is greyed, with no tick (the takings count only the first as served).
  const left = rush === 'served' && !boughtAny(s.results, c.id) ? 'none' : rush;
  // The ticket prints today's price (events and generous customers change it). A finished row is ticked and shows
  // what was asked for; a changed price is tinted.
  const lines: TicketLine[] = wants.map((w, i) => {
    // A standing order pays its holder's bid (rules 17: a rival $1 less); no event changes it.
    const max = c.order ? c.order.price : effectiveMax(s, w, c.generous);
    return { fruit: w.fruit, qty: w.qty <= 0 ? c.original?.[i]?.qty ?? 0 : w.qty, max, done: w.qty <= 0, move: max > w.max ? 'up' : max < w.max ? 'down' : undefined };
  });
  const cls = `cust ${kind} ${done ? 'happy' : ''} ${special ? 'special' : ''} ${heard ? 'heard' : ''}${left ? ` rush-${left}` : ''}${turn ? ` tb-turn-${turn}` : ''}${walk !== undefined ? ' tb-walk' : ''}${gone ? ' tb-gone' : ''}`;
  const title = `${c.pref ? `${PREF_INFO[c.pref].title}: ${PREF_INFO[c.pref].text}\n` : ''}${wants.map((w, i) => `${FRUIT[w.fruit].name}: ${w.qty <= 0 ? 'done' : `wants ${w.qty}, pays up to $${lines[i].max} each when Fresh`}`).join('\n')}`;
  const inner = (
    <>
      <Ticket who={c.name} lines={lines} order={!!c.order} pref={c.pref} vp={diceOn(s.config) && !c.order ? c.vp ?? cardVp(diceRules(s.config), c) : undefined} />
      {(done || special || heard) && (
        <span class="cust-marks">
          {done && <i class="happy-mark"><Icon name="heart" size={13} /></i>}
          {special && <i class="star" title="Guest"><Icon name="star" size={13} /></i>}
          {heard && <i class="ear" title={SEEN_WALK_IN}><Icon name="ear" size={13} /></i>}
        </span>
      )}
      {left === 'served' && <i class="rush-tick" role="img" aria-label="Served">✓</i>}
      {left === 'none' && <i class="rush-none" role="img" aria-label="Left with nothing" />}
    </>
  );
  // B-09 (PLAN-130): a card that opens the customer's whole card is a real button, so Tab reaches it and Enter or Space
  // opens it, and its spoken name says who it is and what they want (what the card shows, and no more).
  if (onTip) {
    return (
      <button type="button" class={cls} data-a={c.id > 0 ? `c${c.id}` : undefined} data-c={c.id} title={title} aria-haspopup="dialog"
        aria-label={custLabel(c, lines, { special, heard, left })}
        onClick={(e) => { e.stopPropagation(); onTip(wants === c.wants ? c : { ...c, wants }); }}>
        {inner}
      </button>
    );
  }
  return (
    <div class={cls} data-a={c.id > 0 ? `c${c.id}` : undefined} data-c={c.id}
      data-walk={walk !== undefined ? c.id : undefined} data-walk-ms={walk ?? undefined} ref={walk !== undefined ? walkIn : undefined}
      onClick={(e) => e.stopPropagation()} title={title}>
      {inner}
    </div>
  );
}

/**
 * B-09 (PLAN-130): a face-up customer card's spoken name, from what the card prints: who it is, each fruit wanted with
 * how many and the most they pay each (a standing order: its price), which freshness they take, and the marks on it.
 * "Benny Bell, wants 2 Watermelons at up to $7 each and 1 Apple at up to $5 each. Everyday: Fresh, or Okay for $1 less.
 * No Soft. See the whole card".
 */
export function custLabel(c: Customer, lines: TicketLine[], marks: { special?: boolean; heard?: boolean; left?: 'away' | 'served' | 'none' } = {}): string {
  const want = (l: TicketLine) => {
    const what = l.qty === 1 ? FRUIT[l.fruit].name : FRUIT[l.fruit].plural;
    if (l.done) return `${what}: done`;
    return c.order ? `${l.qty} ${what} at $${l.max} each` : `${l.qty} ${what} at up to $${l.max} each`;
  };
  const takes = c.order ? 'Takes Fresh or Okay fruit at its price.' : diceMode() ? `${PREF_DIE_WORDS[c.pref ?? prefOf(c.name)]} Buys from one stall only: the one their card pays the most.` : prefWords(prefOf(c.name));
  const said = [
    `${lookOf(c.name).title}, wants ${lines.map(want).join(' and ')}.`,
    takes,
    marks.special ? 'Guest.' : '',
    marks.heard ? `${SEEN_WALK_IN}.` : '',
    marks.left === 'served' ? 'Served.' : marks.left === 'none' ? 'Left with nothing.' : '',
    'See the whole card',
  ];
  return said.filter(Boolean).join(' ');
}

/** Did this customer buy anything in today's rush (from any stall)? */
export function boughtAny(r: GameState['results'], customerId: number): boolean {
  return !!r && r.lines.some((l) => l.customerId === customerId && l.offers.some((o) => o.sold > 0));
}

/**
 * Before today's walk-ins arrive: the morning, the Market Day bid for a standing order, and buying. The row then holds
 * today's regular and the walk-ins face down, and the strip holds tomorrow's crowd. PLAN-081: the bid counts too (the
 * row used to empty during it, and the strip showed today's crowd under the label "Tomorrow").
 */
export const beforeArrival = (s: GameState): boolean => s.phase === 'morning' || s.phase === 'order' || s.phase === 'buy';

/**
 * Today's customers, side by side as compact cards (tomorrow's are in the Tomorrow strip). The row keeps one height
 * all day: it is as tall as the tallest ticket of the day from the morning on (`--lines`, table.css), so it does not
 * grow when the walk-ins turn face up. Before they arrive the cards stand in the order they will arrive in. As they
 * arrive each walk-in stays face down until its card is turned (tableShown.ts; the arrival's script turns them one
 * after another), and the standing order's card is dealt to the front.
 * PLAN-128 (the owner): at night, as the fruit ages, tomorrow's cards walk from the Tomorrow strip into the places the
 * morning gives them (the expected customer face up, each walk-in face down unless this stall has seen it), on the
 * night's own clock (`night`, the same slide as the lanes): they set off with the slide and are in place as it ends.
 */
export function Street({ s, viewer, onTip, onScout, away, served, night }: {
  s: GameState; viewer: number; onTip?: (c: Customer) => void; onScout?: (id: number) => void;
  /** The rush pop-up: the customer whose card is up in the middle, and those already served. */
  away?: number; served?: number[];
  /** The night's slide (animator.tsx nightfall): undefined by day, null at dusk, its length while it plays, 'done'. */
  night?: ShelfNight;
}) {
  // Tomorrow's cards are in the row from the moment the slide starts (and stay there, at rest, until the morning). Each
  // sets off from its chip as it is put in the row (walkIn), over the slide's length.
  const walking = night !== undefined && night !== null ? walkers(s, viewer) : [];
  const ms = walkMs(night);
  const rush = (c: Customer) => (c.id === away ? 'away' : served?.includes(c.id) ? 'served' : undefined);
  const before = beforeArrival(s);
  const extra = eventGuest(s);
  // Walk-ins wait face down; a player who played Gossip or Scout on one sees its front.
  const walkIn = (c: Customer) => c.seenBy?.includes(viewer)
    ? <CustomerChar key={c.id} s={s} c={c} kind="today" onTip={onTip} heard />
    : <CustomerChar key={c.id} s={s} c={c} kind="mystery" onPick={onScout ? () => onScout(c.id) : undefined} />;
  // Just arrived: a walk-in whose card has not been turned yet is still drawn face down, in its place.
  const arriving = s.firstMarket.some((c) => cardShown(c.id) !== undefined);
  const arrived = (c: Customer) => {
    const st = cardShown(c.id);
    if (st === 'down' || st === 'out') return <CustomerChar key={c.id} s={s} c={c} kind="mystery" turn={st === 'out' ? 'out' : undefined} />;
    return <CustomerChar key={c.id} s={s} c={c} kind="new" onTip={onTip} rush={rush(c)} turn={st === 'up' ? 'in' : arriving && c.order ? 'deal' : undefined} />;
  };
  const guest: Customer | null = before && extra ? { id: -1, name: extra.name, wants: extra.wants, original: extra.wants, pref: prefOf(extra.name) } : null;
  // Today's customers, where they are still in the row at night (a night that follows the rush with no evening held),
  // fade away at dusk and have left by the time tomorrow's walk in, so tomorrow's take the places the morning gives them.
  const second = walking.length ? [] : s.secondMarket;
  const first = walking.length ? [] : s.firstMarket;
  const fading = night === null;
  const n = second.length + first.length + (before ? 1 + (extra ? 1 : 0) + s.queue.length : 0) + walking.length;
  const lines = ticketLines([...second, ...first, ...(before ? [s.forecast, guest, ...s.queue] : []), ...walking.map((w) => w.c)]);
  // (a walking card is drawn as the morning draws it, from tonight's table without today's event: walkTable)
  const tonight = walking.length ? walkTable(s) : s;
  // Five cards fit across a phone; with more, the row scrolls sideways and the next card shows cut off at the edge
  // as a hint. On a desktop the cards stand two by two in the left column (--pairs rows), sized to fit its height.
  return (
    <div class={`street ${n > 5 ? 'many' : n === 5 ? 'five' : ''}`} style={{ '--pairs': Math.max(1, Math.ceil(n / 2)), '--lines': lines }} aria-label="Today's customers">
      {second.map((c) => <CustomerChar key={c.id} s={s} c={c} kind="waiting" onTip={onTip} rush={rush(c)} gone={fading} />)}
      {fading ? first.map((c) => <CustomerChar key={c.id} s={s} c={c} kind="new" rush={rush(c)} gone />) : first.map(arrived)}
      {before && <CustomerChar key={s.forecast?.id} s={s} c={s.forecast} kind="today" onTip={onTip} />}
      {before && s.queue.map(walkIn)}
      {guest && <CustomerChar key="extra" s={s} c={guest} kind="today" onTip={onTip} />}
      {walking.map(({ c, up }) => (up
        ? <CustomerChar key={c.id} s={tonight} c={c} kind="today" heard={c !== s.forecast} walk={ms} />
        : <CustomerChar key={c.id} s={tonight} c={c} kind="mystery" walk={ms} />))}
    </div>
  );
}

/**
 * PLAN-128: a card walking into today's row sets off from its chip in the Tomorrow strip the moment it is put in the
 * row, which is the moment the night's slide starts. It is measured where it stands and where its chip lies before the
 * first frame is painted, and drawn from the chip to its place over the slide's length (its data-walk-ms), on the
 * slide's curve; the chip fades as it goes (table.css). With reduced motion it is simply in its place. A stable
 * function, so a card that is drawn again is not sent off again; the night's script ends the walk with the slide
 * (endWalk).
 */
export function walkIn(el: HTMLElement | null): void {
  if (!el || typeof document === 'undefined' || isReduced()) return;
  const ms = Number(el.dataset.walkMs);
  const chip = document.querySelector(`[data-tm="${el.dataset.walk}"]`)?.getBoundingClientRect();
  const card = el.getBoundingClientRect();
  if (!(ms > 0) || !chip || !chip.width || !card.width || typeof el.animate !== 'function') return;
  el.animate(walkFrames(chip, card), { duration: ms, easing: NIGHT_EASE, fill: 'backwards' });
}

/** PLAN-128: the night's slide is over (or a tap ended it): every walking card is in its place at once. */
export function endWalk(): void {
  // (no page, or a stand-in for one in tests: nothing is walking)
  if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return;
  for (const el of document.querySelectorAll<HTMLElement>('[data-walk]')) for (const a of el.getAnimations?.() ?? []) a.finish();
}

/**
 * Tomorrow's customers as a strip of mini chips: the expected customer face up (tap for their card), each walk-in as a
 * card back showing only the fruit it wants (its front if you played Gossip on it). Rules 16: tomorrow's crowd is drawn
 * in the morning, so the strip shows while stalls buy too (from nextForecast and nextQueue, then forecast and queue).
 * At its end: the name of tomorrow's lorry (the approved Buying screen).
 */
export function Tomorrow({ s, viewer, onTip, night }: { s: GameState; viewer: number; onTip?: (c: Customer) => void;
  /** PLAN-128: the night's slide. As it starts the chips' cards walk into today's row (Street), and the chips fade. */
  night?: ShelfNight }) {
  const before = beforeArrival(s);
  const left = night !== undefined && night !== null && walkers(s, viewer).length > 0;
  const forecast = before ? s.nextForecast : s.forecast;
  const queue = before ? s.nextQueue ?? [] : s.queue;
  if (s.phase === 'over' || (!forecast && !queue.length)) return null;
  if (diceMode()) return <DiceTomorrow s={s} viewer={viewer} forecast={forecast ?? null} queue={queue} left={left} onTip={onTip} night={night} />;
  const front = (c: Customer, heard: boolean) => (
    <button type="button" key={c.id} class={`tm-chip ${heard ? 'heard' : ''}${left ? ' tm-gone' : ''}`} data-tm={c.id} onClick={(e) => { e.stopPropagation(); onTip?.(c); }}
      aria-label={`Tomorrow: ${lookOf(c.name).title}, wants ${c.wants.map((w) => `${w.qty} ${FRUIT[w.fruit].plural}`).join(' and ')}`}>
      <Face who={c.name} size={24} />
      {c.wants.map((w) => <span class="tm-w"><Fruit id={w.fruit} size={16} />{w.qty}</span>)}
    </button>
  );
  const lorry = nextLorryName(s);
  const load = nextLorry(s);
  // PLAN-127: five chips or more (five or six stalls) are drawn closer on a phone, so the strip fits its width
  const many = (forecast ? 1 : 0) + queue.length + (s.priorityNext !== null ? 1 : 0) >= 5;
  return (
    <div class={`tomorrow ${many ? 'tm-many' : ''}`} aria-label="Tomorrow's customers" style={typeof night === 'number' ? `--ns-ms:${Math.round(night)}ms` : undefined}>
      <span class="tm-k">Tomorrow</span>
      {/* Priority played this evening (PLAN-084): that stall's mark stands at the front of tomorrow's line. */}
      {s.priorityNext !== null && s.players[s.priorityNext] && (
        <span class="tm-first" data-a="tm-first" role="img" aria-label={`${s.priorityNext === viewer ? 'You buy' : `${s.players[s.priorityNext].name} buys`} first tomorrow`}>
          <Swatch p={s.priorityNext} who={s.players[s.priorityNext].avatar} look={s.players[s.priorityNext].look} size={22} /><b>1st</b>
        </span>
      )}
      {forecast && front(forecast, false)}
      {queue.map((c) => {
        if (c.seenBy?.includes(viewer)) return front(c, true);
        const fruits = [...new Set(c.wants.map((w) => w.fruit))];
        return (
          <span key={c.id} class={`tm-chip tm-back${left ? ' tm-gone' : ''}`} data-tm={c.id} role="img" aria-label={`Tomorrow: a walk-in, face down${fruits.length ? `, wants ${fruits.map((f) => FRUIT[f].plural).join(' and ')}` : ''}`}>
            {fruits.map((f) => <Fruit id={f} size={16} />)}
          </span>
        );
      })}
      {lorry && load && <span class="tm-lorry" title={`Tomorrow's lorry: ${load.map((l) => `${l.n} ${FRUIT[l.f].plural.toLowerCase()}${l.green ? ' (green)' : ''}`).join(', ')}`}>{lorry}</span>}
    </div>
  );
}

/**
 * PLAN-141, Dice Market: tomorrow's customers as small cards (the owner: "use actual card back ... since we have more
 * space now"). The expected customer is a small card face up: the lowest die they take, their face, what they want
 * (tap for the card). A walk-in is the back of a customer card as on the table: "Walk-in" and the four fruit squares,
 * lit for the fruit it wants; its front if you played Gossip on it. The cards keep the names the night's walk finds
 * them by (`data-tm`).
 */
function DiceTomorrow({ s, viewer, forecast, queue, left, onTip, night }: {
  s: GameState; viewer: number; forecast: Customer | null; queue: Customer[]; left: boolean; onTip?: (c: Customer) => void; night?: ShelfNight;
}) {
  const front = (c: Customer, heard: boolean) => {
    const pref = c.pref ?? prefOf(c.name);
    return (
      <button type="button" key={c.id} class={`dice-tm-card pref-${pref} ${heard ? 'heard' : ''} ${left ? 'gone' : ''}`} data-tm={c.id} onClick={(e) => { e.stopPropagation(); onTip?.(c); }}
        aria-label={`Tomorrow: ${lookOf(c.name).title}, wants ${c.wants.map((w) => `${w.qty} ${FRUIT[w.fruit].plural}`).join(' and ')}. ${PREF_DIE_WORDS[pref]}`}>
        <span class="dice-tm-hd"><b>{PREF_DIE[pref]}</b></span>
        <span class="dice-tm-face"><Face who={c.name} size={26} /></span>
        <span class="dice-tm-wants">{c.wants.map((w) => <span><Fruit id={w.fruit} size={14} />{w.qty}</span>)}</span>
      </button>
    );
  };
  const lorry = nextLorryName(s);
  const load = nextLorry(s);
  const ahead = marketDayAhead(s);
  const lorryWords = load ? `Tomorrow's lorry: ${load.map((l) => `${l.n} ${FRUIT[l.f].plural.toLowerCase()}${l.green ? ' (green)' : ''}`).join(', ')}` : undefined;
  const many = (forecast ? 1 : 0) + queue.length + (s.priorityNext !== null ? 1 : 0) + (load ? 1 : 0) >= 6;
  return (
    <div class={`tomorrow dice-tm ${many ? 'many' : ''}`} aria-label="Tomorrow's customers" style={typeof night === 'number' ? `--ns-ms:${Math.round(night)}ms` : undefined}>
      {/* PLAN-156 (the owner, 2026-12-14): one "Tomorrow" label, then every card of tomorrow in one row: the lorry deck
          lying face up (its top card is tomorrow's lorry: what it brings at this table), then tomorrow's customers */}
      <span class="dice-tm-id">
        <b class="tk-label dice-tm-k">Tomorrow</b>
        {ahead && <span class="do-ahead" data-a="tm-market" role="img" aria-label={`Tomorrow is a Market Day: a standing order to bid for, due on Day ${ahead.due}`}>Market Day</span>}
      </span>
      {s.priorityNext !== null && s.players[s.priorityNext] && (
        <span class="tm-first" data-a="tm-first" role="img" aria-label={`${s.priorityNext === viewer ? 'You buy' : `${s.players[s.priorityNext].name} buys`} first tomorrow`}>
          <Swatch p={s.priorityNext} who={s.players[s.priorityNext].avatar} look={s.players[s.priorityNext].look} size={22} /><b>1st</b>
        </span>
      )}
      {load && (
        <span class="dice-tm-card dice-tm-deck" data-a="tm-lorry" role="img" aria-label={`${lorryWords}${lorry ? ` (${lorry})` : ''}`}>
          <span class="dice-tm-hd">Lorry</span>
          <span class="dice-tm-ld">{load.map((l) => <i class={`ln-${l.f} ${l.n ? '' : 'nil'}`}><b><FruitSvg id={l.f} size={10} alt="" /></b>{l.n}</i>)}</span>
        </span>
      )}
      {forecast && front(forecast, false)}
      {queue.map((c) => {
        if (c.seenBy?.includes(viewer)) return front(c, true);
        const fruits = [...new Set(c.wants.map((w) => w.fruit))];
        return (
          <span key={c.id} class={`dice-tm-card back ${left ? 'gone' : ''}`} data-tm={c.id} role="img" aria-label={`Tomorrow: a walk-in, face down${fruits.length ? `, wants ${fruits.map((f) => FRUIT[f].plural).join(' and ')}` : ''}`}>
            <span class="dice-tm-hd">Walk-in</span>
            <span class="dice-tm-sqs">{LANES.map((f) => <i class={fruits.includes(f) ? 'on' : ''}>{fruits.includes(f) && <Fruit id={f} size={14} />}</i>)}</span>
          </span>
        );
      })}
    </div>
  );
}

/** The other players in turn order after the viewer, as they sit across the table. */
export function seats(n: number, viewer: number): { p: number }[] {
  return Array.from({ length: n - 1 }, (_, i) => ({ p: (viewer + 1 + i) % n }));
}
