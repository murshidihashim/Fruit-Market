// PLAN-125 (DEC-133), design B, "the deck": the one-page set-up for a game on this phone (Computer, Pass & Play) and the
// parts the online screens share with it (Online.tsx: the Quick Match set-up and wait, the Private Room, the pick screen).
// - The page: the four fruit lanes, a header (a square back button, the mode's name, a line under it), then the body.
// - The deck: the shopkeeper being chosen, selected, in the middle, the next and previous cards peeking at the sides.
//   Swipe it, use the ‹ › buttons or the arrow keys. The row between the arrows holds the name ("Mblabla · swipe to
//   choose"); a tap on the middle card opens it whole.
// - The table: each other stall as a small card made from the card parts (the label line, the rule, the name, the
//   picture, a coloured band), and the open stalls as dashed cards.
// - A segmented choice (the chosen part ink with yellow words) for the game length and Quick Match's table size, and one
//   big yellow button at the foot.
// The look is the Home's (PLAN-124): ink edges, paper, mustard actions, square corners. Styles: setup.css.
import { useMemo, useRef, useState, type Dispatch, type StateUpdater } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { RIVALS, type TraitId } from '../engine/data';
import { DICE_TRAIT_TEXT, diceCrowdWords, diceMarketDayWords, diceStartWords, diceWinWords } from './diceWords';
import { DICE_RULES, type GameConfig, type Level, type PlayerConfig } from '../engine/game';
import { DICE_CHOICE, DICE_DAYS, diceConfig, type DiceChoice } from '../engine/diceSetup';
import { Face } from './art';
import { CardArt, StallSign } from './cards';
import { CardPop } from './cardZoom';
import { shopFocus, shopScene } from './deckArt';
import { fx } from './fx';
import { LENGTHS, wayLine, wayName, type PlayWay } from './playMenu';
import { BackArrow, FramedFace } from './stampCard';
import { myAvatar, saveAvatar } from './looks';
import { fitName, loadName, saveName } from './store';
import type { LookSet } from '../net/looks';
import { NAME_MAX } from '../net/protocol';
import { useTableEntry } from './tabletop/entryLoader';
import { useTabletop } from './tabletop/preference';
import './setup.css';
import { InspectSample, keeperSample } from './portrait/Entry';
import { printCard } from './tabletop/printIndex';

const N = RIVALS.length;
const keeperName = (avatar: string) => RIVALS.find((r) => r.avatar === avatar)?.name ?? 'Shopkeeper';
const cx = (...parts: (string | false | undefined | null)[]) => parts.filter(Boolean).join(' ');

/** The four fruit lanes across the top of the page, in the game's order and colours. */
function Lanes() {
  return <div class="sb-lanes" aria-hidden="true"><i class="ln-grape" /><i class="ln-watermelon" /><i class="ln-mango" /><i class="ln-apple" /></div>;
}

/** A design B page: the lanes, the header and the body. `foot` stays at the foot of the page (the big button); `after`
 *  comes under it, for what can wait below the buttons. */
export function SbPage({ title, sub, onBack, backLabel = 'Back', right, foot, after, class: cls, children }: {
  title: string; sub?: string; onBack: () => void; backLabel?: string; right?: ComponentChildren; foot?: ComponentChildren; after?: ComponentChildren; class?: string;
  children: ComponentChildren;
}) {
  return (
    <div class={cx('page', 'sb', cls)}>
      <Lanes />
      <header class="sb-hd">
        <button type="button" class="sb-back" aria-label={backLabel} onClick={onBack}><BackArrow /></button>
        <div class="sb-tt"><h1>{title}</h1>{sub && <small>{sub}</small>}</div>
        {right}
      </header>
      <main class="sb-main">
        {children}
        {foot && <div class="sb-foot">{foot}</div>}
        {after && <div class="sb-after">{after}</div>}
      </main>
    </div>
  );
}

/** A small spaced label over a part of the page ("The table"). */
export const SbLabel = ({ children, right }: { children: ComponentChildren; right?: ComponentChildren }) => (
  <div class="sb-lb"><span>{children}</span>{right}</div>
);

/** A segmented choice: the chosen part is ink with yellow words. */
export function Seg<T extends string | number>({ label, items, value, onPick, disabled }: {
  label: string; items: { v: T; word: string; small?: string }[]; value: T; onPick: (v: T) => void; disabled?: boolean;
}) {
  return (
    <div class="sb-seg" role="group" aria-label={label}>
      {items.map((it) => (
        <button type="button" class={it.v === value ? 'on' : ''} aria-pressed={it.v === value} disabled={disabled}
          onClick={() => { if (it.v !== value) { fx.tap(); onPick(it.v); } }}>
          {it.word}{it.small && <small>{it.small}</small>}
        </button>
      ))}
    </div>
  );
}

/** The game length, as a segmented choice. */
export function LengthSeg({ days, onDays, disabled }: { days: number; onDays: (d: 8 | 10 | 14) => void; disabled?: boolean }) {
  return (
    <section class="sb-sec">
      <SbLabel>Game length</SbLabel>
      <Seg label="Game length" items={LENGTHS.map((l) => ({ v: l.days, word: l.word, small: `${l.days} days` }))} value={days as 8 | 10 | 14} onPick={onDays} disabled={disabled} />
    </section>
  );
}

/** The big yellow button at the foot of a page. */
export function SbGo({ onClick, disabled, class: cls, a, children }: { onClick: () => void; disabled?: boolean; class?: string; a?: string; children: ComponentChildren }) {
  return <button type="button" class={cx('sb-go', cls)} data-a={a} disabled={disabled} onClick={onClick}>{children}</button>;
}

/**
 * The deck of shopkeeper cards. `value` is the card in the middle. `taken` maps a shopkeeper to the name of the stall
 * that has it (its card says "Taken by …", and the arrows pass over it). `chosen` (the online pick screen, where looking
 * does not take): the card this player has, marked instead of the middle one. `fixed`: the choice is final, the deck
 * stays put. `name`: the row between the arrows; with `onName` the name can be typed there.
 */
export function Deck({ value, taken = {}, chosen, fixed, onPick, name, onName, nameLabel = 'Your name', who = 'your', dice, tag }: {
  /** Dice Market is the game chosen: a perk says what it does in that game (diceWords.ts). */
  dice?: boolean;
  /** PLAN-161 (the owner's mockup 2): a yellow tag ("Select a shopkeeper") over a yellow-framed card; the name is then
   *  typed in a box between the two arrows. */
  tag?: string;
  value: string; taken?: Record<string, string>; chosen?: string; fixed?: boolean; onPick: (avatar: string) => void;
  name: string; onName?: (n: string) => void; nameLabel?: string; who?: string;
}) {
  const at = Math.max(0, RIVALS.findIndex((r) => r.avatar === value));
  const perkText = dice ? (id: TraitId) => DICE_TRAIT_TEXT[id] : undefined;
  const [dx, setDx] = useState(0);
  const [drag, setDrag] = useState(false);
  const x0 = useRef(0);
  const moved = useRef(false);
  const [zoom, setZoom] = useState(false);
  const go = (d: number) => {
    if (fixed) return;
    let k = at;
    for (let n = 0; n < N; n++) { k = (k + d + N) % N; if (!taken[RIVALS[k].avatar]) break; }
    if (k !== at) { fx.tap(); onPick(RIVALS[k].avatar); }
  };
  const end = () => {
    if (!drag) return;
    setDrag(false); setDx(0);
    if (fixed) return;
    if (dx < -40) go(1); else if (dx > 40) go(-1);
  };
  const shown = RIVALS[at];
  const printed = dice && import.meta.env.MODE !== 'single';
  return (
    <section class={cx('sb-deckbox', tag && 'tagged', printed && 'ep-deck')}>
      {tag && <b class="sb-tag" data-a="deck-tag">{tag}</b>}
      <div class="sb-deck" role="group" tabIndex={0} aria-roledescription="deck" aria-label={`Choose ${who} shopkeeper`}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
          else if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
          else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fx.tap(); setZoom(true); }
        }}
        onPointerDown={(e) => { moved.current = false; if (fixed) return; x0.current = e.clientX; setDrag(true); setDx(0); (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); }}
        onPointerMove={(e) => { if (!drag) return; const d = e.clientX - x0.current; if (Math.abs(d) > 8) moved.current = true; setDx(d); }}
        onPointerUp={end} onPointerCancel={end}
        onClick={() => { if (moved.current) return; fx.tap(); setZoom(true); }}>
        {RIVALS.map((r, k) => {
          let o = k - at;
          if (o > N / 2) o -= N;
          if (o < -N / 2) o += N;
          const near = Math.abs(o) <= 1;
          return (
            <div class={cx('sb-dcard', o === 0 && 'on', !near && 'far')} aria-hidden={o !== 0}
              style={{ transform: `translateX(calc(${o * 100}% + ${o * 10}px + ${dx}px)) scale(${o === 0 ? 1 : 0.86})${printed ? ' rotate(' + o * 6 + 'deg)' : ''}`, zIndex: 10 - Math.abs(o), transition: drag ? 'none' : undefined }}>
              {printed ? <>
                {near && <img src={printCard('shopkeeper', r.avatar)} alt={r.name} draggable={false} />}
                {near && taken[r.avatar] && <b class="ep-taken" data-side={o}>{o ? 'Taken' : 'Taken by ' + taken[r.avatar]}</b>}
                {near && chosen === r.avatar && !taken[r.avatar] && <b class="ep-taken" data-side={o}>{o ? 'Yours' : 'Your choice'}</b>}
              </> : <StallSign avatar={r.avatar} selected={chosen === undefined ? o === 0 && !taken[r.avatar] : r.avatar === chosen} takenBy={taken[r.avatar]} eager={near} perkText={perkText} printed={dice} />}
            </div>
          );
        })}
        <span class="sb-sr" aria-live="polite">{`${shown.name}${taken[shown.avatar] ? `, taken by ${taken[shown.avatar]}` : ''}`}</span>
      </div>
      {tag && onName ? (
        // PLAN-161 (owner): the name box sits between the two arrows, in line with them
        <div class="sb-nav">
          {!fixed && <button type="button" class="sb-arrow" aria-label="Previous shopkeeper" onClick={() => go(-1)}>‹</button>}
          <input class="sb-name box" aria-label={nameLabel} value={name} maxLength={NAME_MAX} placeholder="Your name" autocomplete="off" spellcheck={false}
            onInput={(e) => onName(fitName((e.target as HTMLInputElement).value))} />
          {!fixed && <button type="button" class="sb-arrow" aria-label="Next shopkeeper" onClick={() => go(1)}>›</button>}
        </div>
      ) : (
        <div class="sb-nav">
          {!fixed && <button type="button" class="sb-arrow" aria-label="Previous shopkeeper" onClick={() => go(-1)}>‹</button>}
          <div class={cx('sb-nm', !onName && 'wrap')}>
            {onName
              ? <input class="sb-name" aria-label={nameLabel} value={name} maxLength={NAME_MAX} placeholder="Your name" autocomplete="off" spellcheck={false}
                  style={{ width: `${Math.max(5, Math.min(16, (name || 'Your name').length + 2))}ch` }}
                  onInput={(e) => onName(fitName((e.target as HTMLInputElement).value))} />
              : <b>{name}</b>}
            <span>{fixed ? '\u00a0· chosen' : '\u00a0· swipe to choose'}</span>
          </div>
          {!fixed && <button type="button" class="sb-arrow" aria-label="Next shopkeeper" onClick={() => go(1)}>›</button>}
        </div>
      )}
      {zoom && (printed ? <InspectSample card={keeperSample(shown.name, shown.avatar)} close={() => setZoom(false)} back="Back to setup" /> :
        <CardPop title={shown.name} wide onClose={() => setZoom(false)}>
          <StallSign avatar={shown.avatar} takenBy={taken[shown.avatar]} eager perkText={perkText} printed={dice} />
        </CardPop>
      )}
    </section>
  );
}

/** REP-140 B-17: a card's name longer than this many letters is set a step smaller (it may also wrap to two lines). */
const LONG_TITLE = 9;

/** A band colour on a small card: y yellow (a level, you), b blue (a person), k ink. */
export type Band = 'y' | 'b' | 'k';

/**
 * A stall at the table as a small card, made from the card parts: the label line ("Shopkeeper", "Seat 3"), the rule, the
 * name, the picture (the shopkeeper's stall, or a plain face before one is chosen) and a coloured band with a small word
 * and a big one ("Level · Normal", "Person · Aisyah"). With `onClick` the card is a button; `onRemove` adds a small ×.
 */
export function SeatCard({ top, title, avatar, face, look, band, small, big, label, onClick, pressed, selected, onRemove, removeLabel, class: cls, seat }: {
  top: string; title: string; avatar?: string; face?: string; look?: LookSet; band: Band; small: string; big: string; label?: string;
  onClick?: () => void; pressed?: boolean; selected?: boolean; onRemove?: () => void; removeLabel?: string; class?: string; seat?: number;
}) {
  const art = avatar ? shopScene(avatar) : null;
  const body = (
    <>
      <span class="sb-ctop">{top}</span>
      <i class="sb-crule" />
      <b class={cx('sb-cttl', title.length > LONG_TITLE && 'long')}>{title}</b>
      <span class="sb-cpic">
        {art && avatar ? <CardArt src={art} alt="" w={600} h={400} focus={shopFocus(avatar)} eager />
          : <span class="sb-cface"><PlainFace who={face ?? ''} look={look} /></span>}
      </span>
      <span class={`sb-cband b-${band}`}><small>{small}</small><b>{big}</b></span>
    </>
  );
  return (
    <div class={cx('sb-card', selected && 'on', cls)} data-seat={seat}>
      {onClick
        ? <button type="button" class="sb-cin" aria-label={label} aria-pressed={pressed} onClick={onClick}>{body}</button>
        : <div class="sb-cin" role={label ? 'img' : undefined} aria-label={label}>{body}</div>}
      {onRemove && <button type="button" class="sb-x" aria-label={removeLabel ?? `Remove ${title}`} onClick={(e) => { e.stopPropagation(); fx.tap(); onRemove(); }}>×</button>}
    </div>
  );
}

/** An open stall: a dashed card with a big mark ("?", "+", "Open") and a line under it. Its children are buttons. */
export function OpenCard({ top, big, small, onClick, label, children, class: cls }: {
  top: string; big: string; small: string; onClick?: () => void; label?: string; children?: ComponentChildren; class?: string;
}) {
  const body = <><span class="sb-ctop">{top}</span><i class="sb-crule" /><span class="sb-obig">{big}</span><small class="sb-osm">{small}</small></>;
  return (
    <div class={cx('sb-card', 'open', cls)}>
      {onClick ? <button type="button" class="sb-cin" aria-label={label} onClick={onClick}>{body}</button> : <div class="sb-cin">{body}{children}</div>}
    </div>
  );
}

/** The row of small cards: at least `min` columns (4), so the cards keep their size whatever the count. `wrap`: three
 *  to a row, on as many rows as it takes (the room's six seats); `wrapOver`: wrap once there are more cards than that. */
export function TableRow({ count, children, wrap, min = 4, wrapOver }: { count: number; children: ComponentChildren; wrap?: boolean; min?: number; wrapOver?: number }) {
  const w = wrap || (wrapOver !== undefined && count > wrapOver);
  const n = w ? 3 : Math.max(min, count);
  // REP-140 B-17: five or more cards in a row: on the narrowest phones their names are set a step smaller (setup.css)
  // PLAN-161: six cards in one row (you and five computers): the band keeps only its big word, the × steps aside
  return <div class={cx('sb-row', w && 'wrap', n >= 5 && 'crowded', n >= 6 && 'packed')} style={{ '--n': n }}>{children}</div>;
}

// ---------------------------------------------------------------------------------------------------------------------
// The set-up for a game on this phone: Computer and Pass & Play.

export interface Seat { kind: 'human' | 'ai'; level: Level; name: string; avatar?: string }
/** Rival stalls: up to 5, so 6 stalls with you (rules 11). */
export const MAX_RIVALS = 5;
export const LEVEL_WORD: Record<Level, string> = { easy: 'Easy', normal: 'Normal', hard: 'Hard' };
const NEXT_LEVEL: Record<Level, Level> = { easy: 'normal', normal: 'hard', hard: 'easy' };

/**
 * The shopkeepers at the table: you and each person on this phone have a different one (a person who has not chosen
 * gets the first free one); the computers take shopkeepers from those left, in `order` (shuffled once per visit, so
 * the cards on screen are the shopkeepers the game is played with).
 */
export function seatShopkeepers(mine: string, seats: { kind: 'human' | 'ai'; avatar?: string }[], order: string[]): string[] {
  const used = new Set<string>([mine]);
  const out: string[] = seats.map(() => '');
  seats.forEach((st, i) => {
    if (st.kind !== 'human') return;
    const a = st.avatar && RIVALS.some((r) => r.avatar === st.avatar) && !used.has(st.avatar) ? st.avatar : RIVALS.find((r) => !used.has(r.avatar))?.avatar ?? '';
    out[i] = a;
    used.add(a);
  });
  const pool = order.filter((a) => !used.has(a));
  seats.forEach((st, i) => { if (st.kind === 'ai') out[i] = pool.shift() ?? ''; });
  return out;
}

/** "4 stalls" for the table's label. */
export const stallsWord = (n: number) => `${n} stalls`;

/**
 * The game a local set-up starts: you first, then each stall at the table (a person with their shopkeeper and name, a
 * computer as its rival with its level). The full game, always (owner, PLAN-063): event cards, stall upgrades, unripe
 * fruit and Market Days on; the beginner and expert playtest options (PLAN-015: basic game, fixed prices, price drift)
 * off. Pure, so it can be unit tested (REP-140 A-02).
 */
export function localGame(me: { name: string; avatar: string }, seats: Seat[], keepers: string[], names: string[], days: number, seed: number, dice?: DiceChoice): GameConfig {
  const players: PlayerConfig[] = [
    { name: me.name, kind: 'human', avatar: me.avatar },
    ...seats.map((st, i): PlayerConfig => {
      if (st.kind === 'human') return { name: names[i], kind: 'human', avatar: keepers[i] };
      const r = RIVALS.find((x) => x.avatar === keepers[i]) ?? RIVALS[0];
      return { name: r.name, kind: 'ai', level: st.level, avatar: r.avatar, quip: r.quip };
    }),
  ];
  // PLAN-137: the Dice Market is always DICE_DAYS long; perks with favour cards, and upgrades, are two of its switches
  // (all off: the plain game the box calls Classic). PLAN-149: Market Days with their standing orders are the third,
  // and the set-up page opens with all three on (DICE_CHOICE). (A choice given without the third switch has none.)
  if (dice) return diceConfig(players, seed, dice);
  return { players, days, unripe: true, upgrades: true, events: true, marketDays: true, core: false, street: false, pulse: false, seed };
}

/** PLAN-137, PLAN-149: the Dice Market's length and switches (src/engine/diceSetup.ts, shared with the room server). */
export { DICE_CHOICE, DICE_DAYS, type DiceChoice };
/** PLAN-137: what the set-up page says under the Dice Market choice. */
export const DICE_LINES = [
  'Each fruit is a gemstone die on your rack. Its number is the days it has left; every night it drops by one. Rivals see how many dice you hold, not which.',
  `Win with the most cash. Buy clockwise. The first buyer rotates daily. Win a filled card to draw a Favour through Day 6. Hold one and play it before buying. ${diceWinWords()} ${diceCrowdWords()}`,
  DICE_RULES.offerTurns === 'once'
    ? 'Offer: one turn each, the last buyer first. Place every die you want to offer on customers\' cards, then tap Done. Everyone sees a die once it is placed.'
    : 'Offer: in buying order, each stall places one die on a customer\'s card, or passes for the day. A placed die stays where it is, and from then on everyone sees it.',
  'Price: in secret, set one price for each fruit you offered, the same for every customer. A die priced above a card\'s own price is not sold to that customer. All prices are turned over together.',
  DICE_RULES.selling === 'pooled'
    ? `Rush: each customer buys from every stall, ${DICE_RULES.pooledOrder === 'price' ? 'the dice at the lowest price first, then the freshest, then Offer order' : 'the freshest dice first, then the lowest price'}; each die pays its own stall. The stall that sold the most dice to a filled card keeps it. A part order pays cash only.`
    : 'Rush: each customer buys from one stall: the most dice, then the lowest total, then the fresher dice. A part order pays cash only. Dice that lose go back to their rack.',
  // PLAN-148: nothing stays at the market overnight (unless the mode keeps the older rule).
  `${DICE_RULES.marketCarry ? 'Fruit nobody buys stays at the market, a day older and cheaper.' : 'A Lorry Breakdown brings back unsold market fruit one step older.'} 7 days. ${diceStartWords()} From Day 2 a stall under $${DICE_RULES.topUp} is topped up to it.`,
  // PLAN-149: what the third switch adds.
  diceMarketDayWords(),
];
/** The lines the page shows as its switches stand: with Market Days switched off, their line gives way to one that
 *  says the game has none (it would otherwise describe a rule the game about to start does not play). */
export const DICE_NO_MARKET_DAYS = 'Market Days are off: no standing orders in this game.';
export function diceLines(marketDays: boolean): string[] {
  return marketDays ? DICE_LINES : [...DICE_LINES.filter((l) => l !== diceMarketDayWords()), DICE_NO_MARKET_DAYS];
}

/**
 * PLAN-125: the set-up for a game on this phone, on one page. `mode` 'computer' starts with three computers; 'phone'
 * (Pass & Play) with a second person. `days` is the length chosen last.
 */
export function LocalSetup({ mode, days: days0 = 10, edition, onBack, onStart }: { mode: Extract<PlayWay, 'computer' | 'phone'>; days?: number; edition?: 'dice' | 'classic'; onBack: () => void; onStart: (c: GameConfig, days: number) => void }) {
  const phone = mode === 'phone';
  const tabletop = useTabletop() && edition === 'dice';
  const entry = useTableEntry(tabletop);
  const portrait = !tabletop && edition === 'dice' && import.meta.env.MODE !== 'single';
  const [name, setName] = useState(() => fitName(loadName()));
  const [myChar, setMyChar] = useState<string>(myAvatar);
  const [seats, setSeats] = useState<Seat[]>(() => phone
    ? [{ kind: 'human', level: 'normal', name: 'Player 2' }]
    : [{ kind: 'ai', level: 'easy', name: '' }, { kind: 'ai', level: 'normal', name: '' }, { kind: 'ai', level: 'normal', name: '' }]);
  const [days, setDays] = useState(days0);
  // PLAN-137: which rules the game is played by (Standard or the Dice Market) and the Dice Market's two switches.
  // PLAN-154: the edition the page was opened from fixes the rules (the Dice Market's home starts Dice Market games, the
  // Classic edition's its own), and the page then shows no choice between them.
  const [rules, setRules] = useState<'standard' | 'dice'>(edition === 'dice' ? 'dice' : 'standard');
  // PLAN-155 (owner): no switches; every Dice Market game is the full game (perks and favour cards, upgrades, Market
  // Days), as DICE_CHOICE has it.
  // Whose shopkeeper and name the deck shows: you (null), or a person's seat on this phone.
  const [active, setActive] = useState<number | null>(null);
  const order = useMemo(() => RIVALS.map((r) => r.avatar).sort(() => Math.random() - 0.5), []);
  const keepers = seatShopkeepers(myChar, seats, order);
  const people = seats.filter((s) => s.kind === 'human').length;
  const seatName = (i: number) => seats[i].name.trim() || `Player ${i + 2}`;
  // S8 (PLAN-110): with people on this phone a blank name is "Player 1", as theirs are "Player 2" and on. Alone, "You".
  const myName = () => name.trim() || (people > 0 ? 'Player 1' : 'You');
  const setSeat = (i: number, patch: Partial<Seat>) => setSeats((ss) => ss.map((x, k) => (k === i ? { ...x, ...patch } : x)));

  // The deck shows the shopkeeper of whoever is chosen; the cards the other people have are taken.
  const editing = active !== null && seats[active]?.kind === 'human' ? active : null;
  const deckValue = editing === null ? myChar : keepers[editing];
  const taken: Record<string, string> = {};
  if (editing !== null) taken[myChar] = myName();
  seats.forEach((st, i) => { if (st.kind === 'human' && i !== editing) taken[keepers[i]] = seatName(i); });

  const begin = () => {
    saveName(name.trim());
    // PLAN-113: the shopkeeper you play is the one Home shows at your stall (the one the online screens keep too).
    saveAvatar(myChar);
    onStart(localGame({ name: myName(), avatar: myChar }, seats, keepers, seats.map((_, i) => seatName(i)), days, (Math.random() * 2 ** 31) >>> 0, rules === 'dice' ? DICE_CHOICE : undefined), days);
  };

  const deck = {
    value: deckValue, taken, name: editing === null ? name : seats[editing].name,
    nameLabel: editing === null ? 'Your name' : `Name for stall ${editing + 2}`,
    onPick: (a: string) => editing === null ? setMyChar(a) : setSeat(editing, { avatar: a }),
    onName: (v: string) => editing === null ? setName(v) : setSeat(editing, { name: v }),
  };
  const table = (
    <LocalTable portrait={portrait} phone={phone} seats={seats} keepers={keepers} editing={editing} seatName={seatName} setSeats={setSeats} setSeat={setSeat} setActive={setActive}
      mine={{ avatar: myChar, name: myName() }} />
  );
  if (tabletop) return entry
    ? <entry.Setup {...deck} phone={phone} count={seats.length + 1} onBack={onBack} onStart={() => { fx.card(); begin(); }}>{table}</entry.Setup>
    : <div role="status">Opening Fruit Market…</div>;

  return (
    // PLAN-161 (owner): no "On this phone" under Computer; no table label; your stall leads the table row
    <SbPage title={portrait && !phone ? 'Play vs computers' : wayName(mode)} sub={phone && !portrait ? wayLine(mode) : undefined}
      onBack={onBack} class={cx('sb-local', 'sb-' + mode, portrait && 'fm-portrait ep-setup')}
      foot={<SbGo a="start" onClick={() => { fx.card(); begin(); }}>Start game{portrait ? <span aria-hidden="true">▸</span> : rules === 'dice' && <small class="sb-go-sub">{`${seats.length} stalls · ${days} days · most cash wins`}</small>}</SbGo>}>
      <Deck {...deck} who={editing === null ? 'your' : `${seatName(editing)}'s`} dice={rules === 'dice'}
        tag="Select a shopkeeper" />
      <section class="sb-sec" aria-label={`The table, ${stallsWord(seats.length + 1)}`}>
        {portrait && <SbLabel>{stallsWord(seats.length + 1)} / {phone ? 'Edit player ' + ((editing ?? -1) + 2) : 'Tap a level to change it'}</SbLabel>}
        {!portrait && editing !== null && <SbLabel right={<button type="button" class="sb-link" onClick={() => { fx.tap(); setActive(null); }}>Back to you</button>}>{`Stall ${editing + 2}`}</SbLabel>}
        {table}
        {portrait && <p class="ep-length">{DICE_DAYS} days · Most cash wins</p>}
        {phone && !portrait && <p class="sb-note">{people ? 'Tap a person to set their name and shopkeeper.' : 'Add a person to pass the phone round.'}</p>}
      </section>
      {!edition && <section class="sb-sec sb-rules">
        <SbLabel>Rules</SbLabel>
        <Seg label="Rules" items={[{ v: 'standard' as const, word: 'Standard', small: 'the game as it is' }, { v: 'dice' as const, word: 'Dice Market', small: '7 days · most cash' }]} value={rules} onPick={setRules} />
        {rules === 'dice' && <ul class="sb-dice-how">{diceLines(DICE_CHOICE.marketDays).map((l) => <li>{l}</li>)}</ul>}
      </section>}
      {rules === 'standard' && <LengthSeg days={days} onDays={setDays} />}
    </SbPage>
  );
}

/** The other stalls at a local table: a computer (tap for another level) or a person (tap to choose their name and
 *  shopkeeper), each with a remove button, then the open stall to add one at. */
function LocalTable({ portrait, phone, seats, keepers, editing, seatName, setSeats, setSeat, setActive, mine }: {
  portrait: boolean; phone: boolean; seats: Seat[]; keepers: string[]; editing: number | null; seatName: (i: number) => string; mine: { avatar: string; name: string };
  setSeats: Dispatch<StateUpdater<Seat[]>>; setSeat: (i: number, patch: Partial<Seat>) => void; setActive: Dispatch<StateUpdater<number | null>>;
}) {
  const renumber = (ss: Seat[]) => ss.map((x, k) => (x.kind === 'human' && (!x.name || /^Player \d+$/.test(x.name)) ? { ...x, name: `Player ${k + 2}` } : x));
  const add = (kind: 'human' | 'ai') => {
    if (seats.length >= MAX_RIVALS) return;
    fx.tap();
    setSeats((ss) => renumber([...ss, { kind, level: 'normal', name: '' }]));
  };
  const remove = (i: number) => {
    if (seats.length <= 1) return;
    setSeats((ss) => renumber(ss.filter((_, k) => k !== i)));
    setActive((a) => (a === null || a === i ? null : a > i ? a - 1 : a));
  };
  const open = seats.length < MAX_RIVALS;
  const stall = seats.length + 2;
  return (
    <TableRow count={seats.length + 1 + (open && !portrait ? 1 : 0)}>
      {/* PLAN-161: your own stall first, Stall 1, in the yellow of the big card's tag */}
      <SeatCard top="Stall 1" title={portrait ? (phone ? mine.name : 'You') : keeperName(mine.avatar)} avatar={mine.avatar} band="y" small="You" big={portrait ? keeperName(mine.avatar) : mine.name} class="mine" selected={editing === null}
        label={`Stall 1: you, ${mine.name}, ${keeperName(mine.avatar)}${phone ? '. Choose your name and shopkeeper' : ''}`}
        onClick={phone ? () => { fx.tap(); setActive(null); } : undefined} pressed={phone ? editing === null : undefined} />
      {seats.map((st, i) => (st.kind === 'ai'
        ? <SeatCard top={`Stall ${i + 2}`} title={keeperName(keepers[i])} avatar={keepers[i]} band={phone ? 'k' : 'y'} small={phone ? 'Computer' : 'Level'} big={LEVEL_WORD[st.level]}
            label={`Stall ${i + 2}: computer, ${keeperName(keepers[i])}, ${LEVEL_WORD[st.level]}. Tap for another level`}
            onClick={() => { fx.tap(); setSeat(i, { level: NEXT_LEVEL[st.level] }); }}
            onRemove={seats.length > 1 ? () => remove(i) : undefined} removeLabel={`Remove stall ${i + 2}`} />
        : <SeatCard top={`Stall ${i + 2}`} title={portrait ? seatName(i) : keeperName(keepers[i])} avatar={keepers[i]} band="b" small="Person" big={portrait ? keeperName(keepers[i]) : seatName(i)} selected={editing === i} pressed={editing === i}
            label={`Stall ${i + 2}: ${seatName(i)}, ${keeperName(keepers[i])}. Choose their name and shopkeeper`}
            onClick={() => { fx.tap(); setActive(editing === i ? null : i); }}
            onRemove={seats.length > 1 ? () => remove(i) : undefined} removeLabel={`Remove stall ${i + 2}`} />))}
      {open && (phone
        ? (
          <OpenCard top={`Stall ${stall}`} big="+" small="Person or computer" class="pick">
            <span class="sb-two">
              <button type="button" class="sb-add" aria-label={`Add a person at stall ${stall}`} onClick={() => add('human')}>Person</button>
              <button type="button" class="sb-add" aria-label={`Add a computer at stall ${stall}`} onClick={() => add('ai')}>Computer</button>
            </span>
          </OpenCard>
        )
        : <OpenCard top={`Stall ${stall}`} big="+" small="Add a computer" label={`Add a computer at stall ${stall}`} onClick={() => add('ai')} />)}
    </TableRow>
  );
}

export { keeperName };
/** The face picture on a small card before a shopkeeper is chosen (the online room), or a computer's badge. */
function PlainFace({ who, look }: { who: string; look?: LookSet }) {
  return who === 'computer' ? <Face who="computer" size={34} /> : <FramedFace who={who} size={34} look={look} />;
}
