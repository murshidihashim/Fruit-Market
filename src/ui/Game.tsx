// The game table: lays out the street, the stalls and the market, and the panels for each phase.
// State and turn logic live in game/useGameController; what is laid out when in game/tableLayout; its parts with a
// job of their own in game/tableParts; animations in game/animator.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { canBuy, diceOn, publicView, type GameState } from '../engine/game';
import { setDiceMode } from './diceMode';
import type { OnlineClient } from '../net/client';
import * as A from './anim';
import { BEAT } from './motion';
import { DiceEveningSheet } from './diceEvening';
import { EveningSheet } from './panel';
import { DicePeek, Market, MyStall, Stalls, diceMarketRows, lorryDue } from './table';
import { tokenOnItsWay } from './firstShown';
import { heldBuyer, shownMarket } from './tableShown';
import { fx } from './fx';
import { useGameController, type GameController } from './game/useGameController';
import { useStockShown } from './stockShown';
import { useRushShown } from './rushShown';
import { useTableShown } from './tableShown';
import { useTokenShown } from './firstShown';
import { useSheet } from './sheet';
import { PortraitHeader } from './portrait/Header';
import './portrait/table.css';
import { TopBar } from './game/panels/TopBar';
import { MorningCard } from './game/panels/MorningCard';
import { RivalBuilds } from './game/rivalBuilds';
import { MarketTransition } from './game/panels/MarketTransition';
import { DiceMorning } from './game/panels/DiceMorning';
import { TurnBar } from './diceTurns';
import { buyHint } from './diceBuy';
import { TraitPick } from './game/panels/TraitPick';
import { RushTable } from './game/panels/RushTable';
import { DaySheet } from './game/panels/DaySheet';
import { DiceDay } from './game/panels/DiceDay';
import { ActionBar } from './game/panels/ActionBar';
import { HandOver } from './game/panels/HandOver';
import { OrderPanel } from './game/panels/OrderPanel';
import { NightShift } from './game/panels/NightShift';
import { EventPop, Popovers } from './game/panels/Popovers';
import { layoutOf, type Layout } from './game/tableLayout';
import { DiceBidBoard, DiceBidTop, DiceBuyTop, DiceSellTop, GameOver, NetStrips, StreetRows, eveningNote, useFirstTime, useReactions, useUnderSheet } from './game/tableParts';
import { ReactButton, reactionsOn } from './Reactions';

import { setView, useSuitable, useTabletop } from './tabletop/preference';
import { useBoard } from './tabletop/load';
import { canUndo } from './game/turn';

interface Props {
  initial: GameState;
  onExit: () => void;
  onChange: (s: GameState) => void;
  onRematch: () => void;
  /** PLAN-118: plays the same Market League stage again. */
  onRetry?: () => void;
  /** Online play: the server owns the game; this screen sends actions and animates the states it receives. */
  online?: OnlineClient;
  /** The results' second button: the same table again with the person as this shopkeeper (PLAN-086). */
  onPlayAs?: (avatar: string) => void;
  /** PLAN-119: starts today's Sprint from a cleared Market League stage's results. */
  onSprint?: () => void;
}

export function Game({ initial, onExit, onChange, onRematch, onRetry, online, onPlayAs, onSprint }: Props) {
  const c = useGameController(initial, onChange, online);
  // PLAN-137: the pieces drawn below show die numbers in a Dice Market (diceMode.ts).
  setDiceMode(diceOn(c.s.config));
  // Your shelf dock drops as each customer is served in the rush (stockShown.ts), so the table redraws then. A
  // customer's ticket is ticked, and a favour card won appears on your shelf, as that customer is served (rushShown.ts).
  // A box's number, your shelf and a stall's purchases change as a piece lifts off or lands, and a walk-in's face shows
  // as its card is turned (tableShown.ts). The First token goes round the seats or slides to today's first buyer, and
  // the reason shows as it lands (firstShown.ts, PLAN-104).
  useStockShown();
  useRushShown();
  useTableShown();
  useTokenShown();
  // The middle panel slides onto the table and off again (sheet.ts); the table underneath stays where it is. What a
  // sheet lies over is put out of reach (useUnderSheet).
  const sheet = useSheet();
  const covered = useUnderSheet(sheet.centre);
  const { viewer, show } = c;
  // Rules 15, secret stalls: the screen is drawn from what this stall may see. A rival's shelf is blank, and its crate
  // is only a number of pieces until the bell (online the server has already sent it that way).
  const s = useMemo(() => publicView(c.s, viewer), [c.s, viewer]);
  // The day on which a customer's card was last up in the rush: until then the bell is what is on the table.
  const rushDay = useRef(-1);
  if (show) rushDay.current = s.day;
  // When the hand-over screen came up (0: it is not up). A tap sooner than BEAT.handoff.guard after that is the tail of
  // the last person's own tapping (a double tap on Done), so it must not open the next person's stall.
  const handoffAt = useRef(0);
  if (!c.needHandoff) handoffAt.current = 0;
  else if (!handoffAt.current) handoffAt.current = performance.now();
  // Whether the round table was up at the last drawing, and where your crate lay on the stocking sheet as it came up.
  const tableWas = useRef(false);
  const crateFrom = useRef<A.Box | null>(null);
  const first = useFirstTime(s, !!online, c.votedMe);
  const rx = useReactions(online, s, viewer);
  // PLAN-146, Dice Market: the stalls' sheet, opened from the top bar's rank and cash button.
  const [peek, setPeek] = useState(false);
  // PLAN-157: the morning's cards are being dealt (Start buying waits, hidden, until they are down)
  const [dealing, setDealing] = useState(false);
  // The sheet does not outlive the screen it was opened on: it is put away when the phone is handed over or another
  // stall's screen comes up (it used to lie over the next person's buying screen).
  useEffect(() => { setPeek(false); }, [c.needHandoff, viewer]);
  // A Dice Market's buying screen may be a page that scrolls (a short phone); the screens after it start at the top.
  const dice = diceOn(s.config);
  const useDesktop = useTabletop() && dice;
  const desktopOption = useSuitable() && dice;
  const board = useBoard(useDesktop);
  const dicePage = dice && (s.phase === 'buy' || s.phase === 'order');
  useEffect(() => { if (dice && !dicePage && typeof window !== 'undefined' && window.scrollY > 0) window.scrollTo(0, 0); }, [dice, dicePage]);

  if (c.needHandoff) {
    // The hand-over screen hides the whole table: the last person's crate and price tags go with it (PLAN-099).
    tableWas.current = false;
    // S8 (PLAN-110): the takings on a shared phone are everybody's, so each person's own day waits for them here.
    // (called, not drawn as a component of its own, so the screen keeps the elements it had before PLAN-130)
    return HandOver({ s, desktop: useDesktop, p: c.active, mine: c.ownDay(c.active), onTap: () => { if (performance.now() - handoffAt.current < BEAT.handoff.guard) return; fx.tap(); c.handTo(c.active); } });
  }

  if (s.phase === 'over') {
    return GameOver({ s, c, online, reactions: rx.reactions, onReact: () => rx.setReacting(true), onExit, onRematch, onRetry, onPlayAs, onSprint });
  }

  const t = layoutOf(s, c, !!online, first.up, rushDay.current);
  // Your crate travels from the stocking sheet to its seat as the round table forms: where it lay is measured now,
  // before the sheet leaves the page.
  if (t.tableOn && !tableWas.current) crateFrom.current = A.boxOf(typeof document === 'undefined' ? null : document.getElementById('my-crate'));
  tableWas.current = t.tableOn;
  const d = diceNow(s, c, t);
  const portrait = dice && import.meta.env.MODE !== 'single';
  // PLAN-149, Dice Market: the standing order's bid is a board of the mode's own, not the standard game's sheet.
  const mid = d.bid || board ? null : middle(t, s, c, !!online);
  covered.current = !board && t.covered && !d.bid;
  // A tap on the table hurries what is playing until your next decision (PLAN-081), the rivals' turns included. Not a
  // tap on a button (PLAN-076: Lights out used to skip the whole night when you were the last stall to close). A market
  // box that cannot be bought from lets the tap through (ticket.css), so the lanes count as the table. While a
  // customer's card is up in the rush, a tap that reaches here (the top bar) moves on to the next customer, like a tap
  // on the card itself; only Skip hurries the whole rush.
  const tapTable = (e: MouseEvent) => {
    if ((e.target as Element).closest?.('button')) return;
    if (show) A.speedStep();
    else c.hurry();
  };
  if (board && t.middle !== 'trait' && !t.tying) {
    // A view switch keeps this controller, including its queue and online connection.
    // The renderer can only see a projection. The undo point holds a full local snapshot.
    const view = online ? c.s : s;
    const safe = { ...c, s: view, point: null };
    return <div class="pc-shell gx tkt">
      <board.Tabletop key={viewer} s={view} viewer={viewer} c={safe} t={t} mine={d.mine} now={d.now}
        opening={d.opening} online={!!online} undoable={canUndo(c.point, c.s, viewer, !!online)} />
      <RivalBuilds s={view} viewer={viewer} night={c.night} />
      <MarketTransition s={view} night={c.night ? c.nightSlide : undefined} onSkip={c.hurry} morning={t.middle === 'morning'} shared={t.together} viewer={viewer} />
      <div class="fx-layer" ref={c.layerRef} />
      {c.toast && <div class="toast">{c.toast}</div>}
      {online && <NetStrips c={c} />}
      {online && !t.orderUp && <ReactButton class="rx-game" onOpen={() => rx.setReacting(true)} />}
      <Popovers c={safe} coach={t.coach} onExit={onExit} onWear={online ? (l) => online.wear(l) : undefined} room={online?.code} />
      {rx.reactions}
      {first.popup}
    </div>;
  }
  return (
    <div class={`${portrait ? 'fm-portrait ' : ''}${tableClass(s, t, c.night, d.bid)}${d.buying ? ` dz-buy ${d.opening ? 'dz-opening' : ''}` : ''}${d.on && dealing ? ' dm-deal' : ''}`} style={diceOn(s.config) ? { '--mk-rows': diceMarketRows(s) } : undefined} onClick={tapTable}>
      {desktopOption && !useDesktop && <button class="btn primary pt-desktop" style={{position:'fixed',left:18,top:18,zIndex:3}} onClick={() => setView('tabletop')}>Tabletop view</button>}
      {portrait ? <PortraitHeader key={`${s.day}-${s.phase}-${viewer}`} s={s} viewer={viewer} night={c.night} shared={t.together} on={t.onTable}
        onPeek={() => { fx.tap(); setPeek(!peek); }} peeking={peek} onMenu={() => c.setMenu(true)}
        onEvent={() => c.setEventInfo(!c.eventInfo)} /> : <TopBar s={s} viewer={viewer} night={c.night} on={t.onTable} onMenu={() => c.setMenu(true)} onEvent={() => c.setEventInfo(!c.eventInfo)}
        onPeek={d.on && s.players.length > 1 ? () => { fx.tap(); setPeek(!peek); } : undefined} peeking={peek} />}
      {c.eventInfo && !d.on && <EventPop c={c} viewer={viewer} shared={t.together} />}
      {/* PLAN-157, Dice Market: the morning's two printed cards dealt on the table; the event button deals them again */}
      {d.on && <DiceMorning s={s} viewer={viewer} shared={t.together} lost={c.lastNight} juice={c.lastJuice} up={t.middle === 'morning'}
        again={c.eventInfo} onClose={() => c.setEventInfo(false)} onDeal={setDealing} />}
      {portrait && <RivalBuilds s={s} viewer={viewer} night={c.night} />}
      {portrait && c.night && <MarketTransition s={s} night={c.nightSlide} onSkip={c.hurry} morning={false} shared={t.together} viewer={viewer} />}
      {online && <NetStrips c={c} />}
      {d.bid ? <DiceBidTop s={s} c={c} seat={t.orderSeat} ordering={t.ordering} />
        : d.buying ? <DiceBuyTop s={s} c={c} me={d.me} opening={d.opening} mine={d.mine} now={d.now} night={d.night ? (c.night ? c.nightSlide : null) : undefined} /> : t.dice ? <DiceSellTop s={s} c={c} /> : <StreetRows s={s} c={c} />}
      <div class={`centre ${mid ? 'covered' : ''}`} ref={sheet.centre}>
        {/* Dice Market 2.0: from the Offer step to the end of the rush the customers' board lies here */}
        {d.bid ? <DiceBidBoard s={s} c={c} seat={t.orderSeat} ordering={t.ordering} /> : t.dice ? <DiceDay s={s} c={c} portrait={portrait} /> : market(s, c, t, d.opening)}
        {/* where the picture of a panel that has just left slides off (sheet.ts) */}
        <div class="tk-sheet" ref={sheet.host} aria-hidden="true" />
        {mid}
      </div>
      {/* The stalls: in buying order while they buy (you among them), your rivals the rest of the day (PLAN-085). PLAN-128
          (the owner): under the Wholesale Market, above your shelf, in the page's order as on the screen. */}
      {/* PLAN-146, Dice Market: no stalls' row from the morning to the end of the rush. Under the market: who buys first
          while the lorry unloads, then one line of what the rivals bought. The stalls are a sheet from the top bar.
          From the Offer step to the end of the rush the board (DiceDay) holds your rack and the main button too. */}
      {/* PLAN-164: at night and in the morning the bar keeps its room, empty (today's order is set as buying starts) */}
      {d.buying && (s.phase === 'buy' || s.phase === 'morning' || d.night) && (
        <div class={`dz-mid ${s.phase === 'buy' ? '' : 'hold'}`}>
          {/* PLAN-159: the turn bar (the same bar as in the Offer step) directly above your rack, from the lorry on (no stall lit while it unloads) */}
          {/* PLAN-186 (the owner's UX mockups): on your own turn, a hint under the market */}
          {d.mine && s.phase === 'buy' && (() => { const h = buyHint(s, viewer); return <div class={`sl-hint dz-hint-box ${h.tone}`} role="status">{h.text}</div>; })()}
          {t.rivals.length > 0 && <TurnBar s={s} viewer={viewer} step="buy" now={d.opening ? -1 : d.now} shared={c.shared} />}
        </div>
      )}
      {d.on && peek && <DicePeek s={s} viewer={viewer} boards={t.boards} open={t.openRival} off={c.offline.map((x) => x.seat)}
        onOpen={(p) => c.setRival(t.openRival === p ? null : p)} onCloseRival={() => c.setRival(null)} onClose={() => { c.setRival(null); setPeek(false); }} />}
      {t.rivals.length > 0 && !d.noRow && <Stalls s={s} viewer={viewer} boards={t.boards} open={t.openRival} off={c.offline.map((x) => x.seat)}
        onOpen={(p) => c.setRival(t.openRival === p ? null : p)} onClose={() => c.setRival(null)}
        mute={online ? (p) => (s.players[p]?.kind === 'human' && reactionsOn() ? { on: rx.mutes.muted(p, s.players[p].name), toggle: () => rx.mutes.toggle(p, s.players[p].name) } : null) : undefined} />}
      {!d.noRack && <MyStall s={s} p={viewer} night={c.night ? c.nightSlide : undefined} onCard={c.activeHuman ? c.playCard : undefined} flashCards={c.freeFruit !== null} hidden={t.together} />}
      {/* PLAN-112: the reaction button sits on your shelf's top corner. Not while stocking and pricing (phase 'stall'),
          where it stood over the last row's + button (PLAN-113), and not while a sheet with its own buttons lies over
          the shelf (the standing order's bid, a tie, the evening's choices; PLAN-116, REP-133 B-02). */}
      {online && s.phase !== 'stall' && !t.orderUp && !t.tying && !t.evSheet && <ReactButton class="rx-game" onOpen={() => rx.setReacting(true)} />}
      {/* While stocking, bidding for a standing order or deciding the evening, the panel's own buttons (.pp-lock) take
          the action bar's place; while the round table is up, its own foot does. */}
      {t.bar && <ActionBar c={c} pl={s.players[c.active]} limit={t.limit} picker={t.picker} online={!!online} />}
      {/* The round table, from the moment this stall opens to the end of the rush: a stage over the table from under the
          customer row down, under the flying fruit. It stays a moment after it is done, to slide off, so it is drawn
          here all the time and decides for itself. */}
      {!diceOn(s.config) && <RushTable s={s} a={show} viewer={viewer} shared={!online && c.humans.length > 1} c={c} online={!!online} from={crateFrom.current} />}
      <div class="fx-layer" ref={c.layerRef} />
      {c.banner && <div class="phase-banner" key={c.banner} aria-hidden="true"><span>{c.banner}</span></div>}
      {c.toast && <div class="toast">{c.toast}</div>}
      <Popovers c={c} coach={t.coach} onExit={onExit} onWear={online ? (l) => online.wear(l) : undefined} room={online?.code} />
      {rx.reactions}
      {first.popup}
    </div>
  );
}

/** The Wholesale Market. The farmer's lorry parks at the market's sign from the morning delivery until buying ends. */
function market(s: GameState, c: GameController, t: Layout, opening: boolean) {
  const { busy, viewer } = c;
  return (
    <Market s={s} p={viewer} free={c.freeFruit !== null && c.activeHuman && !c.handoffDue} lorry={t.lorryHere} mover={busy ? c.mover : null} opening={opening} night={diceOn(s.config) && (c.night || s.phase === 'evening') ? (c.night ? c.nightSlide : null) : undefined}
      note={s.phase === 'evening' && c.activeHuman && !t.eveningChoices && !c.night ? eveningNote(s, t.evP) : undefined}
      onPick={s.phase === 'buy' && c.activeHuman && !c.handoffDue && (!busy || c.ownBeat) ? c.pickMarket : undefined}
      canPick={(f, pos) => c.freeFruit !== null || !canBuy(s, c.active, f, pos)}
      why={s.phase === 'buy' && !c.handoffDue && s.players[viewer]?.kind === 'human' ? (f, pos) => canBuy(s, viewer, f, pos) : undefined}
      onPulse={() => c.setPulseInfo(!c.pulseInfo)} />
  );
}

/** PLAN-146: what the Dice Market's own screens need to know of the moment (all false in a standard game). */
interface DiceNow {
  /** A Dice Market is on the table. */
  on: boolean;
  /** PLAN-149: the standing order's bid is on the table (a board of its own: no market, stalls' row or rack). */
  bid: boolean;
  /** Its buying side is on screen: the morning, the lorry, the stalls' purchases, and (PLAN-164) the night before the
   *  morning, which lies on the same screen. */
  buying: boolean;
  /** PLAN-164 (the owner): the night, on the buying screen: the market closes and its leftover dice are cleared. */
  night: boolean;
  /** The lorry is still unloading, or the First token is on its way: the market is shut. */
  opening: boolean;
  /** The stall on this phone may buy now. */
  mine: boolean;
  /** The stall buying, as the table shows it (one whose dice are still travelling counts as buying). */
  now: number | null;
  /** The stall whose rack the customers' cards speak of (null: nobody's). */
  me: number | null;
  /** No stalls' row on the table (they are a sheet from the top bar), and no rack (the selling steps, where the board
   *  has your rack in its own dock). PLAN-162 (the owner): your rack shows while the lorry unloads too, so the screen
   *  does not change size as the market opens. */
  noRow: boolean; noRack: boolean;
}
function diceNow(s: GameState, c: GameController, t: Layout): DiceNow {
  const on = diceOn(s.config);
  // PLAN-149: the bid, from the first stall's to the bids turned over (the game is at buying by then)
  const bid = on && !c.night && t.orderUp;
  // PLAN-164 (the owner, 2026-12-16): "this market should flow naturally to the wholesale markets players see during
  // the buying day": the night lies on the buying screen, so the screen stays still from dusk to the last purchase
  // PLAN-166 (the owner): "dont show the rival stalls thingy after pressing continue to next evening and before the new
  // event and lorry cards are drawn": the evening lies on the same screen as the night (no stalls' row)
  const night = on && (c.night || s.phase === 'evening');
  const buying = on && !bid && (night || s.phase === 'morning' || s.phase === 'order' || s.phase === 'buy');
  // the selling steps and the bid: the board draws the customers, your rack and the main button itself
  if (!buying) return { on, bid, buying, night: false, opening: false, mine: false, now: null, me: null, noRow: on && (t.dice || bid), noRack: on && (t.dice || bid) };
  if (night) return { on, bid, buying, night, opening: false, mine: false, now: null, me: null, noRow: true, noRack: false };
  const buy = s.phase === 'buy';
  const opening = buy && (tokenOnItsWay() || (c.busy && !!lorryDue(s, shownMarket(s.market))));
  const rivalBeat = c.busy && buy && c.mover !== null && !c.ownBeat;
  const mine = buy && !opening && c.activeHuman && !c.handoffDue && !rivalBeat && (!c.busy || c.ownBeat);
  const now = buy ? (c.busy ? c.mover : null) ?? heldBuyer() ?? s.order[s.turn] ?? null : null;
  const person = s.players[c.viewer]?.kind === 'human' && !t.together && !c.handoffDue;
  return { on, bid, buying, night: false, opening, mine, now, me: person ? c.viewer : null, noRow: true, noRack: false };
}

/** The table's classes: the phase, the first-game tip's room, the round table, the night, the last days. */
function tableClass(s: GameState, t: Layout, night: boolean, bid = false): string {
  // PLAN-142: a Dice Market's table shares a phone's height its own way (dice.css: the market keeps a least height)
  return `game gx tkt ${diceOn(s.config) ? `dice-table ${s.players.length > 4 ? 'dice-many' : ''} ${t.dice || bid ? 'dd-on' : ''} ${bid ? 'dd-bid' : ''}` : ''} ph-${s.phase} ${t.coach && (s.phase === 'stall' || s.phase === 'bid' || t.dice) ? 'coach-row' : ''} ${t.tableOn ? 'table-up' : ''}${night ? 'is-night' : ''} ${s.config.days - s.day < 3 ? 'finale' : ''} ${s.day === s.config.days ? 'final-day' : ''}`;
}

/** The middle of the table: the Wholesale Market, with the card or decision of the moment on top of it (the morning
 *  brief, stocking, the takings, the standing order's bid, the evening; layoutOf decides which). Today's customers
 *  above it and your shelf below it stay in view on a phone (the owner-approved "Phone A" layout). */
function middle(t: Layout, s: GameState, c: GameController, online: boolean) {
  const { viewer, act } = c;
  switch (t.middle) {
    // The night, shown: every piece slides one box older (PLAN-071).
    // PLAN-164: a Dice Market's night has no panel of its own: it plays on the buying screen's market (diceBuy.tsx)
    case 'night': return diceOn(s.config) ? null : <NightShift key={`ns-${s.day}`} s={s} viewer={viewer} slide={c.nightSlide} />;
    case 'trait': return <TraitPick s={s} p={t.picker} onPick={(x) => { fx.card(); act({ kind: 'trait', trait: x }, t.picker); }} />;
    case 'morning': return diceOn(s.config) ? null : <MorningCard s={s} viewer={viewer} lost={c.lastNight} juice={c.lastJuice} table shared={!online && c.humans.length > 1} />;
    // Offline the computer stalls decide first, so the sheet is up before the person's own turn: it must not say
    // "Bid in" then (PLAN-081). Online a waiting stall has always sent its choice (the room holds it until everyone has).
    case 'order': return <OrderPanel key={`or-${s.day}-${t.orderSeat}`} s={s} p={t.orderSeat} waiting={!t.ordering} canChange={online} shown={c.orderShow}
      decided={online || (s.standing?.bids[viewer] ?? null) !== null} onBid={(price) => { if (t.ordering || online) { fx.card(); act({ kind: 'order', price }); } }} />;
    // Stocking and the takings: one element, kept while its contents change, so the lanes never show between them
    // (sheet.ts slides a panel only when it is replaced).
    case 'day': return <DaySheet key={`day-${s.day}-${viewer}`} s={s} viewer={viewer} c={c} online={online} tip={!!t.coach} />;
    // PLAN-186 (the owner's UX mockups): a Dice Market's evening is a page of its own (diceEvening.tsx)
    case 'evening': return diceOn(s.config) ? <DiceEveningSheet key={`ev-${s.day}-${t.evP}`} s={s} p={t.evP} onUpgrade={(u, fruit) => act({ kind: 'upgrade', upgrade: u, ...(fruit ? { fruit } : {}) })} onCard={c.playCard} onShade={(f) => act({ kind: 'shade', fruit: f })} onKeep={(pick) => { fx.card(); act({ kind: 'keep', pick }); }}
      onDone={() => { fx.tap(); act({ kind: 'endEvening' }); }} />
      : <EveningSheet key={`ev-${s.day}-${t.evP}`} s={s} p={t.evP} onUpgrade={(u, fruit) => act({ kind: 'upgrade', upgrade: u, ...(fruit ? { fruit } : {}) })} onCard={c.playCard} onShade={(f) => act({ kind: 'shade', fruit: f })} onKeep={(pick) => { fx.card(); act({ kind: 'keep', pick }); }}
      onDone={() => { fx.tap(); act({ kind: 'endEvening' }); }} />;
    default: return null;
  }
}

