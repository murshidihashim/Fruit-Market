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
import { FRUIT, RIVALS, lookOf, prefOf, type FruitId } from '../engine/data';
import { DICE_RULES as R, buyCost, fruitPriceMax } from '../engine/game';
import { Face } from './art';
import { DiceCrates } from './diceBuy';
import { DiceGuide, KEEP_ORDER, RUSH_ORDER, startsAt } from './DiceGuide';
import {
  BUY_DICE, CARD_CUSTOMER, CORE_STEPS, LEARN_PAGES, RACK_START, RUSH_CUSTOMER, RUSH_FRUIT, START_CASH, YOUR_PRICE, afterNight, learnAtPrice,
  learnCustomer, learnTable, rackAfter, rushPicks, rushResult, stallsAt, stockOf, type Dice, type KeepReason,
} from './diceLearn';
import { PREF_DIE } from './diceMode';
import { PosterBack, PosterCard } from './dicePoster';
import { FlipStrip } from './diceSell';
import { fx } from './fx';
import { Gem, Rack, VpStar, VpStars } from './gem';
import { DiceHowTo } from './howtoDice';
import { Icon } from './icons';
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
/** The story's customer, by the name her card prints. */
const SHE = lookOf(RUSH_CUSTOMER).title;
const WORD = FRUIT[RUSH_FRUIT].plural.toLowerCase();
const ONE = FRUIT[RUSH_FRUIT].name.toLowerCase();

/** One page: the headline, the demonstration, then the notes under it. */
function Page({ title, cls, show, notes }: { title: string; cls: string; show: ComponentChildren; notes?: ComponentChildren }) {
  return (
    <section class={`dl-page ${cls}`} aria-label={title}>
      <h2 class="dl-title">{title}</h2>
      <div class="dl-show">{show}</div>
      {notes && <div class="dl-notes">{notes}</div>}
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

/** A sequence of steps joined by arrows: the first is the one that decides. */
function Seq({ steps, label }: { steps: readonly string[]; label: string }) {
  return <span class="dl-seq" aria-label={`${label}: ${steps.join(', then ')}`}>{steps.map((x, i) => <>{i > 0 && <i aria-hidden="true">→</i>}<b class={i === 0 ? 'top' : ''}>{x}</b></>)}</span>;
}

// ---------- 1 win the most stars ----------

function GoalPage() {
  const s = learnTable();
  const a = learnCustomer(s.config, 1, RUSH_CUSTOMER);
  const b = learnCustomer(s.config, 2, 'Ravi');
  const cash = 23;
  const fromCash = Math.floor(cash / R.cashPerStar);
  const total = (a.vp ?? 0) + (b.vp ?? 0) + fromCash;
  return (
    <Page title="Win the most stars" cls="dl-p1"
      show={<>
        <div class="dl-eq" role="img" aria-label={`Two filled cards, ${a.vp} and ${b.vp} stars, plus $${cash} left, ${fromCash} stars: ${total} stars`}>
          <figure><div class="dl-c1"><PosterCard s={s} c={a} /></div><figcaption><VpStars n={a.vp ?? 0} /></figcaption></figure>
          <b class="dl-op">+</b>
          <figure><div class="dl-c1"><PosterCard s={s} c={b} /></div><figcaption><VpStars n={b.vp ?? 0} /></figcaption></figure>
          <b class="dl-op">+</b>
          <figure><div class="dl-cash"><b>${cash}</b><small>left over</small></div><figcaption><VpStars n={fromCash} /></figcaption></figure>
        </div>
        <p class="dl-total"><span>{total}</span><VpStar /><small>final score</small></p>
      </>}
      notes={<>
        <p class="dl-lead">Fill a customer's <b>whole</b> order to keep their card and its stars.</p>
        <ul class="dl-facts">
          <li>Every <b>${R.cashPerStar}</b> left after Day 7 = <b>1 more star</b></li>
          <li>Level on stars? <b>Most cash wins</b></li>
        </ul>
        <p class="dl-loop" aria-label="Each day"><small>Each day</small>{CORE_STEPS.map((x, i) => <>{i > 0 && <i aria-hidden="true">→</i>}<b>{x}</b></>)}</p>
      </>} />
  );
}

// ---------- 2 read the customer ----------

function CustomerPage() {
  const s = learnTable();
  const c = learnCustomer(s.config, 1, RUSH_CUSTOMER);
  const back = learnCustomer(s.config, 2, CARD_CUSTOMER);
  const least = Number(PREF_DIE[prefOf(RUSH_CUSTOMER)].replace('+', ''));
  const fruits: FruitId[] = ['blueberry', 'watermelon', 'apple', 'mango'];
  return (
    <Page title="Read the customer" cls="dl-p2"
      show={<>
        <div class="dl-read">
          <div class="dl-anno"><PosterCard s={s} c={c} /></div>
          <ol class="dl-key">
            <li class="k1"><b>1</b><span>Wants <em>{c.wants[0].qty} {WORD}</em><small>one die each</small></span></li>
            <li class="k2"><b>2</b><span>Pays up to <em>${c.wants[0].max}</em><small>for each die</small></span></li>
            <li class="k3"><b>3</b><span>Takes <em>{least} or higher</em><small>the lowest die number</small></span></li>
            <li class="k4"><b>4</b><span><em>{c.vp} stars</em><small>for filling it all</small></span></li>
          </ol>
        </div>
        <div class="dl-fresh">
          <p class="dl-h3">The number is the <b>days left</b></p>
          <div class="dl-scale" role="list" aria-label="Freshness by number">
            {[3, 2, 1].map((n) => (
              <span role="listitem" class={`dl-st ${n >= 3 ? 'fresh' : n === 2 ? 'okay' : 'soft'} ${n >= least ? 'takes' : ''}`}>
                <Gem f={RUSH_FRUIT} pos={n - 1} size={36} /><b>{n === 3 ? '3+' : n}</b><small>{n >= 3 ? 'Fresh' : n === 2 ? 'Okay' : 'Soft'}</small>
              </span>
            ))}
            <span role="listitem" class="dl-st gone"><span class="dl-x" aria-hidden="true">✕</span><b>0</b><small>Spoiled</small></span>
          </div>
          <p class="dl-takes" aria-hidden="true"><span>{SHE} takes {least}+</span></p>
          <div class="dl-arrive" aria-label="Each fruit arrives at its top number">
            {fruits.map((f) => <span><Gem f={f} pos={startsAt(f) - 1} size={34} label={`${FRUIT[f].name}: arrives showing ${startsAt(f)}`} /><small>{FRUIT[f].name}</small></span>)}
          </div>
        </div>
      </>}
      notes={<div class="dl-side">
        <span><span class="dl-back"><PosterBack c={back} /></span><small><b>Walk-ins</b> stay face down until buying ends.</small></span>
        <span><Gem f="mango" pos={4} size={30} /><small><b>Mangoes</b> arrive green (5, 4); sell from 3.</small></span>
      </div>} />
  );
}

// ---------- 3 buy fruit ----------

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
  const cash = START_CASH - n * cost;
  const held = n + (RACK_START.blueberry?.length ?? 0);
  return (
    <Page title="Buy fruit" cls="dl-p3"
      show={<>
        <div class="dl-buy">
          <DiceCrates s={s} p={0} market={market} lit={[RUSH_FRUIT]} onPick={() => run()} canPick={(f) => f === RUSH_FRUIT} why={() => `This time, ${WORD} for ${SHE}`} />
        </div>
        <div class={`dl-receipt ${n ? 'on' : ''}`} role="status">
          <span class="dl-r-n"><b>{n}</b> × {n === 1 ? ONE : WORD}</span>
          <span>× <b>${cost}</b></span>
          <span>= <b>${n * cost}</b></span>
          <i aria-hidden="true">↓</i>
        </div>
        <div class="dl-rackrow">
          <div class="dl-rk">
            <p class="dl-h3">Your rack <small>{held} of {R.rack}</small></p>
            <Rack stock={stockOf(rack)} slots={R.rack} size={30} label="Your rack" />
          </div>
          <div class="dl-wallet" aria-label={`Cash $${cash}`}><small>Cash</small><b class={n ? 'down' : ''}>${cash}</b><small>from ${START_CASH}</small></div>
        </div>
      </>}
      notes={<>
        <ul class="dl-facts">
          <li>Buy up to <b>{R.buy} dice</b> on your turn; your rack holds <b>{R.rack}</b></li>
          <li>From Day 2, the stall with the <b>least cash</b> buys first</li>
          <li>Fruit nobody buys is <b>cleared tonight</b></li>
        </ul>
        <button type="button" class="dl-replay" data-a="learn-buy" onClick={run}>↻ Replay</button>
      </>} />
  );
}

// ---------- 4 offer and set your price ----------

function OfferPricePage({ price, setPrice }: { price: number; setPrice: (v: number) => void }) {
  const [s] = useState(() => learnAtPrice());
  const c = learnCustomer(s.config, 1, RUSH_CUSTOMER);
  const pays = c.wants[0].max;
  return (
    <Page title="Offer, then set your price" cls="dl-p4"
      show={<>
        <div class="dl-chain">
          <div class="dl-ch">
            <p class="dl-h3">Your rack</p>
            <div class="dl-from"><Dice dice={RACK_START} size={30} /><span class="dl-moving"><Dice dice={{ [RUSH_FRUIT]: BUY_DICE }} size={30} /></span></div>
          </div>
          <i class="dl-arrow" aria-hidden="true">→</i>
          <div class="dl-ch">
            <p class="dl-h3">Offer to {SHE}</p>
            <div class="dl-to">
              <div class="dl-c4"><PosterCard s={s} c={c} /></div>
              <div class="dl-tray"><Dice dice={{ [RUSH_FRUIT]: BUY_DICE }} size={28} /></div>
            </div>
          </div>
          <i class="dl-arrow" aria-hidden="true">→</i>
          <div class="dl-ch">
            <p class="dl-h3">Secret price</p>
            <b class="dl-each">${price}<small>each</small></b>
          </div>
        </div>
        <div class="dl-price">
          <FlipStrip s={s} viewer={0} shared={false} mine={[RUSH_FRUIT]} prices={{ [RUSH_FRUIT]: price }} low={{ [RUSH_FRUIT]: pays }} onSet={(_f, x) => { fx.tap(); setPrice(x); }} />
        </div>
        <p class="dl-rivals">Raj and Kiki set theirs too: <b>hidden until the rush</b></p>
      </>}
      notes={<div class="dl-cols">
        <div>
          <p class="dl-h3">Offer</p>
          <ul class="dl-facts">
            <li><b>One turn each</b>, last buyer first</li>
            <li>Right fruit, fresh enough, no more than wanted</li>
            <li>Rivals may offer to the same customer</li>
          </ul>
        </div>
        <div>
          <p class="dl-h3">Price</p>
          <ul class="dl-facts">
            <li><b>One price per fruit</b>, for every customer</li>
            <li>Above a card's price, it won't buy</li>
            <li>All prices show together</li>
          </ul>
        </div>
      </div>} />
  );
}

// ---------- 5 sell fruit ----------

const WHY: Record<KeepReason, string> = {
  quantity: 'sold the most dice',
  freshness: 'level on dice: sold the higher numbers',
  price: 'level on dice and numbers: was paid less',
  order: 'level on everything: the later buyer',
};

function RushPage({ price }: { price: number }) {
  const s = learnTable();
  const c = learnCustomer(s.config, 1, RUSH_CUSTOMER);
  const want = c.wants[0].qty;
  const pays = c.wants[0].max;
  const stalls = stallsAt(price);
  const dice = rushPicks(stalls, want, pays);
  const res = rushResult(dice, want);
  // the stalls in the order the customer buys from them; the ones she buys nothing from last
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
  // eslint-disable-next-line react-hooks/exhaustive-deps -- plays when the page opens; Play again plays it again
  useEffect(() => { const t = window.setTimeout(play, 500); return () => { clearTimeout(t); stop(); }; }, [price]);
  const done = at > want;
  const got = dice.filter((d) => d.pick && d.pick <= at).sort((a, b) => a.pick - b.pick);
  const keeper = stalls.find((st) => st.seat === res.keeper);
  return (
    <Page title="Sell fruit" cls="dl-p5"
      show={<>
        <div class="dl-stage">
          <b class="dl-sn">A</b>
          <div class="dl-want">
            <div class="dl-c5"><PosterCard s={s} c={c} /></div>
            <div>
              <p class="dl-ask"><b>{SHE}</b> wants {want} {WORD}, up to <b>${pays}</b> each</p>
              <span class="dl-slots" aria-label={`${got.length} of ${want} bought`}>
                {Array.from({ length: want }, (_, k) => (got[k] ? <span class="full"><Gem f={RUSH_FRUIT} pos={got[k].n - 1} size={30} /></span> : <span />))}
              </span>
            </div>
          </div>
        </div>
        <div class="dl-stage">
          <b class="dl-sn">B</b>
          <div class="dl-sales">
            <p class="dl-h3">She buys the <b>cheapest</b> dice first</p>
            {rows.map((st) => {
              const mine = dice.filter((d) => d.seat === st.seat);
              const sold = res.sold[st.seat] ?? 0;
              const shown = mine.some((d) => d.pick && d.pick <= at) || done;
              return (
                <div class={`dl-sale ${shown && sold ? 'paid' : ''} ${done && !sold ? 'none' : ''}`}>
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
                  <span class="dl-out">{done && (sold ? <b>+${res.paid[st.seat]}</b> : <small>dice back</small>)}</span>
                </div>
              );
            })}
          </div>
        </div>
        <div class={`dl-stage dl-award ${done ? 'on' : ''}`}>
          <b class="dl-sn">C</b>
          <div class="dl-win" role="status">
            {done && keeper
              ? <><Who seat={keeper.seat} name={keeper.name} size={30} /><span><b>{keeper.seat === 0 ? 'You keep' : `${keeper.name} keeps`} the card</b><small>{WHY[res.reason ?? 'quantity']}</small></span><em><VpStars n={c.vp ?? 0} /></em></>
              : <span><b>Who keeps the card?</b><small>The stall that sold the most dice</small></span>}
          </div>
        </div>
      </>}
      notes={<>
        <p class="dl-rule"><span>Each die sold</span><Seq steps={RUSH_ORDER} label="Each die sold" /></p>
        <p class="dl-rule card"><span>Card kept</span><Seq steps={KEEP_ORDER} label="Card kept" /></p>
        <p class="dl-small">Only a <b>filled</b> order gives the card. A part order pays cash, no stars. Unsold dice go back.</p>
        <button type="button" class="dl-replay" data-a="learn-rush" onClick={play}>↻ Play again</button>
      </>} />
  );
}

// ---------- 6 start a new day ----------

function NightPage({ price }: { price: number }) {
  const c = learnCustomer(learnTable().config, 1, RUSH_CUSTOMER);
  const before = rackAfter(rushPicks(stallsAt(price), c.wants[0].qty, c.wants[0].max));
  const { kept, spoiled } = afterNight(before);
  return (
    <Page title="Start a new day" cls="dl-p6"
      show={<>
        <div class="dl-nb"><p class="dl-h3">Tonight</p><Rack stock={stockOf(before)} slots={4} size={46} label="Your rack tonight" /></div>
        <p class="dl-minus" aria-hidden="true"><b>−1</b> every die</p>
        <div class="dl-nb"><p class="dl-h3">Tomorrow</p><Rack stock={stockOf(kept)} slots={4} size={46} label="Your rack tomorrow" />
          {spoiled > 0 && <p class="dl-spoil">The 1 reached 0: spoiled and thrown away</p>}</div>
      </>}
      notes={<>
        <ul class="dl-facts">
          <li>Unsold fruit <b>stays on your rack</b> and keeps ageing</li>
          <li>Each morning: <b>new customers</b>, a new event and a fresh lorry</li>
        </ul>
        <p class="dl-later"><span>Along the way</span><i><Icon name="fv_priority" size={18} />Favour cards</i><i><Icon name="handcart" size={18} />Upgrades</i><i><Icon name="signboard" size={18} />Standing orders</i></p>
        <p class="dl-motto">Buy smart. Price wisely. Win customers.</p>
      </>} />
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
  const page = [<GoalPage />, <CustomerPage />, <BuyPage />, <OfferPricePage price={price} setPrice={setP} />, <RushPage price={price} />, <NightPage price={price} />][i];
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
