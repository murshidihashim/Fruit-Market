// PLAN-161: How to play for the Dice Market, in four parts under one set of tabs.
//   Learn        ten short pages, one idea each, in the order a day is played, drawn with the game's own pieces
//                (PosterCard, Gem, Rack, DiceCrates, FlipStrip). Back, Next, Skip, and Start playing on the last page.
//   Quick ref    the day on one card (DiceGuide.tsx), the page a game's menu opens on.
//   Full rules   every detail in sections that open and close (howtoDice.tsx).
//   Practice     a game against the computers, with the first-game tips turned back on if the player wants them.
// Every example is the engine's (diceLearn.ts; tests/dice-learn.test.ts plays them through the engine). The pages read
// no game in progress, so nothing hidden at the table can show here. Styles: diceLearn.css.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { FRUIT, PREF_INFO, RIVALS, lookOf, prefOf, type FruitId } from '../engine/data';
import { DICE_RULES as R, buyCost } from '../engine/game';
import { Face } from './art';
import { DiceCrates } from './diceBuy';
import { DiceGuide, startsAt } from './DiceGuide';
import {
  CARD_CUSTOMER, DAY_STEPS, LEARN_PAGES, NIGHT_BEFORE, RUSH_CUSTOMER, RUSH_FRUIT, RUSH_STALLS, afterNight, learnAtPrice,
  learnCustomer, learnTable, rushPicks, rushResult, stockOf, type Dice,
} from './diceLearn';
import { PREF_DIE } from './diceMode';
import { PosterBack, PosterCard } from './dicePoster';
import { FlipStrip } from './diceSell';
import { FruitSvg } from './fruitIcons';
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
/** The rush pages' customer, by the name her card prints. */
const SHE = lookOf(RUSH_CUSTOMER).title;
const plural = (n: number, f: FruitId) => `${n} ${(n === 1 ? FRUIT[f].name : FRUIT[f].plural).toLowerCase()}`;

/** The step's tag, as the game's step bar draws it (dicePoster.css .dp-step). */
function Tag({ children }: { children: ComponentChildren }) {
  return <b class="dp-step dl-tag">{children}</b>;
}

/** One page: what it teaches (the heading), the picture, and at most three short lines. */
function Page({ tag, title, children, say }: { tag: string; title: string; children: ComponentChildren; say: ComponentChildren[] }) {
  return (
    <section class="dl-page" aria-label={title}>
      <header class="dl-hd"><Tag>{tag}</Tag><h2>{title}</h2></header>
      <div class="dl-vis">{children}</div>
      <ul class="dl-say">{say.map((x) => <li>{x}</li>)}</ul>
    </section>
  );
}

/** A stall's name with its face and colour, as the table marks a stall. */
function Who({ seat, name }: { seat: number; name: string }) {
  return (
    <span class="dl-who" style={{ '--seat': seatColour(seat) }}>
      <Face who={seat === 0 ? RIVALS[0].avatar : avatarOf(name)} size={24} /><b>{name}</b>
    </span>
  );
}

// ---------- the ten pages ----------

function GoalPage() {
  const s = learnTable();
  const a = learnCustomer(s.config, 1, CARD_CUSTOMER);
  const b = learnCustomer(s.config, 2, 'Ravi');
  const cash = 23;
  const fromCash = Math.floor(cash / R.cashPerStar);
  const total = (a.vp ?? 0) + (b.vp ?? 0) + fromCash;
  return (
    <Page tag="Goal" title="Win the most stars in 7 days" say={[
      <>Fill a customer's <b>whole</b> order and you keep their card, with its stars.</>,
      <>At the end, every <b>${R.cashPerStar}</b> you still have is 1 more star.</>,
      <>Level on stars? The most leftover cash wins.</>,
    ]}>
      <div class="dl-goal">
        <div class="dl-mini"><PosterCard s={s} c={a} /></div>
        <b class="dl-op">+</b>
        <div class="dl-mini"><PosterCard s={s} c={b} /></div>
        <b class="dl-op">+</b>
        <div class="dl-cash" role="img" aria-label={`$${cash} cash is ${fromCash} stars`}><b>${cash}</b><small>cash</small><span><VpStars n={fromCash} /></span></div>
      </div>
      <p class="dl-sum" role="status"><span>= {total}</span><VpStar /><small>stars</small></p>
    </Page>
  );
}

function DayPage() {
  return (
    <Page tag="A day" title="Every day has the same seven steps" say={[
      <>The game moves you from step to step; the bar at the top always names the step.</>,
      <>After the rush of Day 7 the game ends.</>,
    ]}>
      <ol class="dl-loop">
        {DAY_STEPS.map((d, i) => <li><span class="dl-n">{i + 1}</span><Tag>{d.step}</Tag><small>{d.say}</small></li>)}
      </ol>
      <p class="dl-again" aria-hidden="true">↻ repeat for 7 days</p>
    </Page>
  );
}

function CustomerPage() {
  const s = learnTable();
  const c = learnCustomer(s.config, 1, CARD_CUSTOMER);
  const back = learnCustomer(s.config, 2, 'Kumar');
  const pref = prefOf(CARD_CUSTOMER);
  return (
    <Page tag="Customers" title="How to read a customer card" say={[
      <>The price is for <b>each</b> die: they never pay more than it.</>,
      <>Walk-ins stay face down until buying ends: the back shows only which fruits.</>,
    ]}>
      <div class="dl-read">
        <div class="dl-big"><PosterCard s={s} c={c} /></div>
        <ul class="dl-key">
          <li><span class="dl-k"><FruitSvg id="blueberry" size={16} alt="" /><FruitSvg id="blueberry" size={16} alt="" /></span><span>What they want: each fruit is one die</span></li>
          <li><span class="dl-k"><b class="dl-price">${c.wants[0].max}</b></span><span>The most they pay for each</span></li>
          <li><span class="dl-k"><b class="dl-mark">{PREF_DIE[pref]}</b></span><span>The lowest number they take ({PREF_INFO[pref].title}: Fresh or Okay)</span></li>
          <li><span class="dl-k"><VpStars n={c.vp ?? 0} /></span><span>Stars for filling the whole card</span></li>
          <li class="dl-back"><span class="dl-k dl-k-back"><PosterBack c={back} /></span><span>A walk-in, face down</span></li>
        </ul>
      </div>
    </Page>
  );
}

function DicePage() {
  const fruits: FruitId[] = ['blueberry', 'watermelon', 'apple', 'mango'];
  return (
    <Page tag="Dice" title="A die's number is the days it has left" say={[
      <>Every night every die drops by 1. Fresher dice fit more customers.</>,
      <>A mango arrives <b>Green</b> (5 or 4): it can be sold from 3.</>,
    ]}>
      <div class="dl-dice">
        <div class="dl-hero"><Gem f="watermelon" pos={3} size={84} label="A watermelon die showing 4" /><p><b>4</b> days left</p></div>
        <div class="dl-scale" role="list" aria-label="Freshness by number">
          <span role="listitem" class="dl-st fresh"><Gem f="watermelon" pos={2} size={34} /><b>3+</b><small>Fresh</small></span>
          <span role="listitem" class="dl-st okay"><Gem f="watermelon" pos={1} size={34} /><b>2</b><small>Okay</small></span>
          <span role="listitem" class="dl-st soft"><Gem f="watermelon" pos={0} size={34} /><b>1</b><small>Soft</small></span>
          <span role="listitem" class="dl-st gone"><span class="dl-x" aria-hidden="true">✕</span><b>0</b><small>Spoiled</small></span>
        </div>
        <p class="dl-cap">Each fruit arrives at its top number</p>
        <div class="dl-arrive">
          {fruits.map((f) => <span><Gem f={f} pos={startsAt(f) - 1} size={40} label={`${FRUIT[f].name}: arrives showing ${startsAt(f)}`} /><small>{FRUIT[f].name}</small></span>)}
        </div>
      </div>
    </Page>
  );
}

function BuyPage() {
  const [s] = useState(learnTable);
  const [market, setMarket] = useState(() => s.market);
  const [got, setGot] = useState<Dice>({});
  const [cash, setCash] = useState(R.startCash);
  const n = Object.values(got).reduce((a, x) => a + (x?.length ?? 0), 0);
  const cost = (f: FruitId, pos: number) => buyCost(s, 0, f, pos);
  const can = (f: FruitId, pos: number) => n < R.buy && cash >= cost(f, pos);
  const buy = (f: FruitId, pos: number) => {
    if (!can(f, pos)) return;
    fx.buy();
    const m = structuredClone(market);
    m[f][pos]--;
    setMarket(m);
    setCash((c) => c - cost(f, pos));
    setGot((g) => ({ ...g, [f]: [...(g[f] ?? []), pos + 1] }));
  };
  return (
    <Page tag="Buy" title="Buy dice at the Wholesale Market" say={[
      <>On your turn, buy up to <b>{R.buy}</b> dice. Your rack holds {R.rack}.</>,
      <>From Day 2 the stall with the least cash buys first.</>,
      <>Dice nobody buys are gone tonight.</>,
    ]}>
      <p class="dl-try" role="status">{n < R.buy && cash > 0 ? 'Try it: tap a price tag.' : `That's ${n} dice: your buying is done.`}</p>
      <div class="dl-buy">
        <DiceCrates s={s} p={0} market={market} onPick={buy} canPick={can} why={() => (n >= R.buy ? `You have bought ${R.buy} today` : 'Not enough cash')} />
      </div>
      <div class="dl-rackrow">
        <Rack stock={stockOf(got)} slots={R.rack} size={26} label="Your rack" />
        <span class="dl-wallet"><small>Bought</small><b>{n} of {R.buy}</b><small>Cash</small><b>${cash}</b></span>
      </div>
    </Page>
  );
}

function OfferPage() {
  const s = learnTable();
  const c = learnCustomer(s.config, 1, RUSH_CUSTOMER);
  const want = c.wants[0].qty;
  const start: { f: FruitId; n: number }[] = [{ f: 'watermelon', n: 4 }, { f: 'watermelon', n: 3 }, { f: 'watermelon', n: 1 }, { f: 'blueberry', n: 3 }];
  const [rack, setRack] = useState(start);
  const [tray, setTray] = useState<{ f: FruitId; n: number }[]>([]);
  const [why, setWhy] = useState('Try it: tap a die on your rack.');
  const least = PREF_DIE[prefOf(RUSH_CUSTOMER)];
  const place = (i: number) => {
    const d = rack[i];
    if (d.f !== RUSH_FRUIT) { fx.error(); setWhy(`${SHE} wants no ${FRUIT[d.f].plural.toLowerCase()}.`); return; }
    if (d.n < 2) { fx.error(); setWhy(`Too soft: this card takes ${least}.`); return; }
    if (tray.length >= want) { fx.error(); setWhy(`${SHE} wants ${want}: no more than that.`); return; }
    fx.tap();
    setTray([...tray, d]);
    setRack(rack.filter((_, k) => k !== i));
    setWhy(tray.length + 1 === 2 ? 'Placed. Everyone can see your dice now.' : 'Placed.');
  };
  return (
    <Page tag="Offer" title="Put your dice on the customers you want" say={[
      <>One turn each, <b>last buyer first</b>: place all you want, then Done.</>,
      <>Right fruit, fresh enough, no more than they want.</>,
      <>Rivals may offer to the same customer.</>,
    ]}>
      <div class="dl-offer">
        <div class="dl-mid"><PosterCard s={s} c={c} /></div>
        <div class="dl-tray" aria-label={`Your dice on this customer: ${tray.length} of ${want}`}>
          <b class="tk-label">Tray {tray.length} of {want}</b>
          <span>{Array.from({ length: want }, (_, k) => (tray[k] ? <Gem f={tray[k].f} pos={tray[k].n - 1} size={38} /> : <i class="dl-slot" />))}</span>
        </div>
      </div>
      <p class="dl-try" role="status">{why}</p>
      <div class="dl-myrack" role="group" aria-label="Your rack: tap a die to place it">
        {rack.map((d, i) => (
          <button type="button" class="dl-die" data-a={`learn-die-${i}`} onClick={() => place(i)} aria-label={`${FRUIT[d.f].name} die showing ${d.n}`}>
            <Gem f={d.f} pos={d.n - 1} size={46} />
          </button>
        ))}
        {!rack.length && <small>All placed</small>}
      </div>
    </Page>
  );
}

function PricePage() {
  const [s] = useState(learnAtPrice);
  const pays = learnCustomer(s.config, 1, RUSH_CUSTOMER).wants[0].max;
  const [v, setV] = useState(RUSH_STALLS[0].price);
  return (
    <Page tag="Price" title="Set one secret price for each fruit" say={[
      <>The same price goes to every customer you offered that fruit to.</>,
      <>From ${R.minAsk} up to what the card pays. Price above a card and that customer won't buy.</>,
      <>All prices are shown together at the rush.</>,
    ]}>
      <div class="dl-price">
        <FlipStrip s={s} viewer={0} shared={false} mine={[RUSH_FRUIT]} prices={{ [RUSH_FRUIT]: v }} low={{ [RUSH_FRUIT]: pays }} onSet={(_f, x) => { fx.tap(); setV(x); }} />
      </div>
      <div class="dl-rivals" aria-label="The other stalls' prices are secret">
        {RUSH_STALLS.slice(1).map((st) => <span><Who seat={st.seat} name={st.name} /><b class="dl-secret">$?</b></span>)}
      </div>
    </Page>
  );
}

function RushPage() {
  const s = learnTable();
  const c = learnCustomer(s.config, 1, RUSH_CUSTOMER);
  const want = c.wants[0].qty;
  const pays = c.wants[0].max;
  const dice = rushPicks(RUSH_STALLS, want, pays);
  const [at, setAt] = useState(0);
  const timer = useRef<number | null>(null);
  useEffect(() => () => { if (timer.current !== null) clearInterval(timer.current); }, []);
  const play = () => {
    if (timer.current !== null) clearInterval(timer.current);
    if (isReduced()) { setAt(want); return; }
    setAt(0);
    let k = 0;
    timer.current = window.setInterval(() => {
      k++;
      setAt(k);
      fx.coin();
      if (k >= want && timer.current !== null) { clearInterval(timer.current); timer.current = null; }
    }, 650);
  };
  const order = R.pooledOrder === 'price' ? ['Lowest price', 'Highest number'] : ['Highest number', 'Lowest price'];
  return (
    <Page tag="Rush" title="Who sells: the cheapest dice go first" say={[
      <>Each customer buys from <b>every</b> stall that offered. Each die pays its own stall.</>,
      <>Dice not bought go back to their rack.</>,
    ]}>
      <p class="dl-ask">{`${SHE} wants ${plural(want, RUSH_FRUIT)}, up to $${pays} each.`}</p>
      <div class="dl-stalls">
        {RUSH_STALLS.map((st) => (
          <div class="dl-stall">
            <Who seat={st.seat} name={st.name} />
            <span class="dl-sd">
              {dice.filter((d) => d.seat === st.seat).map((d) => (
                <span class={`dl-sdie ${d.pick && d.pick <= at ? 'sold' : ''} ${at >= want && !d.pick ? 'back' : ''}`}>
                  <Gem f={RUSH_FRUIT} pos={d.n - 1} size={40} label={`${FRUIT[RUSH_FRUIT].name} showing ${d.n}`} />
                  {d.pick > 0 && d.pick <= at && <i class="dl-pick">{d.pick}</i>}
                </span>
              ))}
            </span>
            <b class="dl-ptag">${st.price}</b>
          </div>
        ))}
      </div>
      <div class="dl-rule">
        <button type="button" class="btn dl-play" data-a="learn-rush" onClick={play}>{at ? 'Play again' : 'Play the rush'}</button>
        <ol class="dl-ties" aria-label="The order a customer buys in">
          {[...order, 'Haggler perk', 'Earlier buyer'].map((x) => <li>{x}</li>)}
        </ol>
      </div>
    </Page>
  );
}

function CardPage() {
  const s = learnTable();
  const c = learnCustomer(s.config, 1, RUSH_CUSTOMER);
  const want = c.wants[0].qty;
  const res = rushResult(rushPicks(RUSH_STALLS, want, c.wants[0].max), want);
  return (
    <Page tag="Rush" title="Who keeps the card: the most dice sold" say={[
      <>Only when the <b>whole</b> card is filled. A part order pays cash, no stars.</>,
      <>Level on dice? Higher numbers sold, then lower total paid, then the <b>later</b> buyer.</>,
    ]}>
      <div class="dl-keep">
        <div class="dl-mid"><PosterCard s={s} c={c} /></div>
        <ul class="dl-res">
          {[...RUSH_STALLS].sort((a, b) => (res.sold[b.seat] ?? 0) - (res.sold[a.seat] ?? 0)).map((st) => {
            const n = res.sold[st.seat] ?? 0;
            const keeps = res.keeper === st.seat;
            return (
              <li class={keeps ? 'keeps' : n ? '' : 'none'}>
                <Who seat={st.seat} name={st.name} />
                <span class="dl-got">
                  <small>{n ? `sold ${n}` : 'sold 0, dice go back'}</small>
                  {n > 0 && <b>+${res.paid[st.seat]}</b>}
                  {keeps && <em>keeps the card <VpStars n={c.vp ?? 0} /></em>}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </Page>
  );
}

function NightPage() {
  const { kept, spoiled } = afterNight(NIGHT_BEFORE);
  return (
    <Page tag="Night" title="At night every die gets one day older" say={[
      <>Unsold dice stay on your rack and keep ageing. Below 1 a die spoils.</>,
      <>Before night: the evening, for favour cards and (Days 3 and 6) upgrades. The game explains these when they come.</>,
    ]}>
      <div class="dl-night">
        <div><small class="tk-label">Tonight</small><Rack stock={stockOf(NIGHT_BEFORE)} slots={4} size={34} label="Your rack tonight" /></div>
        <b class="dl-arrow" aria-hidden="true">↓ −1</b>
        <div><small class="tk-label">Tomorrow</small><Rack stock={stockOf(kept)} slots={4} size={34} label="Your rack tomorrow" />
          {spoiled > 0 && <p class="dl-spoil">{spoiled} spoiled and thrown away</p>}</div>
      </div>
      <div class="dl-nlist">
        <span><b>Market</b>cleared</span><span><b>Tomorrow</b>regular and lorry shown</span>
      </div>
    </Page>
  );
}

const PAGES = [GoalPage, DayPage, CustomerPage, DicePage, BuyPage, OfferPage, PricePage, RushPage, CardPage, NightPage];

// ---------- the frame ----------

function PracticeTab({ onPlay }: { onPlay: () => void }) {
  const [tips, setTips] = useState(true);
  return (
    <div class="dl-practice">
      <h2>Practise against the computers</h2>
      <p>Play a full 7-day game against computer rivals on this phone.</p>
      <div class="dl-faces" aria-hidden="true">{RIVALS.slice(1, 4).map((r) => <Face who={r.avatar} size={44} />)}</div>
      <Toggle on={tips} set={setTips} title="Show tips as I play" text="A short tip at each new step of your first day." />
      <p class="dl-hint">For a gentle start, tap each rival's level in the set-up until it says Easy.</p>
      <button class="btn primary wide" data-a="learn-practice" onClick={() => { if (tips) replayDiceTips(); onPlay(); }}>Start a practice game</button>
    </div>
  );
}

/**
 * The Dice Market's How to play. `start`: the tab it opens on (a game's menu opens the Quick ref). `onPlay`: what Start
 * playing does from Home (the set-up of a game against the computers); without it, in a game, the last page goes back
 * to the game and there is no Practice tab.
 */
export function DiceLearn({ onDone, onPlay, start = 'learn', inTab }: { onDone: () => void; onPlay?: () => void; start?: LearnTab; inTab?: boolean }) {
  const [tab, setTab] = useState<LearnTab>(start);
  const [i, setI] = useState(0);
  const main = useRef<HTMLElement>(null);
  const touch = useRef<number | null>(null);
  const tabs = TABS.filter((t) => t.id !== 'practice' || onPlay);
  const last = PAGES.length - 1;
  const go = (k: number) => { setI(Math.max(0, Math.min(last, k))); main.current?.scrollTo?.({ top: 0 }); };
  const pick = (t: LearnTab) => { fx.tap(); setTab(t); main.current?.scrollTo?.({ top: 0 }); };
  const play = () => { if (onPlay) onPlay(); else onDone(); };
  useEffect(() => {
    if (tab !== 'learn') return;
    const step = (d: number) => setI((k) => Math.max(0, Math.min(PAGES.length - 1, k + d)));
    const key = (e: KeyboardEvent) => { if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [tab]);
  const Now = PAGES[i];
  return (
    <div class={`page howto tk-page dl-frame${inTab ? ' howto-tab' : ''}`} data-a="guide">
      <header class="topbar">
        <button class="icon-btn" data-a="guide-done" onClick={onDone} aria-label="Close">✕</button>
        <div class="day"><b>How to play</b></div>
        {tab === 'learn' && i < last
          ? <button type="button" class="dl-skip" data-a="learn-skip" onClick={() => pick('ref')}>Skip</button>
          : <span class="muted">Dice Market</span>}
      </header>
      <nav class="ht-tabs dl-tabs" aria-label="How to play" role="tablist">
        {tabs.map((t) => <button type="button" role="tab" data-a={`learn-tab-${t.id}`} class={t.id === tab ? 'on' : ''} aria-selected={t.id === tab} onClick={() => pick(t.id)}>{t.label}</button>)}
      </nav>
      <main class={`scroll dl-main dl-${tab}`} ref={main}
        onTouchStart={(e) => { touch.current = e.touches[0]?.clientX ?? null; }}
        onTouchEnd={(e) => {
          const x0 = touch.current; touch.current = null;
          const x1 = e.changedTouches[0]?.clientX;
          if (tab !== 'learn' || x0 === null || x1 === undefined || Math.abs(x1 - x0) < 60) return;
          go(i + (x1 < x0 ? 1 : -1));
        }}>
        {tab === 'learn' && <Now key={i} />}
        {tab === 'ref' && <div class="pad"><DiceGuide /></div>}
        {tab === 'rules' && <div class="pad dl-rules" data-a="guide-full"><DiceHowTo /></div>}
        {tab === 'practice' && onPlay && <PracticeTab onPlay={onPlay} />}
      </main>
      {tab === 'learn' && (
        <footer class="ht-foot dl-foot">
          <div class="dl-prog" role="progressbar" aria-valuemin={1} aria-valuemax={PAGES.length} aria-valuenow={i + 1} aria-label={`Page ${i + 1} of ${PAGES.length}: ${LEARN_PAGES[i]}`}>
            {PAGES.map((_, k) => <button type="button" class={`dl-dot ${k < i ? 'done' : ''} ${k === i ? 'on' : ''}`} aria-label={`Page ${k + 1}: ${LEARN_PAGES[k]}`} onClick={() => go(k)} />)}
            <small>{i + 1} / {PAGES.length} · {LEARN_PAGES[i]}</small>
          </div>
          <div class="row2 dl-nav">
            <button class="btn ghost" data-a="learn-back" disabled={i === 0} onClick={() => { fx.tap(); go(i - 1); }}>← Back</button>
            {i < last
              ? <button class="btn primary" data-a="learn-next" onClick={() => { fx.tap(); go(i + 1); }}>Next →</button>
              : <button class="btn primary" data-a="learn-play" onClick={play}>{onPlay ? 'Start playing' : 'Back to the game'}</button>}
          </div>
        </footer>
      )}
      {tab !== 'learn' && (
        <footer class="ht-foot dl-foot">
          <div class="row2 dl-nav">
            {onPlay
              ? <><button class="btn ghost" data-a="guide-close" onClick={onDone}>Done</button><button class="btn primary" data-a="learn-play" onClick={play}>Start playing</button></>
              : <button class="btn primary" data-a="guide-close" onClick={onDone}>Back to the game</button>}
          </div>
        </footer>
      )}
    </div>
  );
}
