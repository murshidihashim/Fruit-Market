// The final results (PLAN-086, board "Results"; PLAN-113, the redesigned market style): who won, every stall as a
// tile with its awning, portrait and cash in finishing order; your best sale on the customer's own card; the stamps
// this game earned landing on your card; then a reward earned this game on your stall with "Wear it" (or the next
// reward, drawn as it will look); the "close" lines, and a large Rematch. Further down: the Daily market board, the
// cash day by day and your best moments.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { CUSTOMER_CARDS, JUICE_VALUE, lookOf } from '../../../engine/data';
import { cashLeft, cashPerStar, cashStars, diceOn, marketDaysOn, places, ranking, starsOf, starsOn, vpOf, winners, type GameState } from '../../../engine/game';
import { gameRecap } from '../../../engine/story';
import { lookById, partsOf, tagOf, titleOf, type Look, type LookSet } from '../../../net/looks';
import { TIER_NAME, customersServed } from '../../achievements';
import * as A from '../../anim';
import { Face } from '../../art';
import { shopScene } from '../../deckArt';
import '../../diceResults.css';
import { useTabletop } from '../../tabletop/preference';
import { coinFace } from '../../tabletop/assets';
import { printCard } from '../../tabletop/printIndex';
import '../../portrait/later.css';
import { fx, playSound } from '../../fx';
import { PropSprite, RoofBand } from '../../icons';
import { achievementFor, syncLooks, toggleLook, worn, wornIn, wornSounds } from '../../looks';
import { finishGame, LEAGUE, snapshot, type GameSummary } from '../../progress';
import { stageByNo } from '../../campaign';
import { resultsLabel } from '../../modes';
import { bestSale, bestSaleDay, bestSaleWords, shownLook } from '../../progressView';
import { FramedFace, LookSwatch, Pip, PriceTag, StampGrid, myColour, onWord, shownAvatar } from '../../stampCard';
import { cardSize, closeLines, nextReward, rankOf, rewardAt, rewardBuilt, stampsToReach, MAX_LEVEL, type CloseLine } from '../../stamps';
import { Awning, SEAT_COLOURS } from '../../table';
import { Ticket } from '../../ticket';
import { StageEnd } from '../../StageMoment';
import { VpStar, VpStars } from '../../gem';
import { DailyResult } from './DailyResult';
import { SprintResult } from '../../Sprint';
import { LEAGUE_TO_SPRINT } from '../../playMenu';
import { decisiveMoment, noSalesLine } from '../resultsWords';
import { LINK_COPIED, NOT_COPIED, copyText } from '../../share';

/** Every stall's cash at the end of each day, so you can see where the game was won. */
function CashChart({ s, viewer, named }: { s: GameState; viewer: number; named?: boolean }) {
  const h = s.history ?? [];
  if (h.length < 2) return null;
  const W = 300, H = 110, P = 8;
  const max = Math.max(1, ...h.flatMap((d) => d.cash));
  const x = (i: number) => P + ((W - 2 * P) * i) / (h.length - 1);
  const y = (v: number) => H - P - ((H - 2 * P) * v) / max;
  return (
    <div class="sbk-box cash-chart">
      <span class="sbk-lab">Cash, day by day</span>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Each stall's cash at the end of each day">
        {s.players.map((_, i) => <polyline fill="none" stroke-linejoin="round" stroke={SEAT_COLOURS[i % SEAT_COLOURS.length]} stroke-width={i === viewer ? 4 : 2.5} points={h.map((d, k) => `${x(k)},${y(d.cash[i])}`).join(' ')} />)}
      </svg>
      <div class="sbk-key">{s.players.map((pl, i) => <span><i aria-hidden="true" style={{ background: SEAT_COLOURS[i % SEAT_COLOURS.length] }} />{i === viewer && !named ? 'You' : pl.name}</span>)}</div>
    </div>
  );
}

const RANKS = ['1ST', '2ND', '3RD', '4TH', '5TH', '6TH'];
const LEVEL_WORD = { easy: 'Easy', normal: 'Normal', hard: 'Hard' } as const;

/**
 * REP-140 B-14: a Pass & Play game, several people at one phone (offline, two or more people at the table). Its results
 * name every player in the count and never say "you"; every other mode speaks to the person (or this phone's owner).
 */
export const namedResults = (s: GameState, online?: boolean): boolean => !online && s.players.filter((p) => p.kind === 'human').length > 1;

/**
 * The words of the final count for one viewer. Rules 18: most cash wins, then most fruit sold; stalls still level
 * share the win and the place (there is no seat-number tie-break), so 1ST can be printed on more than one stall.
 * `named` (Pass & Play, REP-140 B-14): the words name the players, with no "you" or "I".
 */
export function finishWords(s: GameState, viewer: number, named = false): { win: boolean; shared: boolean; headline: string; margin: string; medals: string[]; mine: string } {
  const order = ranking(s);
  const first = winners(s);
  const place = places(s);
  const win = !named && first.includes(viewer);
  const shared = first.length > 1;
  const champ = s.players[win ? viewer : order[0]];
  const gap = order.length > 1 ? champ.cash - s.players[order[1]].cash : 0;
  const others = first.filter((i) => i !== viewer).map((i) => s.players[i].name);
  const sharers = first.map((i) => s.players[i].name);
  const both = sharers.join(' and ');
  return {
    win, shared,
    // The plain form, no exclamation mark (PLAN-090): the page's own style sets the headline in capitals.
    headline: shared ? (win ? `You share the win with ${others.join(' and ')}` : `${both} share the win`) : win ? 'You win' : `${champ.name} wins`,
    margin: diceOn(s.config) ? diceMargin(s, order, shared) : shared ? 'Level on cash and on fruit sold.' : gap === 0 ? 'Tied on cash, so fruit sold decided it.' : `By $${gap}.`,
    medals: place.map((k) => RANKS[k - 1]),
    mine: named ? (shared ? `${both} shared the win` : `${champ.name} won`)
      : win ? (shared ? 'I shared the win' : 'I won') : `I came ${RANKS[place[viewer] - 1].toLowerCase()}`,
  };
}

/** Dice Market 2.0: how the game was decided, in the mode's own count: stars first, then cash; then the win is shared.
 *  PLAN-149: the stars are the customers' and the ones leftover cash turned into (`starsOf`); the cash that breaks a
 *  tie is what is left over after that (`cashLeft`). */
export function diceMargin(s: GameState, order: number[], shared: boolean): string {
  // PLAN-169: without stars, cash is the score.
  if (!starsOn(s.config)) {
    if (shared) return 'Level on cash.';
    return order.length < 2 ? '' : `By $${s.players[order[0]].cash - s.players[order[1]].cash}.`;
  }
  const counted = cashPerStar(s) > 0;
  if (shared) return counted ? 'Level on stars and on the cash left over.' : 'Level on stars and on cash.';
  if (order.length < 2) return '';
  const stars = starsOf(s, order[0]) - starsOf(s, order[1]);
  if (stars > 0) return `By ${stars} ${stars === 1 ? 'star' : 'stars'}.`;
  const cash = cashLeft(s, order[0]) - cashLeft(s, order[1]);
  return counted ? `Level on stars, so the cash left over decided it: by $${cash}.` : `Level on stars, so cash decided it: by $${cash}.`;
}

/** PLAN-149: the stars a stall has from standing orders it delivered in full (they are among its cards' stars). */
export function orderStars(s: GameState, p: number): number {
  return (s.players[p]?.cards ?? []).reduce((a, c) => a + (c.order ? c.vp : 0), 0);
}
/** PLAN-149: did this game have standing orders to win stars from? (Then every score names that part, even at 0.) */
export const ordersCounted = (s: GameState): boolean => diceOn(s.config) && (marketDaysOn(s) || s.players.some((_, p) => orderStars(s, p) > 0));

/** PLAN-149: a stall's final stars in words, both parts: "9 stars: 7 from customers, 2 from $24 ($4 left over)". Where
 *  cash is not counted (an older finished game, or the rule switched off): "7 stars, $24". */
export function diceCount(s: GameState, p: number): string {
  const all = starsOf(s, p);
  const word = (n: number) => `${n} ${n === 1 ? 'star' : 'stars'}`;
  const cash = s.players[p].cash;
  if (!starsOn(s.config)) return `$${cash}`; // PLAN-169
  if (cashPerStar(s) <= 0 || s.phase !== 'over') return `${word(all)}, $${cash}`;
  const orders = orderStars(s, p);
  return `${word(all)}: ${vpOf(s, p) - orders} from customers, ${ordersCounted(s) ? `${orders} from orders, ` : ''}${cashStars(s, p)} from $${cash} ($${cashLeft(s, p)} left over)`;
}

/** Dice Market 2.0: a stall's game in a few numbers, from the days' rush results. PLAN-185 (the audit's 25 against 24):
 *  under the pooled rule several stalls sell to one customer, so a stall's dice sold are the dice it really sold there
 *  (`sales`), whoever keeps the card; an offer it sold nothing from is lost; a card it sold to but did not keep whole
 *  is a part order. (Before PLAN-150 one stall sold to each customer, the one `winner`.) */
export function diceGameNumbers(s: GameState, p: number): { cards: number; part: number; dice: number; lost: number } {
  const days = (s.history ?? []).map((d) => d.rush ?? []);
  let cards = 0, part = 0, dice = 0, lost = 0;
  for (const day of days) for (const c of day) {
    const mine = c.offers.find((o) => o.player === p);
    if (!mine) continue;
    const sold = c.sales ? c.sales.find((x) => x.player === p)?.dice.length ?? 0 : c.winner === p ? mine.count : 0;
    if (!sold) { lost++; continue; }
    dice += sold;
    if (c.winner === p && c.complete) cards++; else part++;
  }
  return { cards, part, dice, lost };
}

/** PLAN-185 (UX review 24): the end of a Dice game for the stall on this phone: the winner and the margin, and the day
 *  the lead last changed hands with that day's best sales. Null for a shared phone or a game without days. */
export function diceFinish(s: GameState, me: number): { head: string; turn: string; best: string[] } | null {
  const hist = s.history ?? [];
  if (!hist.length) return null;
  const order = ranking(s);
  const top = order[0];
  const second = order[1];
  const margin = second === undefined ? 0 : s.players[top].cash - s.players[second].cash;
  const name = (p: number) => (p === me ? 'You' : s.players[p]?.name ?? 'A stall');
  const head = margin === 0 ? 'A shared win on cash' : `${name(top)} ${top === me ? 'win' : 'wins'} by $${margin}`;
  // the last day the leader at the close of the day changed
  let lead = -1, day = 0;
  for (const h of hist) {
    const best = h.cash.indexOf(Math.max(...h.cash));
    if (best !== lead) { lead = best; day = h.day; }
  }
  const h = hist.find((x) => x.day === day);
  const sales = (h?.rush ?? []).flatMap((r) => (r.sales ?? []).filter((x) => x.player === top).map((x) => ({ name: lookOf(r.name).title, cash: x.paid + x.juice + x.premium + (x.stand ?? 0) + (x.taste ?? 0) })));
  const total = sales.reduce((a, x) => a + x.cash, 0);
  const turn = day <= 1 ? `${name(top)} led from Day 1.` : `${name(top)} took the lead for good on Day ${day}${total ? ` with $${total} in sales` : ''}.`;
  return { head, turn, best: sales.sort((a, b) => b.cash - a.cash).slice(0, 3).map((x) => `${x.name} · $${x.cash}`) };
}

function PortraitFinish({s,owner,named,headline,margin}: {
  s: GameState; owner: number; named: boolean; headline: string; margin: string;
}) {
  const first = winners(s);
  const place = places(s);
  const cash = s.players[first[0]].cash;
  const coins: number[] = [];
  let left = cash;
  for (const value of [50,10,5,1]) {
    while (left >= value && coins.length < 12) { coins.push(value); left -= value; }
  }
  const label = (i:number) => !named && i === owner ? 'You' : s.players[i].name;
  const lead = first.length === 2 ? first.map(label).join(' and ') + ' win' : headline;
  return <div class="pt-finish" data-a="dice-top">
    <b>Day {s.day} / Final cash</b>
    <div class="pt-champs">
      {first.map((i,j) => {
        const print = printCard('shopkeeper',s.players[i].avatar);
        return print ? <img class="pt-print" src={print} alt={label(i)}
          style={{width: first.length > 2 ? 95/first.length + '%' : first.length === 1 ? '49%' : '45%', rotate: first.length === 1 ? '-4deg' : j % 2 ? '9deg' : '-9deg'}} />
          : <Face who={s.players[i].avatar} size={90} />;
      })}
    </div>
    <div class="pt-medals" aria-hidden="true">{coins.map(n => <img src={coinFace(n)} alt="" />)}</div>
    <div class="pt-wins">
      <div aria-hidden="true">{Array.from({length:13}, () => <i />)}</div>
      <h2>{lead}!</h2>
      <strong>${cash}{first.length > 1 && ' each'}</strong>
      <p>{first.length > 1 ? 'Tied for the most cash.' : margin}</p>
      <ol aria-label="Remaining places">{ranking(s).filter(i => !first.includes(i)).map(i =>
        <li>{place[i]}. {label(i)} · ${s.players[i].cash}</li>)}</ol>
    </div>
  </div>;
}

/**
 * PLAN-186 (the owner's UX mockups, frame 24): the top of a Dice game's results for the stall on this phone. A dark
 * band ("Market closed / Day 7"), the winner's shop, the headline and your stall, every stall's place and cash, then
 * when the lead last changed hands (green) and that day's best sales. The places' cards, the scores and the chart
 * follow as before.
 */
function DiceTop({ s, owner, headline }: { s: GameState; owner: number; headline: string }) {
  const order = ranking(s);
  const place = places(s);
  const art = shopScene(s.players[order[0]]?.avatar ?? '');
  const word = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][s.config.days] ?? String(s.config.days);
  return (
    <div class="dr-top" data-a="dice-top">
      <div class="dr-band">Market closed <i>/</i> Day {s.config.days}</div>
      {art && <img class="dr-art" src={art} alt="" decoding="async" draggable={false} />}
      <h2 class="dr-h">{headline}</h2>
      <span class="dr-sub">{s.players[owner]?.name ?? 'Your stall'} · {starsOn(s.config) ? 'Most stars' : 'Most cash'} after {word} days</span>
      <ol class="dr-rows" aria-label="Places at this table">
        {order.map((i) => (
          <li class={i === owner ? 'me' : ''}>
            <span class="dr-face"><Face who={shownAvatar(s.players, i)} size={52} /></span>
            <i>{place[i]}</i>
            <b>{i === owner ? 'You' : s.players[i].name}</b>
            <strong>{starsOn(s.config) && <><VpStar /> {starsOf(s, i)} · </>}${s.players[i].cash}</strong>
          </li>
        ))}
      </ol>
      <LeadRecap s={s} owner={owner} />
    </div>
  );
}

/** Dice Market 2.0: every stall's customer cards (its score), its cash and a few numbers, in finishing order. */
function DiceScores({ s, owner, named }: { s: GameState; owner: number; named: boolean }) {
  const place = places(s);
  // PLAN-149: leftover cash is counted as stars at the end; each stall's row says both parts of its score.
  const rate = cashPerStar(s);
  const counted = rate > 0;
  const stars = starsOn(s.config);
  return (
    <div class="sbk-sec dice-scores" data-a="dice-scores">
      {!named && (() => { const f = diceFinish(s, owner); return f && (
        <div class="dice-fin" data-a="dice-finish" role="note">
          <b class="dice-fin-hd">{f.head}</b>
          <span>{f.turn}</span>
          {f.best.length > 0 && <span class="sbk-sub">{f.best.join(' · ')}</span>}
        </div>
      ); })()}
      <span class="sbk-lab">{!stars ? 'Most cash wins · the customer cards each stall filled' : counted ? `Most stars wins · customer cards, ${ordersCounted(s) ? 'orders delivered, ' : ''}and 1 star for every $${rate} left · then the cash left over` : 'Customer cards won · most stars wins, then cash'}</span>
      {ranking(s).map((i) => {
        const pl = s.players[i];
        const n = diceGameNumbers(s, i);
        const name = i === owner && !named ? 'You' : pl.name;
        const cards = pl.cards ?? [];
        return (
          <div class={`dice-sc ${i === owner && !named ? 'me' : ''}`} role="group" aria-label={`${name}: ${diceCount(s, i)}; ${cards.length} ${cards.length === 1 ? 'card' : 'cards'}`}>
            <div class="dice-sc-hd">
              <i class="dice-sc-pl" aria-hidden="true">{place[i]}</i>
              <b class="dice-sc-nm">{name}</b>
              {stars
                ? <><b class="dice-sc-vp"><VpStar /> {starsOf(s, i)}</b><span class="dice-sc-cash">{counted ? `$${cashLeft(s, i)} left` : `$${pl.cash}`}</span></>
                : <b class="dice-sc-vp">${pl.cash}</b>}
            </div>
            {counted && (
              <span class="sbk-sub dice-sc-sum" data-a={`dice-sum-${i}`}>
                <span><VpStar /> {vpOf(s, i) - orderStars(s, i)} from customers</span>
                {ordersCounted(s) && <span>+ <VpStar /> {orderStars(s, i)} from orders</span>}
                <span>+ <VpStar /> {cashStars(s, i)} from ${pl.cash} cash</span>
              </span>
            )}
            <div class="dice-sc-cards">
              {cards.length ? cards.map((c) => <span class={`dice-sc-card ${c.guest ? 'guest' : ''} ${c.order ? 'order' : ''}`} title={`Day ${c.day}`}>{c.order ? `Order: ${c.name}` : lookOf(c.name).title} {stars && <b><VpStars n={c.vp} /></b>}</span>)
                : <span class="sbk-sub">No whole card filled.</span>}
            </div>
            <span class="sbk-sub">{`${n.cards} whole ${n.cards === 1 ? 'card' : 'cards'} · ${n.part} part ${n.part === 1 ? 'order' : 'orders'} · ${n.dice} dice sold · ${n.lost} ${n.lost === 1 ? 'offer' : 'offers'} lost${stars ? '' : ` · ${pl.stats.favours} favour ${pl.stats.favours === 1 ? 'card' : 'cards'} won`} · ${pl.stats.spoiled} spoiled`}</span>
          </div>
        );
      })}
    </div>
  );
}

/** A stamp on its way from its line to its place on the card. Position and size only; it ends by itself. */
async function flyStamp(from: Element, to: Element): Promise<void> {
  const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
  if (!b.width || !a.width) return;
  const el = document.createElement('i');
  el.className = 'sbk-fly';
  el.style.width = `${b.width}px`;
  el.style.height = `${b.height}px`;
  document.body.appendChild(el);
  const at = (r: DOMRect, s: number) => `translate(${(r.left + r.width / 2 - b.width / 2).toFixed(1)}px, ${(r.top + r.height / 2 - b.height / 2).toFixed(1)}px) rotate(-12deg) scale(${s})`;
  const length = A.ms(A.FEEL.travel);
  try {
    el.animate([{ transform: at(a, 0.5) }, { transform: at(b, 1.25), offset: 0.7 }, { transform: at(b, 1) }], { duration: length, easing: A.EASE.travel, fill: 'forwards' });
    await A.timer(length + A.FRAME);
  } finally { el.remove(); }
}

/**
 * PLAN-123: the line over a League stage's main button: what it starts and what that stage asks of you ("Next stage:
 * Pasar Malam. Sell 6 ..."), or, when the stage was not cleared, the goal that clears it.
 */
export function leagueNext(league: number, cleared: boolean): string {
  const next = cleared ? LEAGUE[league + 1] : stageByNo(league);
  if (cleared && !next) return 'Chapter 1 is cleared. Your stamp book has the rewards.';
  if (!next) return '';
  return cleared ? `Next stage: ${next.title}. To clear it: ${next.clear.text.replace(/\.$/, '')}.` : `To clear this stage: ${next.clear.text.replace(/\.$/, '')}.`;
}

/** PLAN-123: what the stamps header says while the stamps are still landing. */
export const STAMPS_PENDING = 'Adding up…';

/**
 * "Stamps earned": each line appears in its turn and its stamps travel to the card one after another; a full card
 * turns over to the next. Nothing is shown before its moment, a tap hurries it, and with reduced motion the end is
 * shown at once. `onDone` is called when everything has landed.
 */
function StampsEarned({ sum, onDone, none = 'This game was already counted.' }: { sum: GameSummary; onDone: () => void; /** what the box says when the game gave no stamp */ none?: string }) {
  const start = stampsToReach(sum.before.level) + sum.before.filled;
  const end = Math.max(start, stampsToReach(sum.after.level) + sum.after.filled);
  const still = A.isReduced() || end === start;
  const [shown, setShown] = useState(still ? end : start);
  const [line, setLine] = useState(still ? sum.lines.length : -1);
  const [level, setLevel] = useState(still ? sum.after.level : sum.before.level);
  // PLAN-123 (preview finding 6): the total is said once every stamp has landed; until then the header says the stamps
  // are being added up, so it never reads "+0" and then changes.
  const [settled, setSettled] = useState(still);
  const grid = useRef<HTMLDivElement>(null);
  const rows = useRef<(HTMLElement | null)[]>([]);

  useEffect(() => {
    if (still) { onDone(); return; }
    let alive = true;
    let cur = start;
    let lv = sum.before.level;
    const turn = async () => {
      // the full card is read for a moment, then the next card takes its place
      await A.hold(350);
      if (!alive) return;
      lv++;
      setLevel(lv);
      await A.frame();
      grid.current?.animate([{ opacity: 0, transform: 'scale(1, 0.4)' }, { opacity: 1, transform: 'none' }], { duration: A.ms(A.FEEL.turn), easing: A.EASE.sheet });
      await A.wait(A.FEEL.turn);
    };
    void (async () => {
      await A.wait(A.FEEL.sheetIn + 220);
      for (let i = 0; i < sum.lines.length && alive; i++) {
        setLine(i);
        await A.frame();
        const row = rows.current[i];
        row?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: A.ms(A.FEEL.sheetIn), easing: A.EASE.sheet });
        let left = Math.min(sum.lines[i].stamps, end - cur);
        while (left > 0 && alive) {
          const base = stampsToReach(lv);
          const room = cardSize(lv) - (cur - base);
          if (room <= 0) { if (lv >= MAX_LEVEL) break; await turn(); continue; }
          const n = Math.min(left, room);
          const gap = Math.min(70, 560 / n);
          const cells = grid.current?.children;
          const flights: Promise<void>[] = [];
          for (let k = 0; k < n && alive; k++) {
            const cell = cells?.[cur - base + k];
            flights.push((row && cell ? flyStamp(row.firstElementChild ?? row, cell) : Promise.resolve()).then(() => { if (alive) setShown((v) => Math.min(end, v + 1)); }));
            if (k < n - 1) await A.wait(gap);
          }
          await Promise.all(flights);
          cur += n;
          left -= n;
        }
        await A.wait(160);
      }
      // the last stamp filled a card: the next one is laid out
      if (alive && lv < sum.after.level) await turn();
      if (!alive) return;
      setLine(sum.lines.length);
      setShown(end);
      setLevel(sum.after.level);
      setSettled(true);
      A.resetHurry();
      onDone();
    })();
    return () => { alive = false; A.resetHurry(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the stamps land once, as the results open (from the summary counted then)
  }, []);

  const base = stampsToReach(level);
  const size = cardSize(level);
  const filled = Math.max(0, Math.min(size, shown - base));
  const fresh = Math.max(0, Math.min(filled, shown - Math.max(start, base)));
  return (
    <div class="sbk-card" data-a="stamps">
      <div class="sbk-ch"><span>Stamps earned</span><b aria-live="polite" data-a="stamps-total">{settled ? `+${end - start}` : STAMPS_PENDING}</b></div>
      <div style="padding: 4px 0">
        {sum.lines.map((l, i) => (
          <div class={`sbk-earn ${i > line ? 'wait' : ''}`} ref={(el) => { rows.current[i] = el; }}>
            <b>+{l.stamps}</b><span>{l.text}</span>{l.tier && <Pip tier={l.tier} on fresh />}
          </div>
        ))}
        {sum.lines.length === 0 && <div class="sbk-earn"><span class="sbk-sub">{none}</span></div>}
      </div>
      <div class="sbk-perf" />
      <div style="padding: 8px 9px; display: flex; flex-direction: column; gap: 6px">
        <div class="sbk-row"><span class="sbk-lab">Card {level} · {rankOf(level).name}</span><span>{filled} of {size}</span></div>
        <StampGrid size={size} filled={filled} fresh={fresh} gridRef={grid} />
      </div>
    </div>
  );
}


/** "1st", "2nd": a place in words, for the headline. */
const placeWord = (k: number) => RANKS[k - 1].toLowerCase();

/** The price-tag style a stall has on (the Wardrobe's), for the tag on the best sale. */
const tagOfLook = (look: LookSet | undefined): string => tagOf(look);

/** Your best sale: the customer's own card that day, the day, a sentence and your tag as it sold. */
function BestSaleBox({ s, owner, tag }: { s: GameState; owner: number; tag: string }) {
  const b = bestSale(s, owner);
  if (!b) return null;
  return (
    <div class="jp-box jp-best">
      <span class="sbk-lab">Your best sale</span>
      <div class="jp-best-in">
        <Ticket who={b.who} lines={b.wants} order={b.kind === 'order'} class="jp-ticket" />
        <div class="jp-best-tx">
          <b>{bestSaleDay(b)}</b>
          <span>{bestSaleWords(b)}</span>
          <span class="jp-best-tag"><PriceTag fruit={b.dice ? undefined : b.fruit} price={b.price} tag={tag} tone="sold" big /></span>
        </div>
      </div>
    </div>
  );
}

/**
 * PLAN-123: the game in one moment, from the sales the game kept: the day the winner took the lead for good and the sale
 * that day; and, for a person who sold nothing all game, that plainly ("You ended with your starting cash and made no
 * sales."), where the best sale would otherwise be.
 */
function MomentBox({ s, owner, named }: { s: GameState; owner: number; named?: boolean }) {
  const m = decisiveMoment(s, named ? -1 : owner);
  const none = noSalesLine(s, owner);
  if (!m && !none) return null;
  return (
    <div class="jp-box jp-moment" data-a="moment">
      {m && <><span class="sbk-lab">The deciding moment</span><span class="jp-moment-tx">{m.text}</span></>}
      {none && <><span class="sbk-lab">Your sales</span><span class="jp-moment-tx" data-a="no-sales">{none}</span></>}
    </div>
  );
}

/** How a look was earned, in a few words: "Bronze · First Sale: Sell a piece of fruit." or "Stall level 3". */
function earnedBy(l: Look): string {
  if (l.from.kind === 'level') return `Stall level ${l.from.level}`;
  const t = achievementFor(l);
  return t ? `${TIER_NAME[t.step.tier]} · ${t.card.title}: ${t.step.text}` : '';
}

/** A look on your stall as it will show: the awning, your shopkeeper and the counter for the stall and what is worn;
 *  the look on its own for the signboard and the sounds. */
function RewardPic({ l, look, avatar }: { l: Look; look: LookSet; avatar: string }) {
  if (l.kind !== 'stall' && l.kind !== 'wear') return <span class="jp-rw-sw"><LookSwatch slot={l.slot} id={l.id} look={look} avatar={avatar} /></span>;
  const on = { ...look, [l.slot]: l.id };
  return (
    <span class="jp-rw-stall">
      <RoofBand cls="jp-awn" colour={myColour(on)} roof={on.roof} trim={on.trim} />
      <span class="jp-rw-face"><Face who={avatar} size={48} worn={partsOf(on)} /></span>
      {on.prop && <PropSprite id={on.prop} size={26} cls="jp-rw-prop" />}
    </span>
  );
}

/**
 * Under the stamps: a look this game earned, drawn on your stall, with "Wear it"; else the level this game reached;
 * else the next reward and how many stamps it is away. Shown once the stamps have landed (`show`), never before.
 */
function RewardBox({ fresh, sum, avatar, show }: { fresh: Look[]; sum: GameSummary | null; avatar: string; show: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [look, setLook] = useState<LookSet>(() => worn());
  const [sounds, setSounds] = useState(() => wornSounds());
  useEffect(() => {
    if (show && !A.isReduced()) box.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: A.ms(A.FEEL.sheetIn), easing: A.EASE.sheet });
  }, [show]);
  const l = shownLook(fresh);
  const level = sum?.after.level ?? 1;
  const up = sum && sum.after.level > sum.before.level ? rewardAt(sum.after.level) : undefined;
  const next = sum ? nextReward(sum.after) : null;
  const cls = `jp-box jp-reward ${show ? '' : 'sbk-wait'}`;
  if (l) {
    const on = l.kind === 'sound' ? (l.slot === 'bell' ? sounds.bell : sounds.coin) === l.id : look[l.slot] === l.id || wornIn(l.slot) === l.id;
    const wear = () => {
      fx.tap();
      setLook(toggleLook(l.id));
      setSounds(wornSounds());
      if (l.kind === 'sound') playSound(l.id);
    };
    const more = fresh.length - 1;
    return (
      <div class={cls} ref={box} role="status">
        <RewardPic l={l} look={look} avatar={avatar} />
        <div class="jp-rw-tx">
          <span class="sbk-lab jp-good">{l.kind === 'sound' ? 'Earned · only you hear it' : l.kind === 'wear' ? 'Earned · for your shopkeeper' : 'Earned · on your stall'}</span>
          <b class="jp-rw-name">{l.title}</b>
          <span class="sbk-sub">{earnedBy(l)}</span>
          {on ? <span class="jp-rw-on">{onWord(l)}</span> : <button type="button" class="jp-wear" onClick={wear}>{l.kind === 'sound' ? 'Use it' : 'Wear it'}</button>}
          {up && <span class="sbk-sub">Stall level {level}: {up.text}{rewardBuilt(up) ? '' : ', coming in a later update'}.</span>}
          {more > 0 && <span class="sbk-sub">And {more} more in the Wardrobe.</span>}
        </div>
      </div>
    );
  }
  if (up) {
    const first = up.looks.map(lookById).find((x): x is Look => !!x);
    return (
      <div class={cls} ref={box} role="status">
        {first && <RewardPic l={first} look={look} avatar={avatar} />}
        <div class="jp-rw-tx">
          <span class="sbk-lab jp-good">Stall level {level}</span>
          <b class="jp-rw-name">{up.text}</b>
          {!rewardBuilt(up) && <span class="sbk-sub">Coming in a later update.</span>}
        </div>
      </div>
    );
  }
  if (!next) return <div class={cls} ref={box}><div class="jp-rw-tx"><b class="jp-rw-name">The book is full</b></div></div>;
  const first = next.reward?.looks.map(lookById).find((x): x is Look => !!x);
  return (
    <div class={cls} ref={box}>
      {first && <RewardPic l={first} look={look} avatar={avatar} />}
      <div class="jp-rw-tx">
        <span class="sbk-lab">Next reward · {next.stamps} {next.stamps === 1 ? 'stamp' : 'stamps'} {next.level > MAX_LEVEL ? 'to fill the book' : `to level ${next.level}`}</span>
        {next.reward && <b class="jp-rw-name">{next.reward.text}</b>}
        {next.reward && !rewardBuilt(next.reward) && <span class="sbk-sub">Coming in a later update.</span>}
      </div>
    </div>
  );
}

/** The places at this table: every stall as a tile with its awning, portrait and cash, in finishing order. */
function Podium({ s, owner, named, medals, lookOfSeat }: { s: GameState; owner: number; named: boolean; medals: string[]; lookOfSeat: (i: number) => LookSet | undefined }) {
  const order = ranking(s);
  const place = places(s);
  const cols = order.length <= 4 ? order.length : 3;
  return (
    <ol class="jp-pods podium" style={{ '--n': cols }} aria-label="Places at this table">
      {order.map((i) => {
        const pl = s.players[i];
        const look = lookOfSeat(i);
        const sub = titleOf(look) ?? (pl.kind === 'ai' ? `${LEVEL_WORD[pl.level ?? 'normal']} computer` : '');
        const you = i === owner && !named;
        const name = you ? 'You' : pl.name;
        return (
          <li class={`jp-pod ${you ? 'me' : ''} ${place[i] === 1 ? 'first' : ''}`}
            title={`Sold ${pl.stats.sold} · spoiled ${pl.stats.spoiled} · best sale $${pl.stats.bestSale}${pl.stats.juiced ? ` · juice +$${pl.stats.juiced * JUICE_VALUE}` : ''}`}>
            <span class="jp-sr">{`${medals[i]}: ${name}${sub ? `, ${sub}` : ''}${starsOn(s.config) ? `, ${starsOf(s, i)} ${starsOf(s, i) === 1 ? 'star' : 'stars'}` : ''}, $${pl.cash}`}</span>
            <i class="jp-pl" aria-hidden="true">{place[i]}</i>
            <Awning p={i} look={look} thin />
            <span class="jp-pod-face" aria-hidden="true"><FramedFace who={shownAvatar(s.players, i)} size={place[i] === 1 ? 46 : 38} look={look} /></span>
            <b class="jp-pod-nm" aria-hidden="true">{name}</b>
            {look?.stamp && <span class="sbk-stamp" aria-hidden="true">Sold out</span>}
            {starsOn(s.config) && <strong class="jp-pod-cs jp-pod-vp" aria-hidden="true"><VpStar /> {starsOf(s, i)}</strong>}
            <strong class={`jp-pod-cs ${starsOn(s.config) ? 'second' : ''}`} aria-hidden="true">${pl.cash}</strong>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * The results' buttons, in words (PLAN-091, PLAN-113, PLAN-114, PLAN-118): the main button ("Rematch"; the Daily
 * market's "Home", played once a day; a League stage's Next stage when it was cleared, else Retry; the Sprint's Try
 * again), the line over it that says what it starts (online, the room's own line about who is waiting replaces it), and
 * Retry's full name for a cleared League stage.
 */
export function resultsButtons(s: GameState, online: boolean, cleared: boolean): { main: string; what: string; retry: string } {
  const league = s.config.league;
  const sprint = !!s.config.sprint;
  const retry = league !== undefined && league < LEAGUE.length ? `Retry stage ${league + 1}` : 'Retry';
  const main = league !== undefined ? (cleared ? (league + 1 >= LEAGUE.length ? 'Open your stamp book' : 'Next stage') : retry) : sprint ? 'Try again' : s.config.daily ? 'Home' : 'Rematch';
  const what = online ? 'Rematch: the same room, a new market' : sprint ? 'Try again: the same Sprint from the start. Your best today counts.' : s.config.daily ? 'A new Daily market opens tomorrow' : league !== undefined ? leagueNext(league, cleared) : 'Rematch: same stalls, same length, a new market';
  return { main, what, retry };
}

/** Shares the result with the phone's share sheet; with none (a computer) the link is copied and `said` says whether
 *  it was (REP-140 B-18). */
async function shareResult(text: string, said: (words: string) => void): Promise<void> {
  if (navigator.share) {
    try { await navigator.share({ text, url: location.origin }); } catch { /* the share sheet was closed: nothing to say */ }
    return;
  }
  said(await copyText(`${text} ${location.origin}`) ? LINK_COPIED : NOT_COPIED);
}

/** The game's last best customers not yet met, and the like: "Nearly there" (stamps.ts closeLines). */
function nearlyThere(avatar: string | undefined): CloseLine[] {
  const snap = snapshot();
  const met = new Set(customersServed(snap));
  return closeLines(snap, (k) => lookOf(k).title, CUSTOMER_CARDS.map((c) => c.name).filter((k) => !met.has(k)), avatar);
}

/** The headline and the line under it: who won, and by how much. PLAN-113: the headline says where you finished when
 *  you did not win ("Kiki wins · You are 3rd"). `champSeat`: the stall the page celebrates. */
export function resultsHead(s: GameState, owner: number, named: boolean, words: ReturnType<typeof finishWords>): { headline: string; margin: string; champSeat: number } {
  const order = ranking(s);
  const place = places(s);
  const champSeat = words.win ? owner : order[0];
  const second = order.length > 1 && !words.shared ? order[1] : -1;
  const gap = second >= 0 ? s.players[champSeat].cash - s.players[second].cash : 0;
  // (a Dice Market with stars is counted in stars: finishWords has said by how many; PLAN-169: without, in cash)
  const margin = gap > 0 && !starsOn(s.config) ? `By $${gap} over ${second === owner && !named ? 'you' : s.players[second].name}.` : words.margin;
  const headline = words.win || named || order.length < 2 ? words.headline : `${words.headline}\u00a0· You are ${placeWord(place[owner])}`;
  return { headline, margin, champSeat };
}

/** The foot of the results: the line over the main button (`rematchNote`: online, the room's own line), the main button,
 *  Share, a cleared League stage's Retry, Home, the reaction button, and what Share did. */
function LeadRecap({s,owner}: {s:GameState;owner:number}) {
  const f = diceFinish(s,owner);
  if (!f) return null;
  return <>
    <div class="dr-band dark">When the lead changed</div>
    <div class="sl-hint good">{f.turn}</div>
    {f.best.map((b) => { const [n, v] = b.split(' · '); return <div class="sl-pb-r"><span>{n}</span><b>{v}</b></div>; })}
  </>;
}

function ResultsActs({ note, rematchNote, main, sent, onRematch, onShare, retry, onExit, react, said }: {
  note: string; rematchNote: boolean; main: string; sent?: boolean; onRematch: () => void; onShare: () => void;
  retry: { label: string; go: () => void } | null; onExit: (() => void) | null; react?: ComponentChildren; said: string | null;
}) {
  return (
    <div class="sbk-acts jp-acts">
      {rematchNote ? <p class="rematch-note"><b>{note}</b></p> : note && <p class="jp-what">{note}</p>}
      <button class="sbk-btn jp-main" disabled={sent} onClick={onRematch}>{main}</button>
      <div class="jp-two">
        <button class="jp-sec" data-a="share" onClick={onShare}>Share</button>
        {retry && <button class="jp-sec" data-a="stage-retry" onClick={retry.go} aria-label={retry.label}>Retry</button>}
        {onExit && <button class="jp-sec" onClick={onExit}>Home</button>}
        {react}
      </div>
      {said && <p class="jp-said" role="status" data-a="share-said">{said}</p>}
    </div>
  );
}

export function Results({ s, viewer, onExit, onRematch, onRetry, rematchNote, rematchSent, online, onPlayAs, react, onSprint }: {
  s: GameState; viewer: number; onExit: () => void; onRematch: () => void; rematchNote?: string; rematchSent?: boolean; online?: boolean;
  /** PLAN-118: a Market League stage again, the same stage (offered beside Next stage when the stage was cleared). */
  onRetry?: () => void;
  /** PLAN-116 (REP-133 B-11): online, the reaction button, in the row of buttons at the foot (over the header it hid words). */
  react?: ComponentChildren;
  /** Starts the same table again with the person as another shopkeeper (offered beside the "close" line about them). */
  onPlayAs?: (avatar: string) => void;
  /** PLAN-119: today's Sprint, offered under a cleared Market League stage (the League's link to the Sprint). */
  onSprint?: () => void;
}) {
  // Counted once when the results first show (progress.ts finishGame). On a shared phone only the phone's owner counts:
  // the first person at the table, whoever played last. The whole page then speaks to the owner (PLAN-091): "You",
  // the headline, the best sale, the bold line of the chart and "Your best moments" are theirs, as are the stamps,
  // the reward and the card, so nothing of the other person's game is shown as theirs.
  const owner = online ? viewer : Math.max(0, s.players.findIndex((p) => p.kind === 'human'));
  const [sum] = useState(() => finishGame(s, owner, !!online));
  // New looks are handed out after the game is counted, so a level reached or a tier earned counts too.
  const [newLooks] = useState(() => syncLooks());
  // (a Dice Market game counts for no stamp, win or customer met, so it points at none that is "nearly there")
  const [close] = useState<CloseLine[]>(() => (diceOn(s.config) ? [] : nearlyThere(s.players[owner]?.avatar)));
  // PLAN-155: a Dice Market game shows no stamps and no next reward (the Classic edition's progress), so nothing waits
  const [landed, setLanded] = useState(!sum || diceOn(s.config));
  const cleared = sum?.cleared ?? false;
  const order = ranking(s);
  // REP-140 B-14: Pass & Play names the players in the count (headline, margin, places, the deciding moment, share).
  const named = namedResults(s, online);
  const desktop = useTabletop();
  const portrait = diceOn(s.config) && !starsOn(s.config) && !desktop && import.meta.env.MODE !== 'single';
  const words = finishWords(s, owner, named);
  const { headline, margin, champSeat } = resultsHead(s, owner, named, words);
  const recap = gameRecap(s, owner);
  const league = s.config.league;
  // Offline, the person's stall shows what they have on now; online every stall shows what the room was told.
  const lookOfSeat = (i: number): LookSet | undefined => (!online && i === owner ? worn() : s.players[i].look);
  const nudge = !online && !s.config.daily && league === undefined && onPlayAs ? close.find((c) => c.avatar && c.name) : undefined;
  const sprint = !!s.config.sprint;
  // REP-140 A-06: the mode's name is modes.ts's ("Sprint", "Market League, stage 3", "Online").
  const modeName = resultsLabel(s.config, !!online);
  const mode = modeName ? ` · ${modeName}` : '';
  // REP-140 B-18: with no share sheet (a computer), the link is copied and the page says so, or says it could not be.
  const [shareSaid, setShareSaid] = useState<string | null>(null);
  const share = () => shareResult(`Fruit Market: ${words.mine} with ${starsOn(s.config) ? `${starsOf(s, named ? champSeat : owner)} stars and ` : ''}$${s.players[named ? champSeat : owner].cash} after ${s.config.days} days.`, setShareSaid);
  // A tap on the page (not on a button) hurries the stamps.
  const hurry = (e: MouseEvent) => { if (!landed && !(e.target as Element).closest?.('button')) A.hurryUp(); };
  // The board's words: "Rematch" and "Home" (the owner, 2026-11-13; the board said "Main menu").
  const { main, what, retry } = resultsButtons(s, !!online, cleared);
  const myLook = lookOfSeat(owner);
  return (
    <section class={`sbk sbk-res results jp-res ${portrait ? 'fm-portrait dice-res' : diceOn(s.config) && !named ? 'dice-res' : ''}`} onClick={hurry}>
      <div class="sbk-in" style="flex: 1 0 auto">
        {portrait ? <PortraitFinish s={s} owner={owner} named={named} headline={headline} margin={margin} /> : diceOn(s.config) && !named && <DiceTop s={s} owner={owner} headline={headline} />}
        {portrait && !named && <LeadRecap s={s} owner={owner} />}
        <div class={`sbk-win jp-head ${headline.length > 22 ? 'long' : ''}`}>
          <small>Market closed · Day {s.config.days} of {s.config.days}{mode}</small>
          <h2>{headline}</h2>
          {order.length > 1 && <span>{margin}</span>}
        </div>

        {/* PLAN-123: the Sprint's box (this run, your best, the board and Try again) comes first, under the headline. */}
        {sprint && <SprintResult s={s} />}

        {/* PLAN-123: the places at this table, apart from any board's (the Daily market and the Sprint have their own) */}
        {order.length > 1 && <span class="sbk-lab jp-pods-lab">Places at this table</span>}
        <Podium s={s} owner={owner} named={named} medals={words.medals} lookOfSeat={lookOfSeat} />
        {diceOn(s.config) && <DiceScores s={s} owner={owner} named={named} />}

        {league !== undefined && <StageEnd s={s} owner={owner} cleared={cleared} fresh={sum?.stars ?? []} />}
        {league !== undefined && cleared && onSprint && <button type="button" class="jp-sec jp-to-sprint" data-a="league-sprint" onClick={onSprint}>{LEAGUE_TO_SPRINT}</button>}

        {/* The Sprint's box has its own deciding moment. */}
        {!sprint && <MomentBox s={s} owner={owner} named={named} />}
        <BestSaleBox s={s} owner={owner} tag={tagOfLook(myLook)} />

        {sum && !diceOn(s.config) && <div class="sbk-sec"><StampsEarned sum={sum} onDone={() => setLanded(true)} /></div>}

        {!diceOn(s.config) && <RewardBox fresh={newLooks} sum={sum} avatar={shownAvatar(s.players, owner)} show={landed} />}

        {close.length > 0 && (
          <div class={`sbk-sec ${landed ? '' : 'sbk-wait'}`}>
            <span class="sbk-lab">Nearly there</span>
            <div class="sbk-close">{close.map((c) => (
              <span><b>{c.title}</b><span class="sbk-sub">{c.sub}</span>
                {nudge === c && <button type="button" class="jp-playas" onClick={() => onPlayAs?.(c.avatar!)}>Play as {c.name}</button>}
              </span>
            ))}</div>
          </div>
        )}

        <div class="sbk-more">
          {s.config.daily && !sprint && <DailyResult s={s} />}
          <CashChart s={s} viewer={owner} named={named} />
          {(recap.best.length > 0 || recap.worst.length > 0) && (
            <div class="sbk-box recap">
              {recap.best.length > 0 && <><span class="sbk-lab">Your best moments</span>{recap.best.map((t) => <div class="sbk-rc">{t}</div>)}</>}
              {recap.worst.length > 0 && <><span class="sbk-lab">Where you lost out</span>{recap.worst.map((t) => <div class="sbk-rc">{t}</div>)}</>}
            </div>
          )}
        </div>

        <ResultsActs note={rematchNote || what} rematchNote={!!rematchNote} main={main} sent={rematchSent} onRematch={onRematch} onShare={share}
          retry={league !== undefined && cleared && onRetry ? { label: retry, go: onRetry } : null} onExit={!s.config.daily || sprint ? onExit : null} react={react} said={shareSaid} />
      </div>
    </section>
  );
}
