// PLAN-161: How to play for the Dice Market, in four parts under one set of tabs.
//   Learn        six pages, one story: Zara Zapp wants 3 watermelons; you buy them, offer them, price them, sell them in
//                the rush against Raj and Kiki, and see what is left age overnight. Drawn with the game's own pieces
//                (PosterCard, Gem, Rack, DiceCrates, FlipStrip). Your price on page 4 carries into the rush on page 5.
//   Quick ref    the day at a glance (DiceGuide.tsx), the page a game's menu opens on.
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
  learnCustomer, learnTable, rackAfter, rushPicks, rushResult, stallsAt, stockOf, type Dice,
} from './diceLearn';
import { PREF_DIE } from './diceMode';
import { PosterBack, PosterCard } from './dicePoster';
import { FlipStrip } from './diceSell';
import { fx } from './fx';
import { Gem, Rack, VpStar, VpStars } from './gem';
import { DiceHowTo } from './howtoDice';
import { Icon } from './icons';
import type { IconName } from './exchangeArt';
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

/** One page: its headline, then whatever its picture needs (each page lays itself out). */
function Page({ title, cls, children }: { title: string; cls: string; children: ComponentChildren }) {
  return (
    <section class={`dl-page ${cls}`} aria-label={title}>
      <h2 class="dl-title">{title}</h2>
      {children}
    </section>
  );
}

/** A short caption with its icon, set beside what it explains. */
function Say({ icon, children, cls = '' }: { icon?: IconName; children: ComponentChildren; cls?: string }) {
  return <p class={`dl-c ${cls}`}>{icon && <Icon name={icon} size={18} />}<span>{children}</span></p>;
}

/** A stall's name with its face and colour, as the table marks a stall. */
function Who({ seat, name }: { seat: number; name: string }) {
  return (
    <span class="dl-who" style={{ '--seat': seatColour(seat) }}>
      <Face who={seat === 0 ? RIVALS[0].avatar : avatarOf(name)} size={24} /><b>{name}</b>
    </span>
  );
}

/** The step's tag as the game draws it. */
const Step = ({ s }: { s: string }) => <b class="dp-step dl-tag">{s}</b>;

/** Dice standing in a row, each its own die. */
function Dice({ dice, size = 30 }: { dice: Dice; size?: number }) {
  return <span class="dl-row">{(Object.keys(dice) as FruitId[]).flatMap((f) => (dice[f] ?? []).map((n) => <Gem f={f} pos={n - 1} size={size} label={`${FRUIT[f].name} showing ${n}`} />))}</span>;
}

// ---------- 1 the goal ----------

function GoalPage() {
  const s = learnTable();
  const a = learnCustomer(s.config, 1, RUSH_CUSTOMER);
  const b = learnCustomer(s.config, 2, 'Ravi');
  const cash = 23;
  const fromCash = Math.floor(cash / R.cashPerStar);
  const total = (a.vp ?? 0) + (b.vp ?? 0) + fromCash;
  return (
    <Page title="Become the market champion!" cls="dl-p1">
      <div class="dl-goal">
        <div class="dl-won"><div class="dl-mini"><PosterCard s={s} c={a} /></div><i class="dl-stamp">Filled</i></div>
        <b class="dl-op">+</b>
        <div class="dl-won"><div class="dl-mini"><PosterCard s={s} c={b} /></div><i class="dl-stamp">Filled</i></div>
        <b class="dl-op">+</b>
        <div class="dl-cash" role="img" aria-label={`$${cash} left is ${fromCash} stars`}><b>${cash}</b><small>left</small><span><VpStars n={fromCash} /></span></div>
      </div>
      <p class="dl-sum" role="status"><span>= {total}</span><VpStar /><small>after Day 7</small></p>
      <div class="dl-caps">
        <Say icon="star">Fill a customer's <b>whole</b> order: keep their card and its stars.</Say>
        <Say icon="coin">Every <b>${R.cashPerStar}</b> left at the end is 1 more star.</Say>
        <Say icon="scales">Level on stars? Most cash wins.</Say>
      </div>
      <div class="dl-loop" aria-label="Every day">
        <small>Every day</small>
        <span>{CORE_STEPS.map((x, i) => <>{i > 0 && <i aria-hidden="true">→</i>}<Step s={x} /></>)}<i aria-hidden="true">↻</i></span>
        <small>for 7 days</small>
      </div>
    </Page>
  );
}

// ---------- 2 customers and dice ----------

function CustomerPage() {
  const s = learnTable();
  const c = learnCustomer(s.config, 1, RUSH_CUSTOMER);
  const back = learnCustomer(s.config, 2, CARD_CUSTOMER);
  const pref = prefOf(RUSH_CUSTOMER);
  const least = Number(PREF_DIE[pref].replace('+', ''));
  const fruits: FruitId[] = ['blueberry', 'watermelon', 'apple', 'mango'];
  return (
    <Page title="Know your customers" cls="dl-p2">
      <div class="dl-read">
        <div class="dl-anno"><PosterCard s={s} c={c} /></div>
        <ol class="dl-key">
          <li><b>1</b><span>Wants <b>{c.wants[0].qty} {WORD}</b>, one die each</span></li>
          <li><b>2</b><span>Pays up to <b>${c.wants[0].max}</b> a die</span></li>
          <li><b>3</b><span>Takes dice showing <b>{least} or more</b></span></li>
          <li><b>4</b><span><b>{c.vp} stars</b> for filling it all</span></li>
        </ol>
      </div>
      <div class="dl-dice">
        <p class="dl-lab">The number on a die is the <b>days it has left</b></p>
        <div class="dl-scale" role="list" aria-label="Freshness by number">
          {[4, 3, 2, 1].map((n) => (
            <span role="listitem" class={`dl-st ${n >= 3 ? 'fresh' : n === 2 ? 'okay' : 'soft'} ${n >= least ? 'takes' : ''}`}>
              <Gem f={RUSH_FRUIT} pos={n - 1} size={30} /><small>{n >= 3 ? 'Fresh' : n === 2 ? 'Okay' : 'Soft'}</small>
            </span>
          ))}
          <span role="listitem" class="dl-st gone"><span class="dl-x" aria-hidden="true">✕</span><small>0 Spoiled</small></span>
        </div>
        <p class="dl-takes" aria-hidden="true"><span>{SHE} takes these</span></p>
      </div>
      <div class="dl-arrive">
        <small class="dl-lab">Each fruit arrives at</small>
        {fruits.map((f) => <span><Gem f={f} pos={startsAt(f) - 1} size={34} label={`${FRUIT[f].name}: arrives showing ${startsAt(f)}`} /><small>{FRUIT[f].name}</small></span>)}
      </div>
      <div class="dl-notes">
        <span><span class="dl-back"><PosterBack c={back} /></span><small><b>Walk-ins</b> stay face down until buying ends</small></span>
        <span><Gem f="mango" pos={4} size={28} /><small><b>Green mango</b> (5, 4): sell it from 3</small></span>
      </div>
    </Page>
  );
}

// ---------- 3 buying ----------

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
  return (
    <Page title="Stock up!" cls="dl-p3">
      <div class="dl-limits">
        <span><b>{R.buy}</b><small>dice a day, at most</small></span>
        <span><b>{R.rack}</b><small>dice on your rack</small></span>
      </div>
      <div class="dl-buy">
        <DiceCrates s={s} p={0} market={market} lit={[RUSH_FRUIT]} onPick={() => run()} canPick={(f) => f === RUSH_FRUIT} why={() => `This time, ${WORD} for ${SHE}`} />
      </div>
      <div class="dl-flow" aria-hidden="true"><i class={n ? 'go' : ''}>↓</i><small>{n ? `${n} × ${FRUIT[RUSH_FRUIT].name.toLowerCase()} at $${cost}` : `${WORD} for ${SHE}`}</small></div>
      <div class="dl-rackrow">
        <div class="dl-rk"><small class="dl-lab">Your rack</small><Rack stock={stockOf(rack)} slots={R.rack} size={26} label="Your rack" /></div>
        <span class="dl-wallet" role="status" aria-label={`Cash $${cash}`}><small>Cash</small><b class={n ? 'down' : ''}>${cash}</b>{n > 0 && <small class="dl-was">was ${START_CASH}</small>}</span>
      </div>
      <div class="dl-caps">
        <Say icon="hourglass">From Day 2 the stall with the <b>least cash buys first</b>.</Say>
        <Say icon="moon">Fruit left at the market is <b>gone tonight</b>.</Say>
      </div>
      <button type="button" class="dl-replay" data-a="learn-buy" onClick={run}>↻ Replay</button>
    </Page>
  );
}

// ---------- 4 offer and price ----------

function OfferPricePage({ price, setPrice }: { price: number; setPrice: (v: number) => void }) {
  const [s] = useState(() => learnAtPrice());
  const c = learnCustomer(s.config, 1, RUSH_CUSTOMER);
  const pays = c.wants[0].max;
  return (
    <Page title="Pick your customers. Name your price." cls="dl-p4">
      <div class="dl-half">
        <h3 class="dl-sub"><b>A</b>Make your offer</h3>
        <div class="dl-offer">
          <div class="dl-from"><small class="dl-lab">Your rack</small><Dice dice={RACK_START} size={30} /><span class="dl-moving"><Dice dice={{ [RUSH_FRUIT]: BUY_DICE }} size={30} /></span></div>
          <i class="dl-arrow" aria-hidden="true">→</i>
          <div class="dl-to">
            <div class="dl-mini2"><PosterCard s={s} c={c} /></div>
            <div class="dl-tray"><Dice dice={{ [RUSH_FRUIT]: BUY_DICE }} size={26} /><b class="dl-each">${price} each</b></div>
          </div>
        </div>
        <Say icon="crate">Right fruit, fresh enough, no more than wanted. <b>One turn each, last buyer first</b>; rivals may offer to the same customer.</Say>
      </div>
      <div class="dl-half">
        <h3 class="dl-sub"><b>B</b>Set your price</h3>
        <div class="dl-price">
          <FlipStrip s={s} viewer={0} shared={false} mine={[RUSH_FRUIT]} prices={{ [RUSH_FRUIT]: price }} low={{ [RUSH_FRUIT]: pays }} onSet={(_f, x) => { fx.tap(); setPrice(x); }} />
        </div>
        <Say icon="tag"><b>One secret price per fruit</b>, the same for every customer. Above a card's price, that customer won't buy. All prices show at the rush.</Say>
      </div>
    </Page>
  );
}

// ---------- 5 the rush ----------

function RushPage({ price }: { price: number }) {
  const s = learnTable();
  const c = learnCustomer(s.config, 1, RUSH_CUSTOMER);
  const want = c.wants[0].qty;
  const pays = c.wants[0].max;
  const stalls = stallsAt(price);
  const dice = rushPicks(stalls, want, pays);
  const res = rushResult(dice, want);
  const [at, setAt] = useState(0);
  const timer = useRef<number | null>(null);
  const stop = () => { if (timer.current !== null) { clearInterval(timer.current); timer.current = null; } };
  const play = () => {
    stop();
    if (isReduced()) { setAt(want + 1); return; }
    setAt(0);
    let k = 0;
    timer.current = window.setInterval(() => { k++; setAt(k); if (k <= want) fx.coin(); else { fx.card(); stop(); } }, 750);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- plays when the page opens; Play again plays it again
  useEffect(() => { const t = window.setTimeout(play, 500); return () => { clearTimeout(t); stop(); }; }, [price]);
  const done = at > want;
  return (
    <Page title="Make the sale!" cls="dl-p5">
      <div class="dl-rhead">
        <div class="dl-mini3"><PosterCard s={s} c={c} /></div>
        <div>
          <p class="dl-ask"><b>{SHE}</b> wants {want} {WORD}, up to ${pays} each</p>
          <p class="dl-seq" aria-label={`Who sells: ${RUSH_ORDER.join(', then ')}`}><span class="dl-seqh">Buys in this order</span>{RUSH_ORDER.map((x, i) => <>{i > 0 && <i>→</i>}<b class={i === 0 ? 'top' : ''}>{x}</b></>)}</p>
        </div>
      </div>
      <div class="dl-stalls">
        {stalls.map((st) => {
          const keeps = done && res.keeper === st.seat;
          const sold = res.sold[st.seat] ?? 0;
          return (
            <div class={`dl-stall ${keeps ? 'keeps' : ''}`}>
              <Who seat={st.seat} name={st.name} />
              <b class="dl-ptag">${st.price}</b>
              <span class="dl-sd">
                {dice.filter((d) => d.seat === st.seat).map((d) => (
                  <span class={`dl-sdie ${d.pick && d.pick <= at ? 'sold' : ''} ${done && !d.pick ? 'back' : ''}`}>
                    <Gem f={RUSH_FRUIT} pos={d.n - 1} size={36} label={`${FRUIT[RUSH_FRUIT].name} showing ${d.n}`} />
                    {d.pick > 0 && d.pick <= at && <i class="dl-pick">{d.pick}</i>}
                  </span>
                ))}
              </span>
              <span class="dl-out">
                {done && (sold ? <b class="dl-cashin">+${res.paid[st.seat]}</b> : <small>dice go back</small>)}
                {keeps && <em class="dl-card"><VpStars n={c.vp ?? 0} /> card</em>}
              </span>
            </div>
          );
        })}
      </div>
      <div class="dl-two">
        <div><b class="dl-q"><Icon name="coin" size={16} />Who sells?</b><small>Cheapest dice first. Several stalls can sell; each die pays its own stall. Unsold dice go back.</small></div>
        <div><b class="dl-q"><Icon name="star" size={16} />Who keeps the card?</b><small>Only a <b>filled</b> order: the stall that sold the <b>most dice</b>. Part order: cash, no stars.</small></div>
      </div>
      <p class="dl-tie">Card tie: {KEEP_ORDER.slice(1).join(' → ')}</p>
      <button type="button" class="btn dl-play" data-a="learn-rush" onClick={play}>{at ? '↻ Play again' : 'Play the rush'}</button>
    </Page>
  );
}

// ---------- 6 night ----------

function NightPage({ price }: { price: number }) {
  const c = learnCustomer(learnTable().config, 1, RUSH_CUSTOMER);
  const before = rackAfter(rushPicks(stallsAt(price), c.wants[0].qty, c.wants[0].max));
  const { kept, spoiled } = afterNight(before);
  return (
    <Page title="Tomorrow is another market day!" cls="dl-p6">
      <div class="dl-night">
        <div class="dl-nb"><small class="dl-lab"><Icon name="moon" size={16} />Your rack tonight</small><Rack stock={stockOf(before)} slots={4} size={38} label="Your rack tonight" /></div>
        <p class="dl-minus" aria-hidden="true"><b>−1</b> every die</p>
        <div class="dl-nb"><small class="dl-lab"><Icon name="sun" size={16} />Tomorrow morning</small><Rack stock={stockOf(kept)} slots={4} size={38} label="Your rack tomorrow" /></div>
        {spoiled > 0 && <p class="dl-spoil">✕ {spoiled} spoiled: thrown away</p>}
      </div>
      <div class="dl-caps">
        <Say icon="crate">Unsold fruit <b>stays on your rack</b> and keeps ageing.</Say>
        <Say icon="sun">Each morning: new customers, a new event and a fresh lorry.</Say>
      </div>
      <div class="dl-later">
        <small class="dl-lab">Along the way</small>
        <span><Icon name="fv_priority" size={20} />Favour cards</span>
        <span><Icon name="handcart" size={20} />Upgrades</span>
        <span><Icon name="signboard" size={20} />Standing orders</span>
        <small class="dl-later-n">The game explains each when it comes.</small>
      </div>
      <p class="dl-motto">Buy smart. Price wisely. Win customers.</p>
    </Page>
  );
}

const PAGES = 6;

// ---------- the frame ----------

function PracticeTab({ onPlay }: { onPlay: () => void }) {
  const [tips, setTips] = useState(true);
  return (
    <div class="dl-practice">
      <div class="dl-faces" aria-hidden="true">{RIVALS.slice(1, 4).map((r) => <Face who={r.avatar} size={56} />)}</div>
      <h2>Ready for a practice game?</h2>
      <p>A full 7-day game against the computers on this phone.</p>
      <button class="btn primary wide dl-go" data-a="learn-practice" onClick={() => { if (tips) replayDiceTips(); onPlay(); }}>Start practice game</button>
      <Toggle on={tips} set={setTips} title="Tips as I play" text="A short tip at each new step." />
      <p class="dl-hint">Tip: in the set-up, tap a rival's level to make it Easy.</p>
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
  const [price, setPrice] = useState(YOUR_PRICE);
  const main = useRef<HTMLElement>(null);
  const touch = useRef<number | null>(null);
  const tabs = TABS.filter((t) => t.id !== 'practice' || onPlay);
  const last = PAGES - 1;
  const go = (k: number) => { setI(Math.max(0, Math.min(last, k))); main.current?.scrollTo?.({ top: 0 }); };
  const pick = (t: LearnTab) => { fx.tap(); setTab(t); main.current?.scrollTo?.({ top: 0 }); };
  const play = () => { if (onPlay) onPlay(); else onDone(); };
  useEffect(() => {
    if (tab !== 'learn') return;
    const step = (d: number) => setI((k) => Math.max(0, Math.min(PAGES - 1, k + d)));
    const key = (e: KeyboardEvent) => { if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [tab]);
  // the price you set on page 4 is the one the rush and the night use, within what the engine lets you ask
  const [max] = useState(() => fruitPriceMax(learnAtPrice(), 0, RUSH_FRUIT));
  const setP = (v: number) => setPrice(Math.max(R.minAsk, Math.min(max, v)));
  const page = [<GoalPage />, <CustomerPage />, <BuyPage />, <OfferPricePage price={price} setPrice={setP} />, <RushPage price={price} />, <NightPage price={price} />][i];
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
      <main class={`scroll dl-main dl-tab-${tab}`} ref={main}
        onTouchStart={(e) => { touch.current = e.touches[0]?.clientX ?? null; }}
        onTouchEnd={(e) => {
          const x0 = touch.current; touch.current = null;
          const x1 = e.changedTouches[0]?.clientX;
          if (tab !== 'learn' || x0 === null || x1 === undefined || Math.abs(x1 - x0) < 60) return;
          go(i + (x1 < x0 ? 1 : -1));
        }}>
        {tab === 'learn' && <div key={i} class="dl-wrap">{page}</div>}
        {tab === 'ref' && <div class="pad"><DiceGuide /></div>}
        {tab === 'rules' && <div class="pad dl-rules" data-a="guide-full"><DiceHowTo /></div>}
        {tab === 'practice' && onPlay && <PracticeTab onPlay={onPlay} />}
      </main>
      {tab === 'learn' && (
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
      {tab !== 'learn' && (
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
