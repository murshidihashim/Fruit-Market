// PLAN-161 (built 15-16 December, branch claude/dice-how-to-play-redesign), brought up to date and into the game by
// PLAN-183 (release 1.62 rules: most cash wins, grape, today's cards, evenings): How to play for the Dice Market.
//   Learn        eight pages with no tab bar (Skip, Back, Next): objective and the day's shape; customers (the classic
//                guide's reveal on the real row and Tomorrow strip); fruits and the lorry; Buy; Offer (the real offer row:
//                tap a die, then a lit card); Rush (who buys, cash and cards, the night); Market Days (the real bid panel); Evenings
//                (upgrades and favour cards in their colours).
//                One example throughout: Zara Zapp and Grandpa Tan on a real Day 1 (diceLearn.ts).
//   Quick ref    the owner's one-page sheet (DiceGuide.tsx, PLAN-154), the page a game's menu opens on.
//   Full rules   every detail in sections that open and close (howtoDice.tsx).
//   Practice     a game against the computers, with the first-game tips turned back on if the player wants them.
// Every example is the engine's (diceLearn.ts; tests/dice-learn.test.ts plays the rush through the engine at every price
// the page allows). The pages read no game in progress, so nothing hidden at the table can show here. Styles: diceLearn.css.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { COLOURS, COLOUR_NAME, FAVOUR_COLOUR, FRUIT, MAX_UPGRADES, RIVALS, UPGRADE_COLOUR, lookOf, prefOf, type FavourId, type FruitId, type UpgradeId } from '../engine/data';
import { DICE_RULES as R, buyCost, cardPrice, freeDice, rowCustomers, fruitPriceMax, legalCustomers, placeDie } from '../engine/game';
import { Face, Fruit } from './art';
import { todaysLorry } from './boardModel';
import { DiceCrates } from './diceBuy';
import { DeckBack, FavourCard, LorryCard, UpgradeCard } from './cards';
import { DiceGuide, startsAt } from './DiceGuide';
import { DiceBid } from './diceOrder';
import { DICE_FAVOUR_BONUS, diceColourWords, diceMarketDays, diceOrderStarWords, diceWinWords } from './diceWords';
import {
  BUY_DICE, LEARN_PAGES, ORDER_BIDS, RACK_START, RUSH_CUSTOMER, RUSH_FRUIT, START_CASH, TAN_STALLS, WALK_CUSTOMER, YOUR_PRICE, afterNight, learnAtPrice,
  KEEP_ORDER, RUSH_ORDER, learnCustomer, learnMarketDay, learnTable, orderPay, playUntil, rackAfter, rushPicks, rushResult, stallsAt, stockOf, type Dice, type RushStall,
} from './diceLearn';
import { PREF_DIE, diceMode, setDiceMode } from './diceMode';
import { CardRow, PosterBack, PosterCard } from './dicePoster';
import { FlipStrip, OfferZone, SELL } from './diceSell';
import { offersOn } from './game/panels/DiceDay';
import { fx } from './fx';
import { Gem, Rack } from './gem';
import { DiceHowTo } from './howtoDice';
import { isReduced } from './motion';
import { Tomorrow, seatColour } from './table';
import { Toggle } from './Toggle';
import { replayDiceTips } from './tutorial';
import './diceLearn.css';

export type LearnTab = 'learn' | 'ref' | 'rules' | 'practice';
const TABS: { id: LearnTab; label: string }[] = [
  { id: 'learn', label: 'Learn' }, { id: 'ref', label: 'Quick ref' }, { id: 'rules', label: 'Full rules' }, { id: 'practice', label: 'Practice' },
];

const avatarOf = (name: string) => RIVALS.find((r) => r.name === name)?.avatar ?? RIVALS[0].avatar;
/** The story's customer by her first name (her card prints her full name). */
const HER = lookOf(RUSH_CUSTOMER).title.split(' ')[0];
const NUM = ['no', 'one', 'two', 'three', 'four', 'five'];
const count = (n: number) => NUM[n] ?? String(n);
const WORD = FRUIT[RUSH_FRUIT].plural.toLowerCase();

/** One page: the headline, the story's first lines, the demonstration with what happens, then the smaller print. */
function Page({ title, cls, lead, show, more }: { title: string; cls: string; lead?: ComponentChildren; show: ComponentChildren; more?: ComponentChildren }) {
  return (
    <section class={`dl-page ${cls}`} aria-label={title}>
      <header class="dl-head"><h2 class="dl-title">{title}</h2>{lead && <div class="dl-lead">{lead}</div>}</header>
      <div class="dl-show">{show}</div>
      {more && <div class="dl-more">{more}</div>}
    </section>
  );
}

/** A stall's face and name, with its colour, as the table marks a stall. */
function Who({ seat, name, size = 28 }: { seat: number; name: string; size?: number }) {
  return (
    <span class="dl-who" style={{ '--seat': seatColour(seat) }}>
      <Face who={seat === 0 ? RIVALS[0].avatar : avatarOf(name)} size={size} /><b>{name}</b>
    </span>
  );
}

/** Dice standing in a row, each its own die. */
function Dice({ dice, size = 30 }: { dice: Dice; size?: number }) {
  return <span class="dl-row">{(Object.keys(dice) as FruitId[]).flatMap((f) => (dice[f] ?? []).map((n) => <Gem f={f} pos={n - 1} size={size} label={`${FRUIT[f].name} showing ${n}`} />))}</span>;
}

// ---------- 1 objective and game flow ----------

/** The seven days, with the Market Days marked (diceMarketDays: Days 3 and 6). */
function Week({ note }: { note?: boolean }) {
  const md = diceMarketDays().map((m) => m.day);
  return (
    <div class="dl-week" role="list" aria-label={`7 days; Market Days on ${md.map((d) => `Day ${d}`).join(' and ')}`}>
      {Array.from({ length: 7 }, (_, k) => k + 1).map((d) => <span role="listitem" class={md.includes(d) ? 'md' : ''}><small>Day</small><b>{d}</b>{note && md.includes(d) && <i>Market Day</i>}</span>)}
    </div>
  );
}

function ObjectivePage() {
  const s = learnTable();
  const a = learnCustomer(s.config, 1, RUSH_CUSTOMER);
  const most = a.wants.reduce((t, w) => t + w.qty * cardPrice(s, a, w.fruit), 0);
  return (
    <Page title="Objective & game flow" cls="dl-p1"
      lead={<p>Seven days at your fruit stall. Most cash wins.</p>}
      show={<>
        <div class="dl-two">
          <div class="dl-box cash"><b class="dl-bh">$ Cash</b><span>Wins the game. Every die you sell pays.</span></div>
          <div class="dl-box fav"><b class="dl-bh">Favour cards</b><span>Fill a whole card to draw one. Play it for an edge.</span></div>
        </div>
        <section class="dl-sec">
          <h3 class="dl-h3">What one customer is worth</h3>
          <div class="dl-eq" role="img" aria-label={`${HER}'s card pays up to $${most}, and the stall that fills it draws a favour card`}>
            <figure><div class="dl-c1"><PosterCard s={s} c={a} /></div><figcaption>{HER}</figcaption></figure>
            <b class="dl-op">=</b>
            <figure><div class="dl-cash"><b>${most}</b><small>at most</small></div><figcaption>cash</figcaption></figure>
            <b class="dl-op">+</b>
            <figure><div class="dl-c1 dl-fav"><DeckBack deck="favour" /></div><figcaption>1 favour card</figcaption></figure>
          </div>
          <p class="dl-say">{diceWinWords()}</p>
        </section>
        <section class="dl-sec">
          <h3 class="dl-h3">Every day</h3>
          <ol class="dl-morning" aria-label="Every morning">
            <li><span class="dl-mi ev"><DeckBack deck="event" /></span><b>Event</b><small>Day 1 is calm</small></li>
            <li><span class="dl-mi"><Fruit id="watermelon" size={22} /></span><b>Lorry</b><small>fruit arrives</small></li>
            <li><span class="dl-mi"><Face who={RUSH_CUSTOMER} size={26} /></span><b>Customers</b><small>arrive</small></li>
          </ol>
          <i class="dl-down" aria-hidden="true">↓</i>
          <ol class="dl-phases row">
            <li><b class="dp-step dl-step">Buy</b></li><li class="dl-ar" aria-hidden="true">→</li>
            <li><b class="dp-step dl-step">Offer</b></li><li class="dl-ar" aria-hidden="true">→</li>
            <li><b class="dp-step dl-step">Price</b></li><li class="dl-ar" aria-hidden="true">→</li>
            <li><b class="dp-step dl-step">Rush</b></li><li class="dl-ar" aria-hidden="true">→</li>
            <li><b class="dp-step dl-step">Evening</b></li><li class="dl-ar" aria-hidden="true">→</li>
            <li><b class="dp-step dl-step dl-night-tag">Night</b></li>
          </ol>
        </section>
        <section class="dl-sec">
          <h3 class="dl-h3">7 days</h3>
          <Week note />
        </section>
      </>} />
  );
}

// ---------- 2 customers ----------

const REVEAL = [
  { id: 'start', label: 'Start of day', say: 'The regular is face up. Walk-ins stay face down until buying ends: the back shows only the fruit they want.' },
  { id: 'flip', label: 'Walk-ins turn up', say: 'When buying ends, the walk-ins turn face up. Now everyone offers.' },
  { id: 'next', label: 'Next morning', say: "Tomorrow's customers become today's. A new Tomorrow strip shows the day after." },
] as const;

function CustomersPage() {
  const [s1] = useState(learnTable);
  const [s2] = useState(() => playUntil(learnTable(), 2));
  const [step, setStep] = useState(0);
  const s = step === 2 ? s2 : s1;
  const reg = s.forecast;
  const c = learnCustomer(s1.config, 1, RUSH_CUSTOMER);
  const least = Number(PREF_DIE[prefOf(RUSH_CUSTOMER)].replace('+', ''));
  return (
    <Page title="Customers" cls="dl-p2"
      lead={<p>Each day brings new customers. You see some of them a day ahead.</p>}
      show={<>
        <div class="ht-seg ht-steps dl-seg" role="group" aria-label="Moment of the day">
          {REVEAL.map((r, k) => <button type="button" data-a={`learn-reveal-${r.id}`} aria-pressed={k === step} class={k === step ? 'on' : ''} onClick={() => { fx.tap(); setStep(k); }}>{r.label}</button>)}
        </div>
        <div class="dl-board" data-step={REVEAL[step].id}>
          <b class="tk-label dl-today">{step === 2 ? `Today · Day ${s.day} (was tomorrow)` : `Today · Day ${s.day}`}</b>
          <div class="dl-crow">
            {reg && <div class="dl-cc"><PosterCard s={s} c={reg} /><small>Regular</small></div>}
            {s.queue.map((q) => <div class={`dl-cc ${step === 1 ? 'flip' : ''}`} key={`${q.id}-${step}`}>{step === 1 ? <PosterCard s={s} c={q} /> : <PosterBack c={q} />}<small>Walk-in</small></div>)}
          </div>
          <div class="dl-tm tkt"><Tomorrow s={s} viewer={0} /></div>
        </div>
        <p class="dl-say" role="status">{REVEAL[step].say}</p>
        <p class="dl-note">In a game, tap any card to see it as the printed card.</p>
        <section class="dl-sec">
          <h3 class="dl-h3">Reading a card</h3>
          <div class="dl-read">
            <div class="dl-anno"><PosterCard s={s1} c={c} /></div>
            <ol class="dl-key">
              <li><b>1</b><span>The fruit and how many: {count(c.wants[0].qty)} {WORD}.</span></li>
              <li><b>2</b><span>Pays up to ${c.wants[0].max} each.</span></li>
              <li><b>3</b><span>Takes dice showing {least} or more.</span></li>
              <li><b>4</b><span>The dice it needs. Filled in full: a favour card for the stall that sold it the most.</span></li>
            </ol>
          </div>
        </section>
      </>} />
  );
}

// ---------- 3 fruits ----------

function FruitsPage() {
  const s = learnTable();
  const lorry = todaysLorry(s);
  const fruits: FruitId[] = ['grape', 'watermelon', 'apple', 'mango'];
  return (
    <Page title="Fruits" cls="dl-p3f"
      lead={<p>The number on a die shows how many days the fruit has left.</p>}
      show={<>
        <section class="dl-sec">
          <h3 class="dl-h3">Four fruits</h3>
          <div class="dl-life" role="list">
            {fruits.map((f) => {
              const top = startsAt(f);
              return (
                <div role="listitem" class="dl-lf" aria-label={`${FRUIT[f].name}: arrives showing ${top}${FRUIT[f].unripeSlots ? `, green until ${FRUIT[f].ripe.length}` : ''}`}>
                  <b class="dl-lfn">{FRUIT[f].name}</b>
                  <span class="dl-lfd">{Array.from({ length: top }, (_, k) => top - k).map((n) => <span class={n > FRUIT[f].ripe.length ? 'green' : ''}><Gem f={f} pos={n - 1} size={22} /></span>)}</span>
                  <small>{FRUIT[f].unripeSlots ? `green, ripe at ${FRUIT[f].ripe.length}` : `${top} days`}</small>
                </div>
              );
            })}
          </div>
        </section>
        <section class="dl-sec">
          <h3 class="dl-h3">Freshness</h3>
          <div class="dl-scale" role="list" aria-label="Freshness">
            {([[3, 'fresh', '3+', 'Fresh'], [2, 'okay', '2', 'Okay'], [1, 'soft', '1', 'Soft']] as const).map(([n, k, num, w]) => (
              <span role="listitem" class={`dl-st ${k}`}><Gem f={RUSH_FRUIT} pos={n - 1} size={24} /><b>{num}</b><small>{w}</small></span>
            ))}
            <span role="listitem" class="dl-st gone"><span class="dl-x" aria-hidden="true">✕</span><b>0</b><small>Thrown away</small></span>
          </div>
          <p class="dl-note">Each night every die loses 1. Customer cards say how fresh their fruit must be.</p>
        </section>
        {lorry && (
          <section class="dl-sec">
            <h3 class="dl-h3">The lorry</h3>
            <div class="dl-lorry">
              <div class="dl-lc"><LorryCard card={lorry} stalls={s.players.length} /></div>
              <i class="dl-arrow" aria-hidden="true">→</i>
              <div class="dl-buy dl-mkt"><DiceCrates s={s} p={0} market={s.market} lit={[]} onPick={() => {}} canPick={() => false} why={() => 'This is the market the lorry stocked'} /></div>
            </div>
            <p class="dl-note">Each morning the lorry card shows the fruit arriving at a table of {s.players.length}. The market often holds a little more than the card: an extra die of some fruits, and top-ups for stalls running low.</p>
          </section>
        )}
      </>} />
  );
}

// ---------- 4 buy ----------

function BuyPage() {
  const [s] = useState(learnTable);
  const cost = buyCost(s, 0, RUSH_FRUIT, BUY_DICE[0] - 1);
  const [n, setN] = useState(0);
  const timer = useRef<number | null>(null);
  const stop = () => { if (timer.current !== null) { clearInterval(timer.current); timer.current = null; } };
  const run = () => {
    stop();
    if (isReduced()) { setN(BUY_DICE.length); return; }
    setN(0);
    let k = 0;
    timer.current = window.setInterval(() => { k++; setN(k); fx.buy(); if (k >= BUY_DICE.length) stop(); }, 700);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- plays once when the page opens; Replay plays it again
  useEffect(() => { const t = window.setTimeout(run, 500); return () => { clearTimeout(t); stop(); }; }, []);
  const market = structuredClone(s.market);
  market[RUSH_FRUIT][BUY_DICE[0] - 1] -= n;
  const rack: Dice = { ...RACK_START, [RUSH_FRUIT]: BUY_DICE.slice(0, n) };
  const total = BUY_DICE.length * cost;
  const cash = START_CASH - n * cost;
  return (
    <Page title="Buy" cls="dl-p3"
      lead={<p>On your turn, buy dice from the Wholesale Market. Each die costs the price on its crate.</p>}
      show={<>
        <div class="dl-buy">
          <DiceCrates s={s} p={0} market={market} lit={[RUSH_FRUIT]} onPick={() => run()} canPick={(f) => f === RUSH_FRUIT} why={() => `In this example you buy ${WORD}`} />
        </div>
        <i class="dl-down" aria-hidden="true">↓</i>
        <div class="dl-rackrow">
          <div class="dl-rk">
            <p class="dl-h3">Your rack</p>
            <Rack stock={stockOf(rack)} slots={R.rack} size={30} label="Your rack" />
          </div>
          <div class="dl-wallet" aria-label={`Cash $${cash}`}><small>Cash</small><b class={n ? 'down' : ''}>${cash}</b></div>
        </div>
        <p class="dl-say">Example: you buy {count(BUY_DICE.length)} {WORD} at ${cost} each. That costs ${total}, leaving you ${START_CASH - total} of your ${START_CASH}.</p>
      </>}
      more={<>
        <ul class="dl-rules-list">
          <li>Buy up to <b>{R.buy} dice</b> a day. Your rack holds <b>{R.rack}</b>.</li>
          <li>On Day 1 the buying order is drawn at random; later buyers start with more cash (${R.seatCash[0]}, ${R.seatCash[1]}, ${R.seatCash[2]}…).</li>
          <li>From Day 2, the stall with the <b>least cash</b> buys first, then the others in turn.</li>
          <li>Fruit left at the market is cleared at night.</li>
        </ul>
        <button type="button" class="dl-replay" data-a="learn-buy" onClick={run}>↻ Replay</button>
      </>} />
  );
}

// ---------- 5 offer ----------

/** Your three watermelons go two to Zara and one to Grandpa Tan, as in the rush that follows. */
const YOUR_OFFERS = [101, 101, 102];

function OfferPage({ price, setPrice }: { price: number; setPrice: (v: number) => void }) {
  const [base] = useState(() => learnAtPrice(YOUR_PRICE, 'offer'));
  const [s, setS] = useState(base);
  const [sel, setSel] = useState(false);
  const timer = useRef<number | null>(null);
  const stop = () => { if (timer.current !== null) { clearInterval(timer.current); timer.current = null; } };
  const free = freeDice(s, 0)[RUSH_FRUIT][BUY_DICE[0] - 1] ?? 0;
  const mine = (s.placements ?? []).filter((x) => x.player === 0).length;
  const legal = sel && free ? legalCustomers(s, 0, RUSH_FRUIT, BUY_DICE[0] - 1) : [];
  const place = (id: number) => { try { setS(placeDie(s, 0, id, RUSH_FRUIT, BUY_DICE[0] - 1)); fx.tap(); } catch { /* not a legal place: the card is not lit */ } setSel(false); };
  const show = () => {
    stop();
    let at = base;
    setS(base); setSel(false);
    let k = 0;
    const next = () => { at = placeDie(at, 0, YOUR_OFFERS[k], RUSH_FRUIT, BUY_DICE[0] - 1); setS(at); k++; fx.tap(); };
    if (isReduced()) { while (k < YOUR_OFFERS.length) next(); return; }
    timer.current = window.setInterval(() => { next(); if (k >= YOUR_OFFERS.length) stop(); }, 800);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- plays once when the page opens; Show me plays it again
  useEffect(() => { const t = window.setTimeout(show, 900); return () => { clearTimeout(t); stop(); }; }, []);
  const cards = rowCustomers(s);
  const items = cards.map((cu) => {
    const ok = legal.includes(cu.id);
    return {
      key: cu.id, cls: `${ok ? 'lit' : ''} ${sel && !ok ? 'off' : ''}`,
      card: <PosterCard s={s} c={cu} onTap={ok ? () => place(cu.id) : undefined} state={ok ? 'legal' : ''} label={ok ? `Place the die on ${lookOf(cu.name).title}` : undefined} />,
      zone: <div class="sl-z offer"><OfferZone s={s} viewer={0} shared={false} c={{ id: cu.id, title: lookOf(cu.name).title }} of={cu.wants.reduce((a, w) => a + w.qty, 0)} offers={offersOn(s, cu.id)} mine lit={ok} off={sel && !ok} room={2 * SELL.rival} onPlace={ok ? () => place(cu.id) : undefined} /></div>,
    };
  });
  const order = s.order.slice().reverse().map((p) => (p === 0 ? 'you' : s.players[p].name));
  const zara = lookOf(RUSH_CUSTOMER).title.split(' ')[0];
  const tan = lookOf(WALK_CUSTOMER).title;
  const pays = Math.min(...cards.flatMap((c) => c.wants.filter((w) => w.fruit === RUSH_FRUIT).map((w) => w.max)));
  return (
    <Page title="Offer" cls="dl-p4"
      lead={<p>Take turns placing dice from your rack beside customers. The last stall to buy places first: today {order.join(', ')}.</p>}
      show={<>
        <section class="dl-sec">
          <h3 class="dl-h3">1 · Place your dice</h3>
          <div class="dl-offer sl tkt">
            <CardRow items={items} label="Today's customers" />
          </div>
          <div class="dl-myrack">
            <small class="dl-cap">Your rack · tap a die, then a lit card</small>
            <span class="dl-row">
              {Array.from({ length: free }, () => (
                <button type="button" class={`dl-pick-die ${sel ? 'on' : ''}`} data-a="learn-offer-die" aria-pressed={sel} onClick={() => { fx.tap(); setSel(!sel); }}>
                  <Gem f={RUSH_FRUIT} pos={BUY_DICE[0] - 1} size={30} label={`${FRUIT[RUSH_FRUIT].name} showing ${BUY_DICE[0]}`} />
                </button>
              ))}
              {!free && <em>All placed</em>}
            </span>
            <button type="button" class="dl-replay" data-a="learn-offer" onClick={show}>↻ Show me</button>
          </div>
          <p class="dl-say" role="status">{mine >= YOUR_OFFERS.length ? `Kiki and Raj offered first. You put two on ${zara} and one on ${tan}. Everyone sees the dice; nobody sees the prices yet.` : `Kiki and Raj have offered. Your turn: ${count(free)} ${WORD} left.`}</p>
          <ul class="dl-rules-list">
            <li>Only a fruit the card wants, fresh enough for it, and never more than it wants.</li>
            <li>Several stalls can offer to the same customer: their dice show above your tray, with their faces.</li>
          </ul>
        </section>
        <section class="dl-sec">
          <h3 class="dl-h3">2 · Set one price per fruit</h3>
          <div class="dl-price">
            <FlipStrip s={s} viewer={0} shared={false} mine={[RUSH_FRUIT]} prices={{ [RUSH_FRUIT]: price }} low={{ [RUSH_FRUIT]: pays }} onSet={(_f, x) => { fx.tap(); setPrice(x); }} />
          </div>
          <div class="dl-applies" aria-label={`Your watermelon price, $${price}, applies to ${zara} and ${tan}`}>
            <b class="dl-ptag">${price}</b><i aria-hidden="true">→</i>
            <span><Face who={RUSH_CUSTOMER} size={22} />{zara} <Gem f={RUSH_FRUIT} pos={BUY_DICE[0] - 1} size={18} /><Gem f={RUSH_FRUIT} pos={BUY_DICE[0] - 1} size={18} /></span>
            <span><Face who={WALK_CUSTOMER} size={22} />{tan} <Gem f={RUSH_FRUIT} pos={BUY_DICE[0] - 1} size={18} /></span>
          </div>
          <p class="dl-note">Every stall sets its prices in secret after all the offers. Your price for a fruit counts for every customer you offered it to. A customer never pays above their card.</p>
        </section>
      </>} />
  );
}

// ---------- 6 rush ----------

function RushStage({ who, s, stalls, want, pays, at, vp }: { who: string; s: ReturnType<typeof learnTable>; stalls: RushStall[]; want: number; pays: number; at: number; vp: number }) {
  const c = s.forecast?.name === who ? s.forecast : s.queue.find((q) => q.name === who);
  const dice = rushPicks(stalls, want, pays);
  const left = Math.max(0, want - Math.min(at, want));
  const rows = [...stalls].sort((a, b) => a.price - b.price);
  void vp;
  return (
    <div class="dl-rs">
      {c && <div class="dl-c5"><PosterCard s={s} c={c} /></div>}
      <div class="dl-sales">
        <span class="dl-left" role="status">Still wants <b>{left}</b> <Gem f={RUSH_FRUIT} pos={BUY_DICE[0] - 1} size={16} /></span>
        {rows.map((st) => (
          <div class="dl-sale">
            <Who seat={st.seat} name={st.name} size={20} />
            <b class="dl-ptag">${st.price}</b>
            <span class="dl-sd">
              {dice.filter((d) => d.seat === st.seat).map((d) => (
                <span class={`dl-sdie ${d.pick && d.pick <= at ? 'sold' : ''} ${at > want && !d.pick ? 'back' : ''}`}>
                  <Gem f={RUSH_FRUIT} pos={d.n - 1} size={24} label={`${FRUIT[RUSH_FRUIT].name} showing ${d.n}`} />
                  {d.pick > 0 && d.pick <= at && <i class="dl-pick">{d.pick}</i>}
                </span>
              ))}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function RushPage({ price }: { price: number }) {
  const s = learnTable();
  const zara = s.forecast!;
  const tanC = { ...s.queue[0] };
  const zw = zara.wants[0];
  const tw = tanC.wants.find((w) => w.fruit === RUSH_FRUIT)!;
  const zs = stallsAt(price);
  const ts = stallsAt(price, TAN_STALLS);
  const zd = rushPicks(zs, zw.qty, zw.max);
  const td = rushPicks(ts, tw.qty, tw.max);
  const zr = rushResult(zd, zw.qty);
  const tr = rushResult(td, tw.qty);
  const [at, setAt] = useState(0);
  const timer = useRef<number | null>(null);
  const stop = () => { if (timer.current !== null) { clearInterval(timer.current); timer.current = null; } };
  const steps = zw.qty + 1 + tw.qty + 1;
  const play = () => {
    stop();
    if (isReduced()) { setAt(steps); return; }
    setAt(0);
    let k = 0;
    timer.current = window.setInterval(() => { k++; setAt(k); fx.coin(); if (k >= steps) stop(); }, 750);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- plays when the page opens; Replay plays it again
  useEffect(() => { const t = window.setTimeout(play, 500); return () => { clearTimeout(t); stop(); }; }, [price]);
  const zAt = Math.min(at, zw.qty + 1);
  const tAt = Math.max(0, at - (zw.qty + 1));
  const names: Record<number, string> = { 0: 'You', 1: 'Raj', 2: 'Kiki' };
  const tName = lookOf(tanC.name).title;
  const totals = [0, 1, 2].map((p) => ({ p, cash: (zr.paid[p] ?? 0) + (tr.paid[p] ?? 0), card: zr.keeper === p }))
    .sort((a, b) => Number(b.card) - Number(a.card) || b.cash - a.cash);
  const before = rackAfter(price);
  const { kept } = afterNight(before);
  return (
    <Page title="Rush" cls="dl-p5"
      lead={<p>Prices are revealed. Each customer buys the cheapest dice they can use, from any stall, until they have what they want.</p>}
      show={<>
        <section class="dl-sec">
          <h3 class="dl-h3">A · Customers buy <button type="button" class="dl-replay" data-a="learn-rush" onClick={play}>↻ Replay</button></h3>
          <RushStage who={zara.name} s={s} stalls={zs} want={zw.qty} pays={zw.max} at={zAt} vp={zara.vp ?? 0} />
          <RushStage who={tanC.name} s={s} stalls={ts} want={tw.qty} pays={tw.max} at={tAt} vp={tanC.vp ?? 0} />
          <p class="dl-note">{tName} also wants apples, and nobody offered any.</p>
        </section>
        <section class={`dl-sec dl-res ${at >= steps ? 'on' : ''}`}>
          <h3 class="dl-h3">B · Cash and cards</h3>
          <div class="dl-results">
            {totals.map(({ p, cash, card }) => (
              <div class={`dl-rr ${card ? 'keeps' : ''} ${!cash ? 'none' : ''}`}>
                <Who seat={p} name={names[p]} size={22} />
                <b class="dl-cashout">{cash ? `+$${cash}` : '$0'}</b>
                <span class="dl-cardout">{card ? <><span class="dl-mini"><PosterCard s={s} c={zara} /></span><b class="dl-favout">+1 Favour Card</b></> : <small>{cash ? 'No Favour Card' : 'nothing sold'}</small>}</span>
              </div>
            ))}
          </div>
          <ul class="dl-facts">
            <li><b>Card:</b> only when the whole order is filled. The stall that sold it the most dice keeps it and draws a favour card.</li>
            <li><b>Part order</b> ({tName}): cash for each die sold, no favour card.</li>
            <li><b>Unsold</b> dice go back to their rack.</li>
          </ul>
          <details class="dl-ties">
            <summary>Ties</summary>
            <p><b>Which dice sell first:</b> {RUSH_ORDER.join(', then ')}.</p>
            <p><b>Who keeps the card:</b> {KEEP_ORDER.join(', then ')}.</p>
          </details>
        </section>
        <section class="dl-sec">
          <h3 class="dl-h3">C · Night</h3>
          <div class="dl-night">
            <div class="dl-nb"><small class="dl-cap">Your rack tonight</small><Rack stock={stockOf(before)} slots={2} size={32} label="Your rack after the Rush" /></div>
            <i class="dl-arrow" aria-hidden="true">→</i>
            <div class="dl-nb"><small class="dl-cap">Next morning</small><Rack stock={stockOf(kept)} slots={2} size={32} label="Your rack the next morning" /></div>
          </div>
          <p class="dl-note">Every die loses 1. A die at 0 is thrown away. Fruit left at the market is cleared.</p>
        </section>
      </>} />
  );
}

// ---------- 7 market days ----------

function MarketDaysPage() {
  const md = diceMarketDays();
  const [{ open, won }] = useState(learnMarketDay);
  const o = won.standing!;
  const pay = orderPay(o);
  const fw = FRUIT[o.fruit].plural.toLowerCase();
  return (
    <Page title="Market Days" cls="dl-p6"
      lead={<p>Days {md.map((m) => m.day).join(' and ')} are Market Days: a standing order turns up in the morning, before buying.</p>}
      show={<>
        <Week note />
        <section class="dl-sec">
          <h3 class="dl-h3">Standing order · morning</h3>
          <div class="dl-bidwrap">
            <div class="dl-bid tkt"><DiceBid s={open} p={0} ordering shared={false} onBid={() => {}} /></div>
            <small class="dl-cap">Bid in secret, a price per die</small>
          </div>
          <div class="dl-bidwrap">
            <small class="dl-cap">Bids turned over: lowest wins</small>
            <div class="dl-bids" role="list" aria-label="The bids">
              {won.order.map((p) => {
                const b = o.bids[p];
                return <span role="listitem" class={o.holder === p ? 'won' : ''}><Who seat={p} name={p === 0 ? 'You' : won.players[p].name} size={20} /><b class="dl-bn">{typeof b === 'number' ? `$${b}` : '—'}</b><small>{o.holder === p ? 'wins' : typeof b === 'number' ? 'higher' : 'passed'}</small></span>;
              })}
            </div>
          </div>
          <ul class="dl-facts">
            <li>You bid ${o.price}, Raj ${ORDER_BIDS[1]}, Kiki passes. <b>You win</b> and pay the ${pay.stake} stake now.</li>
            <li>Winning means you <b>owe</b> {count(o.qty)} {fw} on Day {o.due}, placed in your Offer turn.</li>
            <li><b>All {o.qty}:</b> ${pay.all}, your stake back and {diceOrderStarWords()}. <b>Fewer:</b> paid for those only; stake lost, no favour card.</li>
            <li>Losing the bid costs nothing.</li>
          </ul>
        </section>
      </>}
      more={<p class="dl-ref-note">Full rules lists every order card and exception.</p>} />
  );
}

// ---------- 8 evenings ----------

/** The six upgrades by colour, as the evening sheet offers them (UPGRADE_COLOUR), and one favour card of each colour. */
const UPS_BY_COLOUR = COLOURS.map((c) => ({ c, ids: (Object.keys(UPGRADE_COLOUR) as UpgradeId[]).filter((id) => UPGRADE_COLOUR[id] === c) }));
const FAVS_SHOWN: FavourId[] = COLOURS.map((c) => (Object.keys(FAVOUR_COLOUR) as FavourId[]).find((id) => FAVOUR_COLOUR[id] === c)!);

function EveningsPage() {
  const [up, deal, fav] = diceColourWords();
  return (
    <Page title="Evenings" cls="dl-p7"
      lead={<p>After the rush, each stall may build an upgrade and play favour cards. Then night falls.</p>}
      show={<>
        <section class="dl-sec">
          <h3 class="dl-h3">Upgrades · one an evening</h3>
          <div class="dl-ups">
            {UPS_BY_COLOUR.map(({ c, ids }) => (
              <div class={`dl-col dl-col-${c}`}>
                <b class="dl-colh">{COLOUR_NAME[c]}</b>
                <div class="dl-pair">{ids.map((id) => <div class="dl-mc dl-mc-up"><UpgradeCard id={id} /></div>)}</div>
              </div>
            ))}
          </div>
          <ul class="dl-rules-list">
            <li>{R.dailyUpgrades ? `Build one each evening from Day 1, except the last. A stall has room for ${MAX_UPGRADES}; each lasts all game.` : `Build one each Market Day evening (up to ${MAX_UPGRADES}). It lasts all game.`}</li>
            <li>{up}</li>
            <li>{deal}</li>
          </ul>
        </section>
        <section class="dl-sec">
          <h3 class="dl-h3">Favour cards</h3>
          <div class="dl-favs">{FAVS_SHOWN.map((id) => <div class="dl-mc dl-mc-up"><FavourCard id={id} /></div>)}</div>
          <p class="dl-note">{fav}</p>
          <p class="dl-note">Each card says when to play it. Example: Fridge, with a Fresh upgrade, also {DICE_FAVOUR_BONUS.fridge?.replace(/^Tonight/, 'tonight').replace(/\.$/, '')}.</p>
        </section>
      </>}
      more={<p class="dl-ref-note">Full rules lists every card and exception.</p>} />
  );
}

const PAGES = 8;

// ---------- the frame ----------

function PracticeTab({ onPlay }: { onPlay: () => void }) {
  const [tips, setTips] = useState(true);
  return (
    <div class="dl-practice">
      <div class="dl-faces" aria-hidden="true">{RIVALS.slice(1, 4).map((r) => <Face who={r.avatar} size={64} />)}</div>
      <h2>Ready for a practice game?</h2>
      <p>A full 7-day game against the computers on this phone.</p>
      <button class="btn primary wide dl-go" data-a="learn-practice" onClick={() => { if (tips) replayDiceTips(); onPlay(); }}>Start practice game</button>
      <div class="dl-opts">
        <Toggle on={tips} set={setTips} title="Tips as I play" text="A short tip at each new step." />
        <p class="dl-hint">In the set-up, tap a rival's level to make it Easy.</p>
      </div>
    </div>
  );
}

/**
 * The Dice Market's How to play. `start`: the tab it opens on (a game's menu opens the Quick ref). `onPlay`: what Start
 * playing does from Home (the set-up of a game against the computers); without it, in a game, the last page goes back
 * to the game and there is no Practice tab. Learn shows no tab bar: Skip, Close and the last page lead out of it.
 */
export function DiceLearn({ onDone, onPlay, start = 'learn', inTab }: { onDone: () => void; onPlay?: () => void; start?: LearnTab; inTab?: boolean }) {
  const [tab, setTab] = useState<LearnTab>(start);
  const [i, setI] = useState(0);
  const [price, setPrice] = useState(YOUR_PRICE);
  const main = useRef<HTMLElement>(null);
  const touch = useRef<number | null>(null);
  const tabs = TABS.filter((t) => t.id !== 'practice' || onPlay);
  const last = PAGES - 1;
  const learning = tab === 'learn';
  const go = (k: number) => { setI(Math.max(0, Math.min(last, k))); main.current?.scrollTo?.({ top: 0 }); };
  const pick = (t: LearnTab) => { fx.tap(); setTab(t); main.current?.scrollTo?.({ top: 0 }); };
  const play = () => { if (onPlay) onPlay(); else onDone(); };
  useEffect(() => {
    if (!learning) return;
    const step = (d: number) => setI((k) => Math.max(0, Math.min(PAGES - 1, k + d)));
    const key = (e: KeyboardEvent) => { if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [learning]);
  // the price you set on page 4 is the one the rush and the night use, within what the engine lets you ask
  const [max] = useState(() => fruitPriceMax(learnAtPrice(), 0, RUSH_FRUIT));
  // the pieces draw as dice while the guide is open (a game sets this itself)
  const [wasDice] = useState(() => { const was = diceMode(); setDiceMode(true); return was; });
  useEffect(() => () => setDiceMode(wasDice), [wasDice]);
  const setP = (v: number) => setPrice(Math.max(R.minAsk, Math.min(max, v)));
  const page = [<ObjectivePage />, <CustomersPage />, <FruitsPage />, <BuyPage />, <OfferPage price={price} setPrice={setP} />, <RushPage price={price} />, <MarketDaysPage />, <EveningsPage />][i];
  return (
    <div class={`page howto tk-page dl-frame ${learning ? 'is-learning' : ''}${inTab ? ' howto-tab' : ''}`} data-a="guide">
      <header class="topbar">
        <button class="icon-btn" data-a="guide-done" onClick={onDone} aria-label="Close">✕</button>
        <div class="day"><b>How to play</b></div>
        {learning
          ? <button type="button" class="dl-skip" data-a="learn-skip" onClick={() => pick('ref')}>{i < last ? 'Skip' : 'Quick ref'}</button>
          : <span class="muted">Dice Market</span>}
      </header>
      {!learning && (
        <nav class="ht-tabs dl-tabs" aria-label="How to play" role="tablist">
          {tabs.map((t) => <button type="button" role="tab" data-a={`learn-tab-${t.id}`} class={t.id === tab ? 'on' : ''} aria-selected={t.id === tab} onClick={() => pick(t.id)}>{t.label}</button>)}
        </nav>
      )}
      <main class={`scroll dl-main dl-tab-${tab}`} ref={main}
        onTouchStart={(e) => { touch.current = e.touches[0]?.clientX ?? null; }}
        onTouchEnd={(e) => {
          const x0 = touch.current; touch.current = null;
          const x1 = e.changedTouches[0]?.clientX;
          if (!learning || x0 === null || x1 === undefined || Math.abs(x1 - x0) < 60) return;
          go(i + (x1 < x0 ? 1 : -1));
        }}>
        {learning && <div key={i} class="dl-wrap">{page}</div>}
        {tab === 'ref' && <div class="pad" data-a="quick-ref"><DiceGuide more={false} /></div>}
        {tab === 'rules' && <div class="pad dl-rules" data-a="guide-full"><DiceHowTo /></div>}
        {tab === 'practice' && onPlay && <PracticeTab onPlay={onPlay} />}
      </main>
      {learning && (
        <footer class="ht-foot dl-foot">
          <div class="dl-prog" role="progressbar" aria-valuemin={1} aria-valuemax={PAGES} aria-valuenow={i + 1} aria-label={`Page ${i + 1} of ${PAGES}: ${LEARN_PAGES[i]}`}>
            {LEARN_PAGES.map((name, k) => <button type="button" class={`dl-dot ${k < i ? 'done' : ''} ${k === i ? 'on' : ''}`} aria-label={`Page ${k + 1}: ${name}`} onClick={() => go(k)} />)}
            <small>{i + 1} / {PAGES} · {LEARN_PAGES[i]}</small>
          </div>
          <div class="row2 dl-nav">
            <button class="btn ghost" data-a="learn-back" disabled={i === 0} onClick={() => { fx.tap(); go(i - 1); }}>← Back</button>
            {i < last
              ? <button class="btn primary" data-a="learn-next" onClick={() => { fx.tap(); go(i + 1); }}>Next →</button>
              : <button class="btn primary" data-a="learn-play" onClick={play}>{onPlay ? 'Start playing' : 'Back to the game'}</button>}
          </div>
        </footer>
      )}
      {!learning && (
        <footer class="ht-foot dl-foot">
          <div class="row2 dl-nav">
            {!onPlay
              ? <button class="btn primary" data-a="guide-close" onClick={onDone}>Back to the game</button>
              : tab === 'practice'
                ? <button class="btn ghost" data-a="guide-close" onClick={onDone}>Done</button>
                : <><button class="btn ghost" data-a="guide-close" onClick={onDone}>Done</button><button class="btn primary" data-a="learn-play" onClick={play}>Start playing</button></>}
          </div>
        </footer>
      )}
    </div>
  );
}
