// PLAN-161: How to play for the Dice Market.
//   Learn        six pages, one story, with no tab bar (Skip, Back, Next): Zara Zapp wants 3 watermelons; you buy them,
//                offer them, price them, sell them in the rush against Raj and Kiki, and see what is left age overnight.
//                Drawn with the game's own pieces (PosterCard, Gem, Rack, DiceCrates, FlipStrip). Your price on page 4
//                carries into the rush on page 5 and the night on page 6.
//   Quick ref    the player aid (DiceGuide.tsx), the page a game's menu opens on.
//   Full rules   every detail in sections that open and close (howtoDice.tsx).
//   Practice     a game against the computers, with the first-game tips turned back on if the player wants them.
// Every example is the engine's (diceLearn.ts; tests/dice-learn.test.ts plays the rush through the engine at every price
// the page allows). The pages read no game in progress, so nothing hidden at the table can show here. Styles: diceLearn.css.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { FAVOUR_HAND_LIMIT, FRUIT, MAX_UPGRADES, RIVALS, lookOf, prefOf, type FruitId } from '../engine/data';
import { DICE_RULES as R, buyCost, fruitPriceMax, upgradeCost } from '../engine/game';
import { Face } from './art';
import { DiceCrates } from './diceBuy';
import { FavourCard, UpgradeCard } from './cards';
import { DiceGuide, KEEP_ORDER, RUSH_ORDER, startsAt } from './DiceGuide';
import { OrderPoster } from './diceOrder';
import { diceMarketDays } from './diceWords';
import {
  BUY_DICE, CARD_CUSTOMER, LEARN_PAGES, ORDER_EXAMPLE, RACK_START, RUSH_CUSTOMER, RUSH_FRUIT, RUSH_STALLS, START_CASH, YOUR_PRICE, afterNight, learnAtPrice,
  learnCustomer, learnTable, rackAfter, rushPicks, rushResult, saleSteps, stallsAt, stockOf, type Dice,
} from './diceLearn';
import { PREF_DIE } from './diceMode';
import { PosterBack, PosterCard } from './dicePoster';
import { FlipStrip } from './diceSell';
import { fx } from './fx';
import { Gem, Rack, VpStar, VpStars } from './gem';
import { DiceHowTo } from './howtoDice';
import { isReduced } from './motion';
import { seatColour } from './table';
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
  const b = learnCustomer(s.config, 2, 'Ravi');
  const cash = 23;
  const fromCash = Math.floor(cash / R.cashPerStar);
  const total = (a.vp ?? 0) + (b.vp ?? 0) + fromCash;
  return (
    <Page title="Objective & game flow" cls="dl-p1"
      lead={<p>Run your fruit stall for 7 days. Sell fruit, complete customer orders and collect the most stars to win.</p>}
      show={<>
        <section class="dl-sec">
          <h3 class="dl-h3">How to win</h3>
          <div class="dl-eq" role="img" aria-label={`Two completed cards, ${a.vp} and ${b.vp} stars, plus $${cash} left, ${fromCash} stars: ${total} stars`}>
            <figure><div class="dl-c1"><PosterCard s={s} c={a} /></div></figure>
            <b class="dl-op">+</b>
            <figure><div class="dl-c1"><PosterCard s={s} c={b} /></div></figure>
            <b class="dl-op">+</b>
            <figure><div class="dl-cash"><b>${cash}</b><small>cash left</small><span><VpStars n={fromCash} /></span></div></figure>
            <b class="dl-op">=</b>
            <b class="dl-total">{total}<VpStar /></b>
          </div>
          <p class="dl-say">Completed cards earn their printed stars. Every ${R.cashPerStar} left at the end earns 1 more star. Most stars wins; ties go to the most cash.</p>
        </section>
        <section class="dl-sec">
          <h3 class="dl-h3">Each day</h3>
          <ol class="dl-phases">
            <li><b class="dp-step dl-step">Buy</b><span>Buy fruit from the Wholesale Market.</span></li>
            <li><b class="dp-step dl-step">Offer</b><span>Offer fruit to customers and set your prices.</span></li>
            <li><b class="dp-step dl-step">Rush</b><span>Customers buy fruit. Earn cash and win customer cards.</span></li>
          </ol>
        </section>
        <section class="dl-sec">
          <h3 class="dl-h3">Market Days</h3>
          <Week note />
          <p class="dl-say">Days 3 and 6 add a standing order to bid for and a chance to build an upgrade.</p>
        </section>
      </>} />
  );
}

// ---------- 2 customers and fruits ----------

function CustomersPage() {
  const s = learnTable();
  const c = learnCustomer(s.config, 1, RUSH_CUSTOMER);
  const back = learnCustomer(s.config, 2, CARD_CUSTOMER);
  const least = Number(PREF_DIE[prefOf(RUSH_CUSTOMER)].replace('+', ''));
  const fruits: FruitId[] = ['blueberry', 'watermelon', 'apple', 'mango'];
  return (
    <Page title="Customers & fruits" cls="dl-p2"
      show={<>
        <section class="dl-sec">
          <h3 class="dl-h3">Customers</h3>
          <div class="dl-read">
            <div class="dl-anno"><PosterCard s={s} c={c} /></div>
            <ol class="dl-key">
              <li><b>1</b><span>Wants {count(c.wants[0].qty)} {WORD}.</span></li>
              <li><b>2</b><span>Pays up to ${c.wants[0].max} each. This is the most {HER} will pay, not a set price.</span></li>
              <li><b>3</b><span>Accepts dice showing {least} or higher.</span></li>
              <li><b>4</b><span>Worth {c.vp} stars when completed.</span></li>
            </ol>
          </div>
          <p class="dl-note"><span class="dl-back"><PosterBack c={back} /></span><span>Walk-in customers stay face down until buying ends. The back shows only which fruits they want.</span></p>
        </section>
        <section class="dl-sec">
          <h3 class="dl-h3">Fruits</h3>
          <p class="dl-say">The number on a die shows how many days the fruit has left. New fruit arrives at its top number.</p>
          <div class="dl-arrive">
            {fruits.map((f) => <span><Gem f={f} pos={startsAt(f) - 1} size={34} label={`${FRUIT[f].name}: arrives showing ${startsAt(f)}`} /><small>{FRUIT[f].name}</small></span>)}
          </div>
          <div class="dl-scale" role="list" aria-label="Freshness">
            {([[4, 'fresh', '3+', 'Fresh'], [2, 'okay', '2', 'Okay'], [1, 'soft', '1', 'Soft']] as const).map(([n, k, num, w]) => (
              <span role="listitem" class={`dl-st ${k} ${n >= least ? 'takes' : 'no'}`}><Gem f={RUSH_FRUIT} pos={n - 1} size={28} /><b>{num}</b><small>{w}</small></span>
            ))}
            <span role="listitem" class="dl-st gone no"><span class="dl-x" aria-hidden="true">✕</span><b>0</b><small>Spoiled</small></span>
          </div>
          <p class="dl-takes"><span>{HER} accepts {WORD} showing {least} or higher</span></p>
          <p class="dl-note"><Gem f="mango" pos={4} size={26} /><span>Mangoes arrive green (5 or 4) and can be sold from {FRUIT.mango.ripe.length}. Every die loses 1 each night.</span></p>
        </section>
      </>} />
  );
}

// ---------- 3 buy ----------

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
        <p class="dl-say">Example: you buy {count(BUY_DICE.length)} {WORD} at ${cost} each for {HER}. That costs ${total}, leaving you ${START_CASH - total} of your ${START_CASH}.</p>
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

// ---------- 4 offer ----------

function OfferPage({ price, setPrice }: { price: number; setPrice: (v: number) => void }) {
  const [s] = useState(() => learnAtPrice());
  const c = learnCustomer(s.config, 1, RUSH_CUSTOMER);
  const pays = c.wants[0].max;
  const order = [...RUSH_STALLS].reverse().map((st) => (st.seat === 0 ? 'you' : st.name));
  return (
    <Page title="Offer" cls="dl-p4"
      show={<>
        <section class="dl-sec">
          <h3 class="dl-h3">1 · Place your dice</h3>
          <div class="dl-chain">
            <div class="dl-ch"><small class="dl-cap">Your rack</small><div class="dl-from"><span class="dl-moving"><Dice dice={{ [RUSH_FRUIT]: BUY_DICE }} size={26} /></span></div></div>
            <i class="dl-arrow" aria-hidden="true">→</i>
            <div class="dl-ch"><small class="dl-cap">{HER}'s card</small><div class="dl-to"><div class="dl-c4"><PosterCard s={s} c={c} /></div><div class="dl-tray"><Dice dice={{ [RUSH_FRUIT]: BUY_DICE }} size={26} /></div></div></div>
          </div>
          <ul class="dl-rules-list">
            <li>Each die must be a fruit the customer wants, fresh enough for their card. Never place more than they want.</li>
            <li>Other stalls may offer to the same customer.</li>
            <li>Each stall has one Offer turn. The last to buy goes first: today {order.join(', then ')}.</li>
          </ul>
        </section>
        <section class="dl-sec">
          <h3 class="dl-h3">2 · Set your prices</h3>
          <p class="dl-say">When every stall has placed its dice, everyone sets prices in secret. Set your watermelon price to ${price} each; {HER} will pay up to ${pays}.</p>
          <div class="dl-price">
            <FlipStrip s={s} viewer={0} shared={false} mine={[RUSH_FRUIT]} prices={{ [RUSH_FRUIT]: price }} low={{ [RUSH_FRUIT]: pays }} onSet={(_f, x) => { fx.tap(); setPrice(x); }} />
          </div>
          <p class="dl-note">One price per fruit, for every customer you offered it to. Customers never pay above their card's price. Prices stay secret until the Rush.</p>
        </section>
      </>} />
  );
}

// ---------- 5 rush ----------

function RushPage({ price }: { price: number }) {
  const s = learnTable();
  const c = learnCustomer(s.config, 1, RUSH_CUSTOMER);
  const want = c.wants[0].qty;
  const pays = c.wants[0].max;
  const stalls = stallsAt(price);
  const dice = rushPicks(stalls, want, pays);
  const res = rushResult(dice, want);
  const told = saleSteps(stalls, dice, want, HER);
  const first = (seat: number) => Math.min(...dice.filter((d) => d.seat === seat && d.pick).map((d) => d.pick), 99);
  const rows = [...stalls].sort((a, b) => first(a.seat) - first(b.seat) || a.price - b.price);
  const [at, setAt] = useState(0);
  const timer = useRef<number | null>(null);
  const stop = () => { if (timer.current !== null) { clearInterval(timer.current); timer.current = null; } };
  const play = () => {
    stop();
    if (isReduced()) { setAt(want + 1); return; }
    setAt(0);
    let k = 0;
    timer.current = window.setInterval(() => { k++; setAt(k); if (k <= want) fx.coin(); else { fx.card(); stop(); } }, 800);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- plays when the page opens; Replay plays it again
  useEffect(() => { const t = window.setTimeout(play, 500); return () => { clearTimeout(t); stop(); }; }, [price]);
  const done = at > want;
  const keeper = stalls.find((st) => st.seat === res.keeper);
  const left = Math.max(0, want - Math.min(at, want));
  const before = rackAfter(dice);
  const { kept } = afterNight(before);
  return (
    <Page title="Rush" cls="dl-p5"
      lead={<p>All prices are revealed. Each customer buys the cheapest suitable dice first, from any stall.</p>}
      show={<>
        <div class="dl-want">
          <div class="dl-c5"><PosterCard s={s} c={c} /></div>
          <p><b>{HER}</b> wants {count(want)} {WORD} at up to ${pays}. <span class="dl-left" role="status">Still wanted: <b>{left}</b> <button type="button" class="dl-replay" data-a="learn-rush" onClick={play}>↻ Replay</button></span></p>
        </div>
        <div class="dl-sales">
          {rows.map((st) => {
            const mine = dice.filter((d) => d.seat === st.seat);
            const sold = res.sold[st.seat] ?? 0;
            return (
              <div class={`dl-sale ${done && !sold ? 'none' : ''} ${done && keeper === st ? 'keeps' : ''}`}>
                <Who seat={st.seat} name={st.name} size={22} />
                <b class="dl-ptag">${st.price}</b>
                <span class="dl-sd">
                  {mine.map((d) => (
                    <span class={`dl-sdie ${d.pick && d.pick <= at ? 'sold' : ''} ${done && !d.pick ? 'back' : ''}`}>
                      <Gem f={RUSH_FRUIT} pos={d.n - 1} size={28} label={`${FRUIT[RUSH_FRUIT].name} showing ${d.n}`} />
                      {d.pick > 0 && d.pick <= at && <i class="dl-pick">{d.pick}</i>}
                    </span>
                  ))}
                </span>
                <span class="dl-out">{done && (sold ? <b>+${res.paid[st.seat]}</b> : <small>$0</small>)}{done && keeper === st && <em><VpStars n={c.vp ?? 0} /></em>}</span>
              </div>
            );
          })}
        </div>
        <ol class="dl-steps">{told.steps.map((x) => <li>{x}</li>)}</ol>
        <p class={`dl-say dl-card ${done ? 'on' : ''}`}>Each stall earns cash for the dice it sells. When the order is filled, the stall that sold the most dice keeps the card and its stars. <b>{told.card}</b></p>
      </>}
      more={<>
        <p>A part-filled order pays for each die sold, but nobody keeps the card. Dice not bought go back to their rack.</p>
        <details class="dl-ties">
          <summary>Which dice sell first, and ties</summary>
          <p><b>Which dice sell first:</b> {RUSH_ORDER.join(', then ')}.</p>
          <p><b>Who keeps the card:</b> {KEEP_ORDER.join(', then ')}.</p>
        </details>
        <div class="dl-overnight">
          <h3 class="dl-h3">At night</h3>
          <div class="dl-night">
            <div class="dl-nb"><small class="dl-cap">After the Rush</small><Rack stock={stockOf(before)} slots={2} size={34} label="Your rack after the Rush" /></div>
            <i class="dl-arrow" aria-hidden="true">→</i>
            <div class="dl-nb"><small class="dl-cap">Next morning</small><Rack stock={stockOf(kept)} slots={2} size={34} label="Your rack the next morning" /></div>
          </div>
          <p>Unsold fruit stays on your rack. At night every die loses 1. Fruit that reaches 0 is discarded.</p>
        </div>
      </>} />
  );
}

// ---------- 6 market days ----------

function MarketDaysPage() {
  const o = ORDER_EXAMPLE;
  const md = diceMarketDays();
  return (
    <Page title="Market Days" cls="dl-p6"
      lead={<p>Days {md.map((m) => m.day).join(' and ')} are Market Days. Each brings a standing order to bid for, and that evening you may build an upgrade. Favour cards can come on any day.</p>}
      show={<>
        <Week />
        <section class="dl-mech">
          <div class="dl-mc"><OrderPoster name={o.name} fruit={o.fruit} qty={o.qty} price={`≤$${o.ceiling}`} vp={o.vp} label={`Standing order: ${o.name} wants ${o.qty} ${FRUIT[o.fruit].plural.toLowerCase()}`} /></div>
          <div>
            <h3 class="dl-h3">Standing orders · Days {md.map((m) => m.day).join(' and ')}</h3>
            <p>A big order is turned over in the morning. Stalls bid in secret, a price per die up to ${o.ceiling}. The lowest bid wins and pays a stake (${o.stake} for {FRUIT[o.fruit].plural.toLowerCase()}).</p>
            <p>Deliver every die on the due day (Day {md.map((m) => m.due).join(' or ')}) in your Offer turn: you are paid your bid for each, get the stake back and win {o.vp} stars. Deliver fewer: paid for those only, no stars, stake lost.</p>
            <details class="dl-ties"><summary>Example</summary><p>You bid ${o.win}, Raj ${o.bids[1].bid}, Kiki passes. You win and pay ${o.stake}. On Day {md[0].due} you place all {count(o.qty)} {FRUIT[o.fruit].plural.toLowerCase()}: you get ${o.paid}, your ${o.stake} back and {o.vp} stars.</p></details>
          </div>
        </section>
        <section class="dl-mech">
          <div class="dl-mc dl-mc-up"><UpgradeCard id="premium" /></div>
          <div>
            <h3 class="dl-h3">Upgrades · evenings of Days {md.map((m) => m.day).join(' and ')}</h3>
            <p>Build one upgrade each Market Day evening, paying its cost in cash. It lasts for the rest of the game. Your stall has room for {MAX_UPGRADES}.</p>
            <details class="dl-ties"><summary>Example</summary><p>A Premium Display costs ${upgradeCost(learnTable().config, 'premium')} and pays +${R.premiumAsk} for the first Fresh die each customer buys from you. With it, {HER}'s two watermelons from you pay ${2 * YOUR_PRICE + R.premiumAsk} instead of ${2 * YOUR_PRICE}.</p></details>
          </div>
        </section>
        <section class="dl-mech">
          <div class="dl-mc dl-mc-up"><FavourCard id="freeFruit" hold={FAVOUR_HAND_LIMIT} /></div>
          <div>
            <h3 class="dl-h3">Favour cards · any day</h3>
            <p>Keep a customer card and you draw a favour card (one a day, up to {FAVOUR_HAND_LIMIT} in hand). Keep it secret. The card says when to play it; then discard it.</p>
            <details class="dl-ties"><summary>Example</summary><p>You kept {HER}'s card, so you draw one. Free Fruit, played on your buying turn, gives you 1 die from the market without using one of your {R.buy} buys.</p></details>
          </div>
        </section>
      </>}
      more={<p class="dl-ref-note">Full rules lists every card and exception.</p>} />
  );
}

const PAGES = 6;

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
  const setP = (v: number) => setPrice(Math.max(R.minAsk, Math.min(max, v)));
  const page = [<ObjectivePage />, <CustomersPage />, <BuyPage />, <OfferPage price={price} setPrice={setP} />, <RushPage price={price} />, <MarketDaysPage />][i];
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
        {tab === 'ref' && <div class="pad"><DiceGuide /></div>}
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
