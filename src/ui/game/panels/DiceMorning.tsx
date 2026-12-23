// PLAN-157, a Dice Market's morning on the table (the owner's design, docs/ux/morning-animation.html): the day's two
// printed cards (63 x 88 mm, the print kit's own drawing) are dealt from their decks to the middle of the screen over
// a see-through cloth, with the buying screen behind. The event deck lies face down: its card turns over once it lands.
// The lorry deck lies face up (the rules: the next card shows tomorrow's supply): today's card comes off it and
// tomorrow's shows. On the lorry card this table's row is boxed and the other rows dim, then the row pulses once.
// Start buying fades in once the cards are down. On Start buying both cards go into the event button at the top; a
// tap on that button while buying deals them again, and a tap anywhere puts them back.
// Under the cards: the morning's lines (MorningCard `notes`): dawn's fines and top-ups (their coins travel once the
// cards are down), the night, Priority, the last days, a Market Day, a price limit, what the lorry really brought.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { lorryLoadOf, type GameState } from '../../../engine/game';
import { deliveryPos, FRUIT, type FarmerCard, type FruitId, type Stalls } from '../../../engine/data';
import type { NightJuice } from '../../../engine/story';
import { todaysLoad, todaysLorry } from '../../boardModel';
import { CalmCard, DeckBack, DiceLorryCard, eventCardText, Gazette, lorryNo } from '../../cards';
import { BEAT, isReduced } from '../../motion';
import { MorningCard } from './MorningCard';
import { MarketPrices } from '../../MarketPrices';
import { CustomerPile, DawnCrowd, dealCustomers } from './MarketTransition';
import { fruits, pieceImage, fruitIcon } from '../../tabletop/assets';
import { printCard } from '../../tabletop/printIndex';
import '../../diceMorning.css';
import '../../portrait/later.css';

const compact = import.meta.env.MODE !== 'single';

function MorningSummary({s, viewer, shared}: Pick<Props, 's' | 'viewer' | 'shared'>) {
  const {event, lorry, stalls} = dealOf(s);
  const load = todaysLoad(s);
  const summary = event ? eventCardText(event) : noEventWords(s) + '.';
  return <section class="pt-deal">
    <h3>{event?.title ?? 'Calm Day'}</h3>
    <p>{summary}</p>
    {!event?.noDelivery && <>
      <b>{lorry?.name ?? 'Today’s delivery'} · {stalls} stalls</b>
      <div class="pt-deal-load">
        {fruits.map(f => {
          const digit = lorry ? (s.deliveryUnripe === f && load[f] > (s.deliveryRipe?.[f] ?? 0)
            ? s.market[f].length : deliveryPos(lorry, f) + 1) : null;
          return <span key={f}><img alt={FRUIT[f].name} src={digit ? pieceImage(f, digit) : fruitIcon(f)} />× {load[f]}</span>;
        })}
      </div>
    </>}
    <p><strong>Buying order</strong> · {s.order.map(i => !shared && i === viewer ? 'You' : s.players[i].name).join(' → ')}</p>
  </section>;
}

/** Where the cards go at Start buying (and where a replay is asked for): the event button in the top bar. */
export const DEAL_BADGE = '.tk-top .tk-event';

/** The deal's moments, in ms from the start (BEAT.deal). `ready`: Start buying has faded in. */
export function dealTimes() {
  const D = BEAT.deal;
  const evDraw = D.event;
  const evFlip = evDraw + D.travel + D.flipWait;
  const evDone = evFlip + D.flip;
  const loDraw = evDraw + D.lorryAfter;
  const loLand = loDraw + D.travel;
  const hl = loLand + D.hlWait;
  const hlEnd = hl + D.hl + D.pulse;
  const done = Math.max(D.cloth, D.piles, evDone, hlEnd);
  return { evDraw, evFlip, evDone, loDraw, loLand, hl, hlEnd, done, ready: done + D.button };
}

/** What the table shows of a morning: the event card (null: none today), the lorry card (null: no lorry today),
 *  tomorrow's lorry card on its face-up deck (null: none), and whether the event deck is in the game at all. */
export function dealOf(s: GameState) {
  return {
    event: s.event ?? null,
    lorry: s.event?.noDelivery ? null : todaysLorry(s),
    next: s.phase === 'over' ? null : s.nextFarmer ?? null,
    events: !!s.config.events,
    stalls: s.players.length,
  };
}

/** PLAN-158: what a lorry card brings at each table size in this game, before the day's event (the Dice Market adds
 *  to the printed load: the card shows what really comes). */
export function lorryCount(s: GameState, card: FarmerCard): (n: Stalls, f: FruitId) => number {
  return (n, f) => lorryLoadOf(s.config, card, null, f, n);
}

/** The words in the event card's place on a morning with no event card. */
export function noEventWords(s: GameState): string {
  return !s.config.events ? 'Events are off in this game' : s.day === 1 ? 'No event on Day 1' : 'No event today';
}

type Stage = 'off' | 'deal' | 'shown' | 'leave';

interface Props {
  s: GameState; viewer: number; shared: boolean; lost: number; juice?: NightJuice;
  /** The morning is on the table now (Start buying waits). */
  up: boolean;
  /** The event button was tapped: deal the cards again (while buying, a tap anywhere puts them back). */
  again: boolean;
  onClose: () => void;
  /** Whether the cards are being dealt (Start buying waits, hidden, until they are down). */
  onDeal: (dealing: boolean) => void;
}

export function DiceMorning({ s, viewer, shared, lost, juice, up, again, onClose, onDeal }: Props) {
  const [stage, setStage] = useState<Stage>('off');
  const [replay, setReplay] = useState(false);
  const [hl, setHl] = useState(false);
  const [run, setRun] = useState(0);
  // the morning already dealt (back on the same morning, after a perk's sheet, the cards are simply there)
  const dealt = useRef<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const key = `${s.day}`;

  const deal = (rep: boolean) => {
    setReplay(rep);
    const still = isReduced();
    setHl(still);
    setStage(still ? 'shown' : 'deal');
    setRun((r) => r + 1);
  };
  const finish = () => { setHl(true); setStage('shown'); };

  // What comes on and goes off, as the morning comes and goes and the event button is tapped
  useLayoutEffect(() => {
    if (up) {
      if (again) { onClose(); deal(false); return; }
      if (stage === 'off' || stage === 'leave') {
        if (dealt.current === key) { setReplay(false); setHl(true); setStage('shown'); }
        else { dealt.current = key; deal(false); }
      }
    } else if (again) {
      if (stage === 'off' || stage === 'leave') deal(true);
    } else if (stage === 'deal' || stage === 'shown') setStage(isReduced() ? 'off' : 'leave');
  // eslint-disable-next-line react-hooks/exhaustive-deps -- moves on the morning and the button only
  }, [up, again]);

  useEffect(() => { onDeal(stage === 'deal' && !replay); }, [stage, replay]); // eslint-disable-line react-hooks/exhaustive-deps

  // The table lies between the top bar and the bar at the foot of the screen (Start buying stays clear)
  useLayoutEffect(() => {
    const el = root.current;
    if (!el || stage === 'off') return;
    const top = document.querySelector('.game > .tk-top')?.getBoundingClientRect().bottom ?? 0;
    const bar = document.querySelector('.game > .actionbar')?.getBoundingClientRect().top ?? innerHeight;
    el.style.setProperty('--dm-top', `${Math.max(0, Math.round(top))}px`);
    el.style.setProperty('--dm-bar', `${Math.max(0, Math.round(innerHeight - bar))}px`);
  }, [stage, run]);

  // The deal
  useLayoutEffect(() => {
    const el = root.current;
    if (stage !== 'deal' || !el) return;
    const D = BEAT.deal;
    const t = dealTimes();
    const m0 = dealOf(s);
    const anims: Animation[] = [];
    const timers: ReturnType<typeof setTimeout>[] = [];
    const anim = (x: Element | null | undefined, frames: Keyframe[], ms: number, easing = 'ease', fill: FillMode = 'both') => {
      if (x) anims.push(x.animate(frames, { duration: Math.max(1, ms), easing, fill }));
    };
    const later = (ms: number, f: () => void) => { timers.push(setTimeout(f, ms)); };
    const q = (sel: string) => el.querySelector(sel);
    anim(q('.dm-cloth'), [{ opacity: 0 }, { opacity: 1 }], D.cloth, 'ease-out');
    anim(q('.dm-piles'), [{ opacity: 0, transform: 'translateY(-24px)' }, { opacity: 1, transform: 'none' }], D.piles, 'cubic-bezier(.2, .8, .2, 1)');
    anim(q('.dm-notes-at'), [{ opacity: 0 }], 1, 'linear');
    for (const [d, at] of [['event', t.evDraw], ['lorry', t.loDraw]] as const) {
      const card = q(`.dm-tc[data-d="${d}"]`);
      // PLAN-164: with events on, the Calm Day is drawn from the event deck too
      const pile = d === 'event' ? (m0.events ? q('.dm-pile[data-d="event"]') : null) : q('.dm-pile[data-d="lorry"]');
      if (!card) continue;
      const a = card.getBoundingClientRect();
      const b = pile?.getBoundingClientRect();
      // a card with no deck (no event today, no lorry today) fades in where it lies
      const from = b && a.width ? `translate(${b.left - a.left}px, ${b.top - a.top}px) scale(${b.width / a.width})` : 'scale(.9)';
      anim(card, [{ opacity: 0, transform: from }], 1, 'linear');
      later(at, () => {
        anim(card, [{ opacity: b ? 1 : 0, transform: from }, { opacity: 1, transform: 'none' }], D.travel, 'cubic-bezier(.3, 0, .2, 1)');
        // the lorry deck lies face up: with today's card gone, tomorrow's shows
        if (d === 'lorry') { anim(q('.dm-top'), [{ opacity: 0 }], 1, 'linear'); el.classList.add('dm-next'); }
      });
    }
    if (compact && !replay) dealCustomers(el, { s, viewer, shared }, anims);
    // the event card lies face down until it lands, then turns over
    const back = q('.dm-tc[data-d="event"] .dm-back');
    const face = q('.dm-tc[data-d="event"] .dm-face');
    if (back && face) {
      anim(back, [{ transform: 'rotateY(0deg)' }], 1, 'linear');
      anim(face, [{ transform: 'rotateY(180deg)' }], 1, 'linear');
      later(t.evFlip, () => {
        anim(back, [{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(-180deg)' }], D.flip, 'cubic-bezier(0.4, 0, 0.2, 1)');
        anim(face, [{ transform: 'rotateY(180deg)' }, { transform: 'rotateY(0deg)' }], D.flip, 'cubic-bezier(0.4, 0, 0.2, 1)');
      });
    }
    // this table's row on the lorry card
    later(t.hl, () => setHl(true));
    later(t.hl + D.hl, () => el.querySelectorAll('.dm-tc .cd-ly .on').forEach((c) => anim(c, [{ transform: 'none' }, { transform: 'scale(1.18)' }, { transform: 'none' }], D.pulse, 'ease-in-out', 'none')));
    later(t.done, () => setStage('shown'));
    return () => { timers.forEach(clearTimeout); anims.forEach((x) => x.cancel()); if (!el.classList.contains('dm-hl')) el.classList.remove('dm-next'); };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- a deal starts once; the cards it moves are already drawn
  }, [stage, run]);

  // The cards go into the event button at the top; the cloth and the decks fade
  useLayoutEffect(() => {
    const el = root.current;
    if (stage !== 'leave' || !el) return;
    const ms = BEAT.deal.leave;
    const anims: Animation[] = [];
    const badge = (document.querySelector('.game.fm-portrait .tk-event') ?? document.querySelector(DEAL_BADGE))?.getBoundingClientRect();
    el.querySelectorAll('.dm-tc').forEach((card) => {
      const a = card.getBoundingClientRect();
      if (!badge || !a.width) { anims.push(card.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, fill: 'both' })); return; }
      const k = Math.min(badge.width / a.width, badge.height / a.height);
      const to = `translate(${badge.left + (badge.width - a.width * k) / 2 - a.left}px, ${badge.top + (badge.height - a.height * k) / 2 - a.top}px) scale(${k})`;
      anims.push(card.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: to }], { duration: ms, easing: 'cubic-bezier(.4, 0, .2, 1)', fill: 'both' }));
    });
    for (const sel of ['.dm-cloth', '.dm-piles', '.dm-notes-at', '.dm-hint', '.md-crowd', '.pt-deal-title']) {
      const x = el.querySelector(sel);
      if (x?.clientHeight) anims.push(x.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, easing: 'ease-in', fill: 'both' }));
    }
    const done = setTimeout(() => setStage('off'), ms);
    return () => { clearTimeout(done); anims.forEach((x) => x.cancel()); };
  }, [stage]);

  // Escape puts a replay back
  useEffect(() => {
    if (!replay || stage === 'off' || stage === 'leave') return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [replay, stage]); // eslint-disable-line react-hooks/exhaustive-deps

  if (stage === 'off') return null;
  const m = dealOf(s);
  const dealing = stage === 'deal';
  const tap = (e: MouseEvent) => {
    e.stopPropagation();
    if (stage === 'deal') finish();
    else if (replay && stage === 'shown') onClose();
  };
  const said = `${m.event ? `Today's event: ${m.event.title}` : noEventWords(s)}. ${m.lorry ? `Today's lorry: ${m.lorry.name}` : 'No lorry today'}.${m.next ? ` Tomorrow's lorry: ${m.next.name}.` : ''}`;
  return (
    <div ref={root} class={`dm ${compact && !replay ? 'md-opening' : ''} ${dealing ? 'dm-dealing' : ''} ${replay ? 'dm-again' : ''} ${hl ? 'dm-hl' : ''} ${stage === 'deal' ? '' : 'dm-next'}`}
      role={replay ? 'dialog' : 'region'} aria-label={said} onClick={tap}>
      <div class="dm-cloth" aria-hidden="true" />
      <div class="dm-piles" aria-hidden="true">
        <div class="dm-pile" data-d="event">
          {m.events && <><i class="dm-edge" /><i class="dm-edge" />{compact ? <img class="md-deck" src={printCard('back', 'event')} alt="" /> : <DeckBack deck="event" />}</>}
          <span class="dm-pile-name">{m.events ? 'Event deck' : ''}</span>
        </div>
        {compact && !replay && <div class="dm-pile"><CustomerPile /><span class="dm-pile-name">Customers</span></div>}
        <div class="dm-pile" data-d="lorry">
          {m.next ? <><i class="dm-edge" /><i class="dm-edge" />{compact ? <img class="md-deck" src={printCard('lorry', m.next.name)} alt="" /> : <DiceLorryCard card={m.next} count={lorryCount(s, m.next)} no={lorryNo(m.next)} />}</> : <i class="dm-empty" />}
          {dealing && m.lorry && <div class="dm-top">{compact ? <img class="md-deck" src={printCard('lorry', m.lorry.name)} alt="" /> : <DiceLorryCard card={m.lorry} count={lorryCount(s, m.lorry)} no={lorryNo(m.lorry)} />}</div>}
          <span class="dm-pile-name"><span class="dm-was">Lorry deck</span><span class="dm-now">{m.next ? "Tomorrow's lorry" : 'No lorry tomorrow'}</span></span>
        </div>
      </div>
      <div class="dm-mid">
        {compact && <header class="pt-deal-title"><b>Day {s.day} / {replay ? 'The deal' : 'Morning'}</b>
          <h2>{replay ? 'Today’s market' : 'The market opens'}</h2>
          <div><span>Today’s event</span><span>Today’s lorry</span></div></header>}
        <div class="dm-row">
          <div class="dm-tc" data-d="event">
            {m.events ? (
              <>
                {dealing && <div class="dm-back" aria-hidden="true">{compact ? <img class="md-deck" src={printCard('back', 'event')} alt="" /> : <DeckBack deck="event" />}</div>}
                {/* PLAN-164 (the owner): a morning with no event (Day 1) draws the printed Calm Day card */}
                <div class="dm-face">{compact && printCard('event', m.event?.id ?? 'calm')
                  ? <img class="pt-print" src={printCard('event', m.event?.id ?? 'calm')} alt={m.event?.title ?? 'Calm Day'} />
                  : m.event ? <Gazette event={m.event} eager /> : <CalmCard text={`${noEventWords(s)}. Nothing changes today.`} eager />}</div>
              </>
            ) : <div class="dm-none"><b>No events</b><span>{noEventWords(s)}</span></div>}
          </div>
          <div class="dm-tc" data-d={m.lorry ? 'lorry' : 'none'}>
            {compact && m.lorry && printCard('lorry', m.lorry.name)
              ? <div class="dm-face pt-deal-load-face">
                  <img class="pt-print" src={printCard('lorry', m.lorry.name)} alt={m.lorry.name} />
                  {hl && <i style={{ top: ((185 + 56.6 * (m.stalls - 2)) / 6.16) + '%' }} />}
                </div>
              : compact && !m.lorry && !s.event?.noDelivery
              ? <div class="dm-face"><img class="pt-print" src={printCard('back', 'lorry')} alt="Today’s delivery" /></div>
              : m.lorry
              ? <div class="dm-face"><DiceLorryCard card={m.lorry} stalls={hl ? m.stalls : undefined} count={lorryCount(s, m.lorry)} no={lorryNo(m.lorry)} /></div>
              : <div class="dm-none"><b>No lorry today</b><span>Lorry Breakdown</span></div>}
          </div>
        </div>
        {compact && !replay && s.phase === 'morning' && <DawnCrowd s={s} viewer={viewer} shared={shared} />}
        {compact && !replay && dealing && <button type="button" class="md-skip">Skip deal</button>}
        <div class="dm-notes-at">
          {s.config.r7 && <MarketPrices s={s} />}
          {compact && <MorningSummary s={s} viewer={viewer} shared={shared} />}
          <MorningCard s={s} viewer={viewer} lost={lost} juice={juice} table={!replay} shared={shared} notes shown={stage !== 'deal'} />
        </div>
        {replay && <p class="dm-hint">Tap anywhere to go back</p>}
      </div>
    </div>
  );
}
