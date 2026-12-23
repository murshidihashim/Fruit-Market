// The owner sees tomorrow's permitted faces, the upgrade deck and their own choices.
// All commitments go to the same actor, validation and turn driver as the Compact sheet.
import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import {
  FAVOURS, FRUIT, MAX_UPGRADES, UPGRADES, lookOf, prefOf, type FruitId, type UpgradeId,
} from '../../engine/data';
import {
  favourChoices, buyLimit, canKeepFavour, canPlayFavour, canShade, canUpgrade, charmerKeep, eveningOpen,
  isDraftNight, nightOutlook, shadeCap, shadePick, specialtyPick, upgradeCost, type Customer,
} from '../../engine/game';
import { heatwaveLine, tonightText } from '../../engine/story';
import { boxOf } from '../anim';
import { tomorrowHint } from '../diceEvening';
import { PREF_DIE } from '../diceMode';
import { favourBonusLine, favourText, upgradeText } from '../diceWords';
import { fx } from '../fx';
import { noteOffer } from '../game/dayBeats';
import { eveningWaitLine, priorityNote } from '../game/evening';
import { colourFoot, colourTag, offersTonight, shadeHold } from '../panel';
import { fruitIcon, fruits } from './assets';
import { printBack, printCard } from './printIndex';
import type { TableProps } from './types';
import './evening.css';

function deciding({ s, c, viewer }: TableProps) {
  // Online, everyone can act at once. The current turn index may name a different stall.
  return c.activeHuman && c.actor === viewer && !c.busy && !c.handoffDue && !c.night && eveningOpen(s, viewer);
}
function noRepeat(e: KeyboardEvent) {
  if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault();
}

function Inspect({ src, label, children, close }: {
  src: string; label: string; children: ComponentChildren; close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const node = ref.current;
    node?.showModal();
    return () => node?.close();
  }, []);
  return <dialog class="pc-night-zoom" aria-label={label} ref={ref} onCancel={close}
    onClick={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) close(); }}
    onKeyDownCapture={noRepeat}>
    <div class="pc-night-detail">
      <img src={src} draggable={false} alt={label} />
      <div class="pc-night-text">
        <h2>{label}</h2>
        {children}
        <button type="button" data-a="de-back" class="pc-night-back" onClick={close}>Back to the table</button>
      </div>
    </div>
  </dialog>;
}

/** No customer identity, quantity, preference or ceiling for an unseen walk-in, even in a tooltip. */
function TomorrowCard({ card, viewer }: { card: Customer; viewer: number }) {
  const [open, setOpen] = useState(false);
  const seen = !card.walkIn || card.seenBy?.includes(viewer);
  const ids = fruits.filter((f) => card.wants.some((w) => w.fruit === f));
  const src = seen ? printCard('customer', card.name) : printBack(ids);
  const name = seen ? lookOf(card.name).title : 'Walk-in';
  const details = seen ? card.wants.map((w) => `${w.qty} ${(w.qty === 1 ? FRUIT[w.fruit].name : FRUIT[w.fruit].plural).toLowerCase()} · $${w.max}`)
    : ids.map((f) => FRUIT[f].name);
  const tag = seen ? `${card.walkIn ? 'Private · ' : ''}${PREF_DIE[card.pref ?? prefOf(card.name)]}` : '';
  return <>
    <button type="button" class="pc-night-forecast" aria-haspopup="dialog"
      onClick={() => { fx.tap(); setOpen(true); }}>
      <img data-wood="card" src={src} alt="" draggable={false} />
      <span><b>{name}</b>{details.map((line) => <span key={line}>{line}</span>)}{tag && <em>{tag}</em>}</span>
    </button>
    {open && <Inspect src={src} label={name} close={() => setOpen(false)}>
      {details.map((line) => <p key={line}>{line}</p>)}
      <p>{seen ? `${tag} · Prices before tomorrow’s event.` : 'Only the fruit types are visible.'}</p>
    </Inspect>}
  </>;
}

function BuildCard({ props, id, owned }: { props: TableProps; id: UpgradeId; owned: boolean }) {
  const { s, viewer, c } = props;
  const [open, show] = useState(false);
  const [choice, choose] = useState<FruitId | null>(null);
  const card = useRef<HTMLImageElement>(null);
  const pl = s.players[viewer];
  const cost = upgradeCost(s.config, id);
  const leftAfterBuild = MAX_UPGRADES - pl.upgrades.length - 1;
  const selected = id === 'specialty' ? (owned ? pl.specialty : choice ?? specialtyPick(s, viewer)) : undefined;
  const why = canUpgrade(s, viewer, id, selected);
  const ready = deciding(props) && !owned && !why;
  const title = UPGRADES[id].title;
  const src = printCard('upgrade', id);
  const foot = colourTag(s, viewer, id);
  const close = () => { show(false); choose(null); };
  const build = () => {
    if (!ready || canUpgrade(s, viewer, id, selected)) return;
    noteOffer(viewer, id, boxOf(card.current));
    close();
    c.act({ kind: 'upgrade', upgrade: id, ...(selected ? { fruit: selected } : {}) });
  };
  return <>
    <button type="button" class="pc-night-offer" data-up={owned ? undefined : id}
      data-available={ready ? 'yes' : 'no'} aria-haspopup="dialog" disabled={c.busy}
      aria-label={`Inspect ${title}. ${owned ? 'Built' : '$' + cost}. ${why ?? upgradeText(id)}`}
      onClick={() => { fx.tap(); show(true); }}>
      <img data-wood="card" ref={card} src={src} draggable={false} alt="" />
      <strong>{title}</strong>
      <span><b>{owned ? 'Built' : `$${cost}`}</b>
        {owned ? selected ? FRUIT[selected].name : foot : pl.cash < cost ? `Short $${cost - pl.cash}` : foot}</span>
    </button>
    {open && <Inspect src={src} label={title} close={close}>
      <strong data-a="dice-evening-up">{colourFoot(s, viewer, id)}{owned ? ' · Built' : ` · $${cost}`}</strong>
      <p>{upgradeText(id)}</p>
      {id === 'barrow' && pl.trait === 'basket' && <p>
        Big Basket adds one, for {buyLimit({ ...pl, upgrades: [id], extraBuy: 0 }, s.config)} a day with the Handcart.
      </p>}
      {owned && selected && <p>{FRUIT[selected].name}</p>}
      {!owned && selected && !why && <div class="pc-night-pick" role="group" aria-label="Name the Specialty Stand fruit">
        {fruits.map((f) => <button key={f} type="button" disabled={!ready} aria-pressed={selected === f} onClick={() => choose(f)}>
          <img src={fruitIcon(f)} alt="" />{FRUIT[f].name}
        </button>)}
      </div>}
      {!owned && (why ? <p class="pc-night-warn">{why}.</p> : <>
        <p>${pl.cash} → ${pl.cash - cost} in hand · {leftAfterBuild ? `${leftAfterBuild} slot left` : 'Fills your last slot'}</p>
        <button type="button" class="pc-night-commit" data-a="de-build" disabled={!ready} onClick={build}>
          Build for ${cost}{selected ? ` · ${FRUIT[selected].name}` : ''}
        </button>
      </>)}
    </Inspect>}
  </>;
}

export function Evening(props: TableProps) {
  const { s, viewer, c } = props;
  if (s.phase !== 'evening' || !s.players[viewer] || c.handoffDue || c.night || (c.shared && c.actor !== viewer)) return null;
  const pl = s.players[viewer];
  const slots = MAX_UPGRADES - pl.upgrades.length;
  const available = isDraftNight(s) ? offersTonight(s, viewer) : [];
  const owned = !available.length;
  const cards = owned ? pl.upgrades : available;
  const crowd = s.forecast ? [s.forecast, ...s.queue] : s.queue;
  const hint = tomorrowHint(s, viewer, s.forecast);
  const priority = priorityNote(s, viewer);
  const key = `${s.config.seed}/${s.day}/${viewer}`;
  return <section class="pc-night-board" data-a="dice-evening" key={key} aria-label="Evening"
    onKeyDownCapture={noRepeat} onClick={(e) => e.stopPropagation()}>
    <div class="pc-night-row">
      <h2>Tomorrow<small>Day {s.day + 1}</small></h2>
      {crowd.map((card) => <TomorrowCard key={card.id} card={card} viewer={viewer} />)}
      {!crowd.length && <b>No customers forecast</b>}
    </div>
    {s.config.r7 ? <div class="pc-night-heading">
      <h2>Before nightfall</h2>
      <span>{pl.favourOffer?.length ? 'Keep one Favour for your next buying turn.' : 'Check your rack before the fruit ages.'}</span>
    </div> : <><div class="pc-night-heading">
      <h2>{owned ? 'Your stall' : 'Build one upgrade'}</h2>
      <span>{pl.upgrades.length} of {MAX_UPGRADES} built · {slots ? `${slots} open ${slots === 1 ? 'slot' : 'slots'}` : 'Stall full'}</span>
    </div>
    <div class="pc-night-cards" aria-label="Upgrades">
      {cards.map((u) => <BuildCard key={`${u}-${owned}`} props={props} id={u} owned={owned} />)}
      {!cards.length && <b>Check your rack and tomorrow’s customers before lights out.</b>}
    </div>
    </>}
    <div class="pc-night-note" role="status">
      {priority ?? hint?.text ?? (owned ? 'Check your rack before lights out.' : 'Open a card to see what it does and how much cash you’ll keep.')}
    </div>
  </section>;
}

function Shade({ props }: { props: TableProps }) {
  const { s, viewer, c } = props;
  const pl = s.players[viewer];
  const chosen = pl.shade === undefined ? shadePick(s, viewer) : pl.shade;
  const cap = shadeCap(s.config);
  return <>
    <strong>Shade Cloth</strong>
    <span>{cap ? `Protect up to ${cap} ripe pieces, oldest first.` : 'Protect a fruit from ageing tonight.'}</span>
    <div class="pc-night-pick" role="group" aria-label="Fruit to shelter">
      {[...fruits, null].map((f) => {
        const hold = f && shadeHold(s, viewer, f);
        return <button type="button" key={f ?? 'none'} aria-pressed={chosen === f}
          aria-label={f && hold ? `${FRUIT[f].plural}. ${hold.said}` : 'None'}
          disabled={!deciding(props) || !!canShade(s, viewer, f)}
          onClick={() => { if (deciding(props)) c.act({ kind: 'shade', fruit: f }); }}>
          {f && hold ? <><img src={fruitIcon(f)} alt="" />{FRUIT[f].name}<b>×{hold.count}</b></> : 'None'}
        </button>;
      })}
    </div>
  </>;
}

function Keep({ props }: { props: TableProps }) {
  const { s, viewer, c } = props;
  const [index, inspect] = useState<number | null>(null);
  const pending = favourChoices(s.players[viewer], s.config);
  const pair = pending[0];
  if (!pair?.length) return null;
  const id = index === null ? undefined : pair[index];
  const bonus = id && favourBonusLine(id);
  const keep = () => {
    if (index === null || !deciding(props) || canKeepFavour(s, viewer, index)) return;
    inspect(null);
    fx.card();
    c.act({ kind: 'keep', pick: index });
  };
  return <>
    <strong>Keep one Favour{pending.length > 1 ? ` · ${pending.length} choices left` : ''}</strong>
    <div class="pc-night-draw">
      {pair.map((f, i) => <button type="button" key={i} aria-haspopup="dialog"
        disabled={!deciding(props)} onClick={() => inspect(i)}>
        <img data-wood="card" src={printCard('favour', f)} alt="" />{FAVOURS[f].title}
      </button>)}
    </div>
    <span>Lights out keeps {FAVOURS[pair[charmerKeep(pair)]].title}.</span>
    {id && <Inspect src={printCard('favour', id)} label={FAVOURS[id].title} close={() => inspect(null)}>
      <p>{favourText(id)}</p>
      {bonus && <p>{bonus.needs} · {bonus.text}</p>}
      <button type="button" class="pc-night-commit" onClick={keep} disabled={!deciding(props)}>Keep {FAVOURS[id].title}</button>
    </Inspect>}
  </>;
}

export function EveningControls(props: TableProps) {
  const { s, viewer, c } = props;
  if (s.phase !== 'evening' || !s.players[viewer] || c.handoffDue || c.night || (c.shared && c.actor !== viewer)) return null;
  const pl = s.players[viewer];
  const ready = deciding(props);
  const night = nightOutlook(s, viewer);
  const options = pl.favours.filter((_, i) => !canPlayFavour(s, viewer, i)).map((f) => FAVOURS[f].title);
  const done = () => { if (deciding(props)) { fx.tap(); c.act({ kind: 'endEvening' }); } };
  const hasChoice = eveningOpen(s, viewer);
  return <div class="pc-night-actions" onClick={(e) => e.stopPropagation()} onKeyDownCapture={noRepeat}>
    <div class="pc-night-left" key={`${s.day}/${viewer}`}>
      {!hasChoice ? <b role="status">{eveningWaitLine(c.waitingFor(c.eveningWaits))}</b>
        : pl.favourOffer?.length ? <Keep props={props} />
        : pl.trait === 'keeper' ? <Shade props={props} />
        : <>
          <strong>Overnight</strong>
          <span>{heatwaveLine(s, viewer)} {tonightText(night) ?? 'No fruit will spoil tonight.'}</span>
          {options.length > 0 && <b>Available Favours · {[...new Set(options)].join(' · ')}</b>}
        </>}
    </div>
    <div class="pc-night-done ev-lock">
      <b>Day {s.day + 1} tomorrow</b>
      <span>${pl.cash} in hand</span>
      <button type="button" data-a="de-done" class="pc-night-commit" disabled={!ready} onClick={done}>
        {hasChoice ? 'Lights out' : 'Waiting for stalls'}
      </button>
    </div>
  </div>;
}
