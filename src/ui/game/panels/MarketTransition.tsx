// The same printed customer pieces travel at dusk and at dawn. Only draw from
// the current seat's public view, never from tomorrow's unissued game state.
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { FRUIT } from '../../../engine/data';
import { walkInsOn, type GameState } from '../../../engine/game';
import { buyingRow, cardUp } from '../../diceBuy';
import { BEAT, isReduced, moveMs, ms } from '../../motion';
import { tomorrowCards } from '../../portrait/Header';
import { printBack, printCard } from '../../tabletop/printIndex';
import type { NightSlide } from '../animator';
import './marketTransition.css';

interface Seat { s: GameState; viewer: number; shared: boolean }
interface Props extends Seat { night?: NightSlide; morning: boolean; onSkip: () => void }

export function openingCards({ s, viewer, shared }: Seat) {
  const forecastSize = walkInsOn(s, s.day, null);
  return buyingRow(s).map(c => {
    const face = c.name && cardUp(s, c, shared ? null : viewer);
    return {
      id: c.id, deal: s.day === 1 || !!c.guest || s.queue.indexOf(c) >= forecastSize,
      src: face ? printCard('customer', c.name) : printBack(c.wants.map(w => w.fruit)),
      label: face ? c.name : 'Walk-in, ' + c.wants.map(w => FRUIT[w.fruit].name).sort().join(' and '),
    };
  });
}

type Cards = ReturnType<typeof tomorrowCards>;
function Row({ cards, label, slot }: { cards: Cards; label: string; slot: string }) {
  return <section class="md-line" data-row={slot} aria-label={label}>
    <b>{label}</b>
    <div style={{ '--md-count': Math.max(1, cards.length) }}>
      {cards.map(c => <img key={c.id} data-market-card={c.id} draggable={false} src={c.src} alt={c.label} />)}
    </div>
  </section>;
}

export function DawnCrowd(props: Seat) {
  const today = openingCards(props);
  const next = tomorrowCards(props.s, props.viewer, props.shared);
  return <div class="md-crowd">
    <Row cards={today} label="Today" slot="today" />
    {!!next.length && <Row cards={next} label="Tomorrow" slot="tomorrow" />}
  </div>;
}

// Deck to row. Keep today's established line-up in place on subsequent
// mornings. A new guest or extra walk-ins from today's event join at dawn.
export function dealCustomers(root: HTMLElement, seat: Seat, animations: Animation[]) {
  const pile = root.querySelector('.md-customers')?.getBoundingClientRect();
  if (!pile?.width) return;
  const today = openingCards(seat);
  for (const slot of ['today', 'tomorrow']) {
    const targets = root.querySelectorAll<HTMLElement>(`[data-row="${slot}"] img`);
    targets.forEach((el, i) => {
      if (slot === 'today' && !today[i]?.deal) return;
      const at = el.getBoundingClientRect();
      if (!at.width) return;
      const x = pile.left + pile.width / 2 - at.left - at.width / 2;
      const y = pile.top + pile.height / 2 - at.top - at.height / 2;
      const from = `translate(${x}px,${y}px) rotate(-9deg) scale(${pile.width / at.width})`;
      animations.push(el.animate([
        { opacity: 0, transform: from },
        { opacity: 1, transform: from, offset: .05 },
        { opacity: 1, transform: 'none' },
      ], { delay: dealDelay(slot, i), duration: BEAT.deal.travel, fill: 'backwards', easing: 'cubic-bezier(.27,.1,.23,1)' }));
    });
  }
}

const dealDelay = (row: string, index: number) => (row === 'today' ? 430 : 1070) + index * 82;

function NightQueue({ s, viewer, shared, night, onSkip }: Props) {
  // The driver commits the next state one frame before it clears night.
  // Retain the old public forecasts through that frame, not Day N+2.
  const [dusk] = useState(() => ({ day: s.day, cards: tomorrowCards(s, viewer, shared), lorry: s.nextFarmer }));
  const ref = useRef<HTMLDivElement>(null);
  const moving = typeof night === 'number';
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof night !== 'number' || isReduced()) return;
    const targets = el.querySelectorAll<HTMLElement>('.md-destination img');
    const motions: Animation[] = [];
    el.querySelectorAll<HTMLElement>('.md-origin img').forEach((from, i) => {
      const to = targets[i];
      if (!to) return;
      const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
      if (!b.width) return;
      const x = a.left - b.left + (a.width - b.width)/2;
      const y = a.top - b.top + (a.height - b.height)/2;
      const gap = night * .055;
      motions.push(to.animate([
        { transform: `translate(${x}px,${y}px) scale(${a.width / b.width})` },
        { transform: `translate(${x*.45}px,${y*.45}px) rotate(${i%2 === 0 ? -5 : 5}deg) scale(1.03)`, offset: .54 },
        { transform: 'none' },
      ], { fill: 'backwards', delay: i*gap, duration: Math.max(1, night - gap*(targets.length-1)), easing: 'cubic-bezier(.45,0,.3,1)' }));
    });
    return () => motions.forEach(a => a.cancel());
  }, [night]);

  return <div class="md-night" ref={ref} data-moving={moving || night === 'done' || undefined} onClick={onSkip}>
    <div class="md-night-table">
      <header><b>Nightfall · Day {dusk.day}</b><strong>Setting up Day {dusk.day + 1}</strong></header>
      <section class="md-origin" aria-hidden="true">
        <b>Tomorrow</b>
        <div>{dusk.cards.map(c => <span key={c.id}><img src={c.src} alt="" /></span>)}</div>
      </section>
      <div class="md-arrow" aria-hidden="true">↓</div>
      <section class="md-destination" aria-label="Tomorrow’s customers become today’s row">
        <b>Today · Day {dusk.day + 1}</b>
        <div>{dusk.cards.map(c => <span key={c.id}><img src={c.src} alt={c.label} /></span>)}</div>
      </section>
      {dusk.lorry && <div class="md-expected">
        <img src={printCard('lorry', dusk.lorry.name)} alt="" />
        <div><b>Next lorry</b><strong>{dusk.lorry.name}</strong></div>
      </div>}
      <button type="button">Skip nightfall</button>
    </div>
  </div>;
}

export function CustomerPile() {
  return <span class="md-customers"><span>Fruit<br/>Market</span></span>;
}

// Tabletop has no deal sheet. Deal the actual faces into the positions the
// board has laid out. Use a copy in viewport coordinates while they travel:
// the 3D board is scaled, and a full table further scales each customer.
function BoardDeal(initial: Seat) {
  // A render while the deal runs must not restart the sequence.
  const [props] = useState(initial);
  const { s } = props;
  const ref = useRef<HTMLDivElement>(null);
  const [showing, show] = useState(() => !isReduced());
  useLayoutEffect(() => {
    const host = ref.current;
    const table = host?.parentElement?.querySelector('.pc-stage');
    if (!host || !table || !showing) return;
    const animations: Animation[] = [];
    const ghosts: HTMLElement[] = [];
    const deal = (source: string, target: Element | null, delay: number, turn = false) => {
      const stack = host.querySelector(source);
      const image = target?.querySelector('img');
      if (!stack || !target || !image) return;
      const a = stack.getBoundingClientRect();
      const b = image.getBoundingClientRect();
      if (!a.width || !b.width) return;
      const card = image.cloneNode() as HTMLImageElement;
      card.alt = '';
      card.className = 'md-card-in-flight';
      card.style.cssText = `left:${b.left}px;top:${b.top}px;width:${b.width}px;height:${b.height}px`;
      const from = `translate(${a.left-b.left}px,${a.top-b.top}px) rotate(-7deg) scale(${a.width/b.width})`;
      const back = turn ? card.cloneNode() as HTMLImageElement : null;
      if (back) back.src = printCard('back','event');
      const flight = ms(BEAT.deal.travel);
      const start = moveMs(delay);
      for (const sprite of back ? [back, card] : [card]) {
        host.appendChild(sprite);
        ghosts.push(sprite);
        animations.push(sprite.animate([
          { transform: from, opacity: 0 }, { transform: from, opacity: 1, offset: .04 },
          { transform: 'none', opacity: 1 },
        ], { duration: flight, delay: start, fill: 'backwards', easing: 'cubic-bezier(.3,0,.2,1)' }));
        if (back) animations.push(sprite.animate([
          { transform: `perspective(900px) rotateY(${sprite === back ? 0 : 180}deg)` },
          { transform: `perspective(900px) rotateY(${sprite === back ? -180 : 0}deg)` },
        ], { duration: ms(BEAT.deal.flip), delay: start + flight, fill: sprite === back ? 'forwards' : 'both', composite: 'add', easing: 'ease-in-out' }));
      }
      const land = start + flight + (turn ? ms(BEAT.deal.flip) : 0);
      animations.push(target.animate([{ opacity: 0 }, { opacity: 0 }], { duration: land, fill: 'none' }));
      for (const sprite of back ? [back, card] : [card]) animations.push(sprite.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 1, delay: land, fill: 'forwards' }));
    };
    const D = BEAT.deal;
    if (s.config.events) deal('.md-event', table.querySelector('.pc-news-print'), D.event, true);
    if (!s.event?.noDelivery) deal('.md-lorry', table.querySelector('.pc-lorry'), D.event + D.lorryAfter);
    const today = openingCards(props);
    table.querySelectorAll('.pc-slot').forEach((card, i) => {
      if (today[i]?.deal) deal('.md-customers', card, dealDelay('today', i));
    });
    table.querySelectorAll('.pc-next .pc-small').forEach((card, i) => deal('.md-customers', card, dealDelay('tomorrow', i)));
    const timer = window.setTimeout(() => show(false), ms(D.event + D.lorryAfter + D.travel + D.hlWait + D.hl + D.pulse));
    return () => {
      window.clearTimeout(timer);
      animations.forEach(a => a.cancel());
      ghosts.forEach(el => el.remove());
    };
  }, [showing, props, s]);
  return showing ? <div class="md-board" ref={ref}>
    <section aria-label="Dealing the market">
      {s.config.events && <div><img class="md-event" src={printCard('back','event')} alt="" />Event</div>}
      <div><CustomerPile/>Customers</div>
      {!s.event?.noDelivery && <div><img class="md-lorry" src={printCard('back','lorry')} alt="" />Lorry</div>}
      <button type="button" onClick={() => show(false)}>Skip deal</button>
    </section>
  </div> : null;
}

export function MarketTransition(props: Props) {
  if (props.night !== undefined) return <NightQueue {...props} />;
  return props.morning ? <BoardDeal key={props.s.day} {...props} /> : null;
}
