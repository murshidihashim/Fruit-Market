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
import { DiceGuide, startsAt } from './DiceGuide';
import {
  BUY_DICE, LEARN_PAGES, RACK_START, RUSH_CUSTOMER, RUSH_FRUIT, RUSH_STALLS, START_CASH, YOUR_PRICE, afterNight, learnAtPrice,
  learnCustomer, learnTable, rackAfter, rushPicks, rushResult, saleStory, stallsAt, stockOf, type Dice,
} from './diceLearn';
import { PREF_DIE } from './diceMode';
import { PosterCard } from './dicePoster';
import { FlipStrip } from './diceSell';
import { fx } from './fx';
import { Gem, Rack, VpStars } from './gem';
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
const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
const WORD = FRUIT[RUSH_FRUIT].plural.toLowerCase();
const ONE = FRUIT[RUSH_FRUIT].name.toLowerCase();

/** One page: the headline, the story's first lines, the demonstration with what happens, then the smaller print. */
function Page({ title, cls, lead, show, more }: { title: string; cls: string; lead: ComponentChildren; show: ComponentChildren; more?: ComponentChildren }) {
  return (
    <section class={`dl-page ${cls}`} aria-label={title}>
      <header class="dl-head"><h2 class="dl-title">{title}</h2><div class="dl-lead">{lead}</div></header>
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

// ---------- 1 run your own fruit stall ----------

function StallPage() {
  const s = learnTable();
  const a = learnCustomer(s.config, 1, RUSH_CUSTOMER);
  const b = learnCustomer(s.config, 2, 'Ravi');
  return (
    <Page title="Run your own fruit stall" cls="dl-p1"
      lead={<p>You have 7 days to buy fruit, serve customers and earn stars. The stall with the most stars wins.</p>}
      show={<>
        <div class="dl-eq" role="img" aria-label={`Two customer cards you kept: ${a.vp} stars and ${b.vp} stars`}>
          <figure><div class="dl-c1"><PosterCard s={s} c={a} /></div><figcaption><VpStars n={a.vp ?? 0} /></figcaption></figure>
          <figure><div class="dl-c1"><PosterCard s={s} c={b} /></div><figcaption><VpStars n={b.vp ?? 0} /></figcaption></figure>
        </div>
        <p class="dl-say">Each customer card shows its stars. Fill a customer's whole order and the card is yours to keep.</p>
      </>}
      more={<>
        <p>Leftover cash counts too. At the end, every ${R.cashPerStar} you still have is worth one more star. If two stalls have the same stars, the one with more cash wins.</p>
        <p>Let's play through your first day.</p>
      </>} />
  );
}

// ---------- 2 meet your first customer ----------

function CustomerPage() {
  const s = learnTable();
  const c = learnCustomer(s.config, 1, RUSH_CUSTOMER);
  const least = Number(PREF_DIE[prefOf(RUSH_CUSTOMER)].replace('+', ''));
  const fruits: FruitId[] = ['blueberry', 'watermelon', 'apple', 'mango'];
  return (
    <Page title="Meet your first customer" cls="dl-p2"
      lead={<p>This is {HER}. She wants {count(c.wants[0].qty)} {WORD}. She'll pay up to ${c.wants[0].max} each, as long as they're fresh enough.</p>}
      show={<>
        <div class="dl-read">
          <div class="dl-anno"><PosterCard s={s} c={c} /></div>
          <ol class="dl-key">
            <li><b>1</b><span>{cap(count(c.wants[0].qty))} {WORD}</span></li>
            <li><b>2</b><span>Up to ${c.wants[0].max} each</span></li>
            <li><b>3</b><span>Fresh enough: {least} or more</span></li>
            <li><b>4</b><span>{c.vp} stars if you fill her order</span></li>
          </ol>
        </div>
        <p class="dl-say">Each piece of fruit is a die, and its number is the days it has left. {HER}'s card says {least}+, so any {ONE} showing {least} or more will do.</p>
        <div class="dl-scale" role="list" aria-label="Freshness by number">
          {[4, 3, 2, 1].map((n) => (
            <span role="listitem" class={`dl-st ${n >= 3 ? 'fresh' : n === 2 ? 'okay' : 'soft'} ${n >= least ? 'takes' : 'no'}`}>
              <Gem f={RUSH_FRUIT} pos={n - 1} size={30} /><small>{n >= least ? 'She takes it' : 'Too old'}</small>
            </span>
          ))}
        </div>
      </>}
      more={<>
        <div class="dl-arrive" aria-label="Each fruit arrives at its top number">
          <small>New fruit starts at</small>
          {fruits.map((f) => <span><Gem f={f} pos={startsAt(f) - 1} size={26} label={`${FRUIT[f].name}: arrives showing ${startsAt(f)}`} /><small>{FRUIT[f].name}</small></span>)}
        </div>
        <p>3 or more is Fresh, 2 is Okay, 1 is Soft. Mangoes arrive green and sell from {FRUIT.mango.ripe.length}. Walk-in customers stay face down until buying is over.</p>
        <p class="dl-next">You don't have any {WORD} yet. Let's go to the market.</p>
      </>} />
  );
}

// ---------- 3 let's buy some fruit ----------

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
    <Page title="Let's buy some fruit" cls="dl-p3"
      lead={<p>{cap(FRUIT[RUSH_FRUIT].plural)} cost ${cost} each today. Let's buy {count(BUY_DICE.length)} for ${total}.</p>}
      show={<>
        <div class="dl-buy">
          <DiceCrates s={s} p={0} market={market} lit={[RUSH_FRUIT]} onPick={() => run()} canPick={(f) => f === RUSH_FRUIT} why={() => `This time, ${WORD} for ${HER}`} />
        </div>
        <div class="dl-rackrow">
          <div class="dl-rk">
            <p class="dl-h3">Your rack</p>
            <Rack stock={stockOf(rack)} slots={R.rack} size={30} label="Your rack" />
          </div>
          <div class="dl-wallet" aria-label={`Cash $${cash}`}><small>Cash</small><b class={n ? 'down' : ''}>${cash}</b></div>
        </div>
        <p class="dl-say">You started the day with ${START_CASH}, so after paying ${total} you have ${START_CASH - total} left. Your {WORD} show {BUY_DICE[0]}, so they're as fresh as they come.</p>
      </>}
      more={<>
        <p>On your turn you can buy up to {R.buy} dice, and your rack holds {R.rack}. Today you bought first. From Day 2, whoever has the least cash buys first. Fruit nobody buys is cleared away at night.</p>
        <p class="dl-next">Now you've got {HER}'s {WORD}. Time to offer them to her. <button type="button" class="dl-replay" data-a="learn-buy" onClick={run}>↻ Watch again</button></p>
      </>} />
  );
}

// ---------- 4 make Zara an offer ----------

function OfferPricePage({ price, setPrice }: { price: number; setPrice: (v: number) => void }) {
  const [s] = useState(() => learnAtPrice());
  const c = learnCustomer(s.config, 1, RUSH_CUSTOMER);
  const pays = c.wants[0].max;
  const order = [...RUSH_STALLS].reverse().map((st) => (st.seat === 0 ? 'you' : st.name));
  return (
    <Page title={`Make ${HER} an offer`} cls="dl-p4"
      lead={<p>Put your {WORD} on {HER}'s card. Other stalls can offer theirs too.</p>}
      show={<>
        <div class="dl-chain">
          <div class="dl-ch">
            <p class="dl-h3">Your rack</p>
            <div class="dl-from"><span class="dl-moving"><Dice dice={{ [RUSH_FRUIT]: BUY_DICE }} size={28} /></span></div>
          </div>
          <i class="dl-arrow" aria-hidden="true">→</i>
          <div class="dl-ch">
            <p class="dl-h3">{HER}'s card</p>
            <div class="dl-to">
              <div class="dl-c4"><PosterCard s={s} c={c} /></div>
              <div class="dl-tray"><Dice dice={{ [RUSH_FRUIT]: BUY_DICE }} size={28} /></div>
            </div>
          </div>
        </div>
        <p class="dl-say">{HER} will pay up to ${pays}, but someone else might offer a better price. {price === YOUR_PRICE ? `Let's ask for $${price}.` : `You're asking $${price}.`}</p>
        <div class="dl-price">
          <FlipStrip s={s} viewer={0} shared={false} mine={[RUSH_FRUIT]} prices={{ [RUSH_FRUIT]: price }} low={{ [RUSH_FRUIT]: pays }} onSet={(_f, x) => { fx.tap(); setPrice(x); }} />
        </div>
      </>}
      more={<>
        <p>You choose one price for each fruit and use it for every customer you offered that fruit to. Raj and Kiki choose theirs too, and nobody sees anyone else's price until the customers arrive. Ask more than a customer will pay and they won't buy from you.</p>
        <p>Each stall makes all its offers in one turn, starting with whoever bought last. Today that means {order[0]} goes first, then {order.slice(1).join(', then ')}.</p>
      </>} />
  );
}

// ---------- 5 the customers are here ----------

function RushPage({ price }: { price: number }) {
  const s = learnTable();
  const c = learnCustomer(s.config, 1, RUSH_CUSTOMER);
  const want = c.wants[0].qty;
  const pays = c.wants[0].max;
  const stalls = stallsAt(price);
  const dice = rushPicks(stalls, want, pays);
  const res = rushResult(dice, want);
  const story = saleStory(stalls, dice, want, c.vp ?? 0, HER);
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
  // eslint-disable-next-line react-hooks/exhaustive-deps -- plays when the page opens; Watch again plays it again
  useEffect(() => { const t = window.setTimeout(play, 500); return () => { clearTimeout(t); stop(); }; }, [price]);
  const done = at > want;
  const keeper = stalls.find((st) => st.seat === res.keeper);
  return (
    <Page title="The customers are here!" cls="dl-p5"
      lead={<p>Everyone's prices are shown at once. {HER} buys the cheapest {WORD} first.</p>}
      show={<>
        <div class="dl-sales">
          {rows.map((st) => {
            const mine = dice.filter((d) => d.seat === st.seat);
            const sold = res.sold[st.seat] ?? 0;
            return (
              <div class={`dl-sale ${done && !sold ? 'none' : ''} ${done && keeper === st ? 'keeps' : ''}`}>
                <Who seat={st.seat} name={st.name} size={24} />
                <b class="dl-ptag">${st.price}</b>
                <span class="dl-sd">
                  {mine.map((d) => (
                    <span class={`dl-sdie ${d.pick && d.pick <= at ? 'sold' : ''} ${done && !d.pick ? 'back' : ''}`}>
                      <Gem f={RUSH_FRUIT} pos={d.n - 1} size={28} label={`${FRUIT[RUSH_FRUIT].name} showing ${d.n}`} />
                      {d.pick > 0 && d.pick <= at && <i class="dl-pick">{d.pick}</i>}
                    </span>
                  ))}
                </span>
                <span class="dl-out">{done && (sold ? <b>+${res.paid[st.seat]}</b> : <small>not needed</small>)}{done && keeper === st && <em><VpStars n={c.vp ?? 0} /></em>}</span>
              </div>
            );
          })}
        </div>
        <div class="dl-story" role="status">{story.sold.map((x) => <p>{x}</p>)}</div>
        <p class={`dl-say dl-card ${done ? 'on' : ''}`}>{story.card}</p>
        <p class="dl-cash-stars">{story.earned}</p>
      </>}
      more={<>
        <p>If her order hadn't been filled, she'd still pay for what she bought, but nobody would get her card. Fruit she doesn't buy goes back to its stall.</p>
        <div class="dl-ties-row">
          <details class="dl-ties">
            <summary>What if there's a tie?</summary>
            <p>When prices are equal, she picks the fresher fruit first, then the stall with the Haggler perk, then the stall that bought earlier.</p>
            <p>When two stalls sell her the same amount, the card goes to the one whose fruit was fresher, then the one paid less in total, then the one that bought later.</p>
          </details>
          <button type="button" class="dl-replay" data-a="learn-rush" onClick={play}>↻ Watch again</button>
        </div>
      </>} />
  );
}

// ---------- 6 time to close your stall ----------

function NightPage({ price }: { price: number }) {
  const c = learnCustomer(learnTable().config, 1, RUSH_CUSTOMER);
  const stalls = stallsAt(price);
  const dice = rushPicks(stalls, c.wants[0].qty, c.wants[0].max);
  const res = rushResult(dice, c.wants[0].qty);
  const before = rackAfter(dice);
  const { kept } = afterNight(before);
  const left = (before[RUSH_FRUIT] ?? []).length;
  const top = before[RUSH_FRUIT]?.[0] ?? 0;
  const cash = START_CASH - BUY_DICE.length * buyCost(learnTable(), 0, RUSH_FRUIT, BUY_DICE[0] - 1) + (res.paid[0] ?? 0);
  const stars = res.keeper === 0 ? c.vp ?? 0 : 0;
  return (
    <Page title="Time to close your stall" cls="dl-p6"
      lead={left
        ? <p>You have {count(left)} {left === 1 ? ONE : WORD} left. Keep {left === 1 ? 'it' : 'them'} for tomorrow, but remember that fruit gets older every night.</p>
        : <p>You sold every {ONE}, so your rack is empty tonight. Fruit you keep gets older every night.</p>}
      show={<>
        <div class="dl-night">
          <div class="dl-nb"><p class="dl-h3">Tonight</p><Rack stock={stockOf(before)} slots={2} size={46} label="Your rack tonight" /></div>
          <i class="dl-arrow" aria-hidden="true">→</i>
          <div class="dl-nb"><p class="dl-h3">Tomorrow</p><Rack stock={stockOf(kept)} slots={2} size={46} label="Your rack tomorrow" /></div>
        </div>
        {left > 0 && top > 1 && (
          <div class="dl-future" aria-label={`If nobody buys it, it spoils in ${top - 1} more nights`}>
            <small>If nobody buys it</small>{Array.from({ length: top - 1 }, (_, k) => top - 1 - k).map((n) => <Gem f={RUSH_FRUIT} pos={n - 1} size={28} />)}<span class="dl-x" aria-hidden="true">✕</span>
          </div>
        )}
        <p class="dl-say">{left ? `Your fruit gets one day older overnight, so that ${top} becomes a ${top - 1}. If nobody buys it, it spoils in ${top - 1} more nights. Throw away any fruit that reaches zero.` : 'Your fruit gets one day older overnight. Throw away any fruit that reaches zero.'}</p>
        <p class="dl-tally">You end your first day with <b>${cash}</b> and <b>{stars} {stars === 1 ? 'star' : 'stars'}</b>.</p>
      </>}
      more={<>
        <p>Tomorrow morning brings new customers, a new event and fresh fruit at the market.</p>
        <p>Some evenings you can also play favour cards, build upgrades or bid on a big standing order. The game explains each one when it comes up.</p>
        <p class="dl-end">Ready to open your stall?</p>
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
  const page = [<StallPage />, <CustomerPage />, <BuyPage />, <OfferPricePage price={price} setPrice={setP} />, <RushPage price={price} />, <NightPage price={price} />][i];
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
