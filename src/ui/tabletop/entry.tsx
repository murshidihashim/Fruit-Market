import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { CHARACTER_TRAIT, RIVALS, TRAITS } from '../../engine/data';
import { DICE_DAYS } from '../../engine/diceSetup';
import { NAME_MAX } from '../../net/protocol';
import type { DiceHomeProps } from '../DiceHome';
import { continueWords, PlayIcon } from '../HomeCards';
import { CardPop } from '../cardZoom';
import { DICE_TRAIT_TEXT } from '../diceWords';
import { fx } from '../fx';
import { isReduced } from '../motion';
import { waitingGame } from '../paused';
import { fitName } from '../store';
import { coinFace, pieceImage } from './assets';
import { setView, usePov } from './preference';
import { printCard } from './printIndex';
import { drawTimber } from './timber';
import './entry.css';

// The same grain, lighting and board seams as the 3D table, without loading a renderer.
function Timber() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (ctx) drawTimber(ctx);
  }, []);
  return <canvas aria-hidden="true" class="pe-timber" ref={canvas} width="2048" height="1152" />;
}

function CameraSwitch() {
  const active = usePov();
  return <button type="button" class="pe-key pe-camera" data-a="pov" aria-pressed={active}
    onClick={() => setView(active ? 'tabletop' : 'pov')}>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true">
      <path d="M2 12Q12 -4 22 12Q12 28 2 12Z" /><circle cx="12" cy="12" r="3.4"/>
    </svg>
    Shopkeeper POV{active ? ' ✓' : ''}
  </button>;
}

function Compact() {
  return (
    <button type="button" class="pe-key" data-a="compact" onClick={() => setView('compact')}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true">
        <rect x="5" y="2" width="14" height="20" rx="2" /><path d="M10 18h4" />
      </svg>
      Compact view
    </button>
  );
}

function Awning() {
  return <div class="pe-awning" aria-hidden="true">{Array.from({ length: 13 }, (_, i) => <i key={i} />)}</div>;
}

// These three examples are fixed, independent of the save and any cards in the game.
const examples = [
  { name: 'Tourist Bus', src: printCard('event', 'touristBus'), hint: 'The event changes the market for the day.' },
  { name: 'Driver Gopal', src: printCard('customer', 'Gopal'), hint: 'This customer wants three watermelons at up to $5 each.' },
  { name: 'Rosa', src: printCard('shopkeeper', 'Rosa'), hint: DICE_TRAIT_TEXT.haggler },
];

function Display() {
  const [card, inspect] = useState<typeof examples[number]>();
  return (
    <>
      <div class="pe-fan" role="group" aria-label="Explore the cards">
        {examples.map((c) => (
          <button type="button" key={c.name} aria-label={`Inspect ${c.name}`} aria-haspopup="dialog"
            onClick={() => { fx.tap(); inspect(c); }}>
            <img src={c.src} alt="" draggable={false} />
          </button>
        ))}
      </div>
      <div class="pe-rack" aria-hidden="true">
        <img src={pieceImage('watermelon', 3)} alt="" />
        <img src={pieceImage('grape', 4)} alt="" />
        <img src={pieceImage('mango', 5)} alt="" />
        <img src={pieceImage('apple', 6)} alt="" />
      </div>
      <div class="pe-coins" aria-hidden="true">
        <img src={coinFace(5)} alt="" /><img src={coinFace(1)} alt="" /><img src={coinFace(1)} alt="" />
      </div>
      {card && (
        <CardPop title={card.name} wide onClose={() => inspect(undefined)}>
          <img class="pe-print" src={card.src} alt={card.name} />
          <p class="pe-hint">{card.hint}</p>
        </CardPop>
      )}
    </>
  );
}

type HomeProps = DiceHomeProps & { record: string; book: ComponentChildren; gear: ComponentChildren; classic: ComponentChildren };

export function Home(p: HomeProps) {
  const w = waitingGame(p.game);
  return (
    <main class={`pc-entry pe-home${isReduced() ? ' pe-still' : ''}`}>
      <Timber />
      <div class="pe-stage">
        <div class="pe-tools">
          <CameraSwitch />
          <Compact />
          <button type="button" class="pe-key" data-a="settings" aria-label="Settings" onClick={p.onSettings}>{p.gear} Settings</button>
        </div>
        <article class={`pe-sign${w ? ' pe-resume' : ''}`}>
          <Awning />
          <h1>Fruit <span>Market</span></h1>
          <p class="pe-tag">2–6 players · {DICE_DAYS} days · Most cash wins</p>
          {p.notice && <p class="pe-notice" role="status">{p.notice}</p>}
          {p.record && <p class="pe-record" data-a="dice-record">{p.record}</p>}
          <div class="pe-ways">
            {w && (
              <div class="pe-return">
                <button class="pe-way pe-primary" data-a="continue-dice" aria-label={`Continue, ${continueWords(w)}`} onClick={p.onContinue}>
                  <PlayIcon /><span>Continue<small>Day {w.day} of {w.days} · {w.stalls} stalls</small></span>
                </button>
                <button class="pe-way" data-a="dice-new" aria-label="New game" onClick={p.onNewGame}>New game</button>
              </div>
            )}
            <button class={w ? 'pe-way' : 'pe-way pe-primary'} data-a="dice-computer" onClick={p.onComputer}>
              <span>Play vs computers<small>Easy, Normal or Hard rivals</small></span><PlayIcon />
            </button>
            <button class="pe-way" data-a="dice-phone" onClick={p.onOnePhone}>
              <span>Pass &amp; Play<small>Share this screen</small></span><PlayIcon />
            </button>
            {p.room
              ? <button class="pe-way" data-a="dice-room-back" onClick={() => p.onRoom(p.room!)}>
                  <span>Back to your room<small>Room {p.room}</small></span><PlayIcon />
                </button>
              : <button class="pe-way" data-a="dice-friends" onClick={p.onFriends}>
                  <span>Play with friends<small>Online, with a code or a link</small></span><PlayIcon />
                </button>}
          </div>
          <div class="pe-links">
            <button data-a="guide" onClick={p.onGuide}>{p.book} How to play</button>
            <button data-a="classic" aria-label="Classic Fruit Market, the original game" onClick={p.onClassic}>{p.classic} Classic</button>
          </div>
        </article>
        <Display />
      </div>
    </main>
  );
}

interface SetupProps {
  value: string;
  taken: Record<string, string>;
  name: string;
  nameLabel: string;
  onName: (name: string) => void;
  onPick: (avatar: string) => void;
  phone: boolean;
  count: number;
  onBack: () => void;
  onStart: () => void;
  children: ComponentChildren;
}

export function Setup(p: SetupProps) {
  const [zoom, inspect] = useState(false);
  const deck = useRef<HTMLDivElement>(null);
  const current = Math.max(0, RIVALS.findIndex((r) => r.avatar === p.value));
  const shown = RIVALS[current];
  const perk = CHARACTER_TRAIT[shown.avatar];
  const text = DICE_TRAIT_TEXT[perk] ?? TRAITS[perk].text;
  const pick = (avatar: string) => {
    fx.tap();
    if (avatar === shown.avatar) inspect(true);
    else p.onPick(avatar);
  };
  const walk = (step: number) => {
    for (let i = 1; i < RIVALS.length; i++) {
      const index = (current + step * i + RIVALS.length) % RIVALS.length;
      if (p.taken[RIVALS[index].avatar]) continue;
      pick(RIVALS[index].avatar);
      deck.current?.querySelectorAll('button')[index]?.focus();
      break;
    }
  };
  return (
    <main class={`pc-entry pe-setup${isReduced() ? ' pe-still' : ''}`}>
      <Timber />
      <div class="pe-stage">
        <header class="pe-top">
          <button type="button" class="pe-key" aria-label="Back" onClick={p.onBack}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M11 4l-8 8 8 8M3 12h18" /></svg>
            Back
          </button>
          <h1>{p.phone ? 'Pass & Play' : 'Play vs computers'}</h1>
          <div class="pe-views">
            <CameraSwitch />
            <Compact />
          </div>
        </header>
        <section class="pe-deck">
          <h2 data-a="deck-tag">Select a shopkeeper</h2>
          <div ref={deck} class="pe-cards" role="group" aria-label="Choose your shopkeeper" onKeyDown={(e) => {
            if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
              e.preventDefault();
              walk(e.key === 'ArrowLeft' ? -1 : 1);
            }
          }}>
            {RIVALS.map((r) => {
              const taken = p.taken[r.avatar];
              const selected = r.avatar === shown.avatar;
              return (
                <button type="button" key={r.avatar} disabled={!!taken} aria-pressed={selected}
                  aria-label={`${r.name}, ${TRAITS[CHARACTER_TRAIT[r.avatar]].title}${taken ? ', taken by ' + taken : ''}`}
                  onClick={() => pick(r.avatar)}>
                  <img src={printCard('shopkeeper', r.avatar)} draggable={false} alt="" />
                  {selected && <i aria-hidden="true">✓</i>}
                  {taken && <span>Taken by {taken}</span>}
                </button>
              );
            })}
          </div>
        </section>
        <section class="pe-slip" aria-label={`The table, ${p.count} stalls`}>
          <Awning />
          <label>{p.nameLabel}
            <input maxLength={NAME_MAX} placeholder="Optional" aria-label={p.nameLabel} autocomplete="off" spellcheck={false}
              value={p.name} onInput={(e) => p.onName(fitName(e.currentTarget.value))} />
          </label>
          <div class="pe-detail" aria-live="polite">
            <div class="pe-perk">
              <h2>{shown.name} <span>· {TRAITS[perk].title}</span></h2>
              <button onClick={() => pick(shown.avatar)} aria-haspopup="dialog" aria-label={`Inspect ${shown.name}`}>
                <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2">
                  <circle cx="10" cy="10" r="7" /><path d="M15 15l7 7M10 6v8m-4-4h8" />
                </svg>
              </button>
            </div>
            <p>{text}</p>
          </div>
          <div class="pe-seats">
            {p.children}
            <p>{p.phone && 'Choose a person to edit their stall. '}Click a computer to change difficulty.</p>
          </div>
          <button class="pe-way pe-primary" data-a="start" onClick={p.onStart}>
            <span>Start game<small>{p.count} stalls · {DICE_DAYS} days · Most cash wins</small></span><PlayIcon />
          </button>
        </section>
      </div>
      {zoom && (
        <CardPop title={shown.name} wide onClose={() => inspect(false)}>
          <img class="pe-print" src={printCard('shopkeeper', shown.avatar)} alt={`${shown.name}. ${text}`} />
        </CardPop>
      )}
    </main>
  );
}
