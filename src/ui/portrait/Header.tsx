import { useState } from 'preact/hooks';
import { FRUIT } from '../../engine/data';
import { isMarketDay, type GameState } from '../../engine/game';
import { standing } from '../../engine/story';
import { Face } from '../art';
import { nextLorry, todaysLorry } from '../boardModel';
import { useCashShown, shownCash } from '../cashShown';
import { RushSeats } from '../game/saleMotion';
import { useDiceRush } from '../diceRushShown';
import { TrapBox } from '../focusTrap';
import { dayName, stepSaid, type OnTable } from '../game/panels/TopBar';
import { beforeArrival } from '../table';
import { fruitIcon } from '../tabletop/assets';
import { printBack, printCard } from '../tabletop/printIndex';

interface Props {
  s: GameState; viewer: number; shared: boolean; night: boolean; on?: OnTable;
  onMenu: () => void; onPeek: () => void; onEvent: () => void; peeking: boolean;
}

const phases = { morning: 'Morning', order: 'Orders', buy: 'Buy', stall: 'Offer', bid: 'Price',
  tie: 'Tie', reveal: 'Rush', evening: 'Evening', over: 'Final cash' } as const;

/** Use the projected state. A back is addressed by its public fruit clues only. */
export function tomorrowCards(s: GameState, viewer: number, shared: boolean) {
  if (s.day >= s.config.days) return [];
  const before = beforeArrival(s);
  const front = before ? s.nextForecast : s.forecast;
  const queue = before ? s.nextQueue : s.queue;
  return [...(front ? [front] : []), ...(queue ?? [])].map(card => {
    const known = !!card.name && (!card.walkIn || card.seenBy?.length === s.players.length ||
      (!shared && card.seenBy?.includes(viewer)));
    const names = card.wants.map(w => FRUIT[w.fruit].name).sort().join(' and ');
    return { id: card.id, src: known ? printCard('customer', card.name) : printBack(card.wants.map(w => w.fruit)),
      label: known ? 'Expected customer, ' + names : 'Walk-in, ' + names };
  });
}

export function PortraitHeader({ s, viewer, shared, on, night, onMenu, onEvent, onPeek, peeking }: Props) {
  useCashShown();
  const [open, setOpen] = useState(false);
  const [inspect, setInspect] = useState<number | null>(null);
  const days = s.config.days;
  const today = todaysLorry(s);
  const cards = tomorrowCards(s, viewer, shared);
  const next = s.day < days ? s.nextFarmer : null;
  const prints = next ? [{ id: -1, src: printCard('lorry', next.name), label: next.name }, ...cards] : cards;
  const shown = { ...s, players: s.players.map((p, i) => ({ ...p, cash: shownCash(i, p.cash) })) };
  const rank = standing(shown, viewer);
  const me = shown.players[viewer];
  const rush = useDiceRush();
  const step = night ? 'Night' : on === 'order' ? 'Orders' : on === 'bell' && rush === 0 ? 'Bell' : phases[s.phase];
  const close = () => { if (inspect !== null) setInspect(null); else setOpen(false); };
  const priority = typeof s.priorityNext === 'number' && s.players[s.priorityNext] ? s.priorityNext : null;

  return <header class="tk-top pt-header">
    <div class="pt-nav">
      <button class="pt-menu" type="button" onClick={onMenu} aria-label="Menu">
        <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" /></svg>
      </button>
      <strong class="tk-day pt-day" aria-label={dayName(s.day, days, stepSaid(s.phase, night, on))}>
        <b>Day {s.day}</b><i>/</i>{step}
      </strong>
      <button class="pt-cash" data-a="dice-peek" aria-haspopup="dialog" aria-expanded={peeking}
        aria-label={`Rank ${rank.rank} of ${rank.of}. Cash $${me.cash}. View stalls`} onClick={onPeek}>
        <Face who={me.avatar} size={35} /><b data-a={`p${viewer}-cash`}>${me.cash}</b>
        <svg width="14" height="10" viewBox="0 0 14 10" aria-hidden="true"><path d="M2 2l5 5 5-5" stroke="currentColor" stroke-width="2" fill="none" /></svg>
      </button>
    </div>
    {s.phase === 'reveal' && rush !== null ? <RushSeats s={s} viewer={viewer} shared={shared} at={rush} /> : <>
    <div class="pt-strips">
      <button class="pt-next" type="button" onClick={() => setOpen(true)} disabled={!prints.length} aria-haspopup="dialog">
        {s.day < days ? <span>Tomorrow<small>{isMarketDay(s, s.day + 1) ? 'Market Day' : priority !== null ? 'First buyer' : 'Tap to see'}</small></span>
          : <span>Final day<small>Most cash wins</small></span>}
        <span class="pt-fan" style={{ '--pt-count': Math.max(1, prints.length) }}>
          {prints.map(card => <img key={card.id} data-tm={card.id >= 0 ? card.id : undefined} data-a={card.id === -1 ? 'tm-lorry' : undefined}
            draggable={false} src={card.src} alt={card.label} />)}
        </span>
      </button>
      <button type="button" class="tk-event pt-news" onClick={onEvent} aria-label={`Today's event and lorry. ${s.event?.title ?? 'Calm Day'}. ${today?.name ?? ''}`}>
        <img src={printCard('event', s.event?.id ?? 'calm')} alt="" />
        <img src={today ? printCard('lorry', today.name) : printCard('back', 'lorry')} alt="" />
        <span>Event<br />+ lorry</span>
      </button>
    </div>
    <ol class="pt-week" aria-label="Market week">
      <li aria-hidden="true">Market week</li>
      {Array.from({ length: days }, (_, i) => {
        const market = isMarketDay(s, i + 1);
        return <li key={i} class={market ? 'pt-market' : ''} aria-current={i + 1 === s.day ? 'date' : undefined}
          aria-label={`Day ${i + 1}${market ? ', Market Day' : ''}`}>{i + 1}</li>;
      })}
    </ol>
    </>}
    {open && <div class="pt-shade" onClick={e => { e.stopPropagation(); close(); }}>
      <TrapBox role="dialog" aria-label="Tomorrow at the market" aria-modal="true" class="pt-look" onClick={e => e.stopPropagation()} onEscape={close}>
        <h2>Tomorrow · Day {s.day + 1}</h2>
        {inspect === null ? <>
          {isMarketDay(s, s.day + 1) && <p>Market Day · Bid for a standing order</p>}
          {priority !== null && <p>{priority === viewer ? 'You buy' : s.players[priority].name + ' buys'} first tomorrow.</p>}
          {next && <><h3>{next.name}</h3><div class="pt-load">{nextLorry(s)?.map(line =>
            <span key={line.f}><img src={fruitIcon(line.f)} alt={FRUIT[line.f].name} /> ×{line.n}</span>)}</div></>}
          <div class="pt-prints">{prints.map((card, i) => <button key={card.id} onClick={() => setInspect(i)}><img src={card.src} alt={card.label} /></button>)}</div>
          <p>Tap a card for a closer look.</p>
        </> : <img class="pt-full" src={prints[inspect]?.src} alt={prints[inspect]?.label} />}
        <button type="button" class="pt-back" onClick={close}>{inspect === null ? 'Back to the market' : 'Back to tomorrow'}</button>
      </TrapBox>
    </div>}
  </header>;
}
