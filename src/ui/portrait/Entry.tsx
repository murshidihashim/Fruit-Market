import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { CHARACTER_TRAIT, TRAITS } from '../../engine/data';
import type { DiceHomeProps } from '../DiceHome';
import { PlayIcon, continueWords } from '../HomeCards';
import { DICE_TRAIT_TEXT } from '../diceWords';
import { TrapBox } from '../focusTrap';
import { fx } from '../fx';
import { waitingGame } from '../paused';
import { inDesktopMode, DESKTOP_MODE_NOTE } from '../phoneFit';
import { coinFace, fruitIcon, fruits, pieceImage } from '../tabletop/assets';
import { setView } from '../tabletop/preference';
import { printCard } from '../tabletop/printIndex';
import './entry.css';

interface Sample {
  src: string;
  kind: string;
  title: string;
  detail: string;
}

export function keeperSample(name: string, avatar: string): Sample {
  const id = CHARACTER_TRAIT[avatar];
  const trait = TRAITS[id];
  return {
    src: printCard('shopkeeper', avatar), title: name,
    kind: 'Shopkeeper / ' + trait.title,
    detail: (DICE_TRAIT_TEXT[id] ?? trait.text).replace(/\bdice\b/g, 'fruit').replace(/\bdie\b/g, 'fruit'),
  };
}

// Printed specimens are independent of any unfinished game's deck.
const samples = [
  { src: printCard('event', 'touristBus'), title: 'Tourist Bus', kind: 'Market news / 14',
    detail: 'Add two walk-ins today, or one with two stalls. The row can hold two more customers than there are stalls.' },
  { src: printCard('customer', 'Gopal'), title: 'Driver Gopal', kind: 'Customer / Bargain',
    detail: 'Gopal wants three watermelons. He accepts any freshness and pays up to $5 for each one.' },
  { src: printCard('shopkeeper', 'Rosa'), title: 'Rosa', kind: 'Shopkeeper / Haggler',
    detail: 'When prices tie, Rosa sells first. Her ability takes effect before the customer compares freshness.' },
];

export function InspectSample({ card, close, back }: { card: Sample; close: () => void; back: string }) {
  return <TrapBox class="ep-inspect" role="dialog" aria-modal="true" aria-label={card.title} onEscape={close}
    onClick={e => { if (e.currentTarget === e.target) close(); }}>
    <button type="button" class="ep-key ep-x" aria-label="Close" onClick={close}>×</button>
    <img src={card.src} alt={card.title} draggable={false} />
    <article>
      <b>{card.kind}</b>
      <h2>{card.title}</h2>
      <p>{card.detail}</p>
      <button type="button" class="ep-key ep-gold" onClick={close}>{back}</button>
    </article>
  </TrapBox>;
}

export function PortraitHome(p: DiceHomeProps & {
  gear: ComponentChildren; classic: ComponentChildren; book: ComponentChildren;
  record: string; suitable: boolean; rivals: string[];
}) {
  const [sample, inspect] = useState<Sample>();
  const w = waitingGame(p.game);
  const room = p.room;
  return <div class={'home hm dh fm-portrait ep-home' + (w ? ' ep-saved' : '')}>
    <div class="ep-in">
      <div class="hm-lanes ep-canopy" aria-hidden="true">
        {(['grape', 'watermelon', 'mango', 'apple'] as const).map(f => <span key={f}><img src={fruitIcon(f)} alt="" /></span>)}
      </div>
      <header class="hm-title ep-title">
        <h1>Fruit<br/><span>Market</span></h1>
        <div>
          {p.suitable && <button class="ep-key" data-a="tabletop" onClick={() => setView('tabletop')}>Tabletop</button>}
          <button class="ep-key" data-a="settings" aria-label="Settings" onClick={p.onSettings}>{p.gear}</button>
        </div>
        <b>2–6 players · 7 days · Most cash wins</b>
      </header>
      <main class="hm-rest ep-ways">
        {inDesktopMode() && <p class="save-notice" role="status">{DESKTOP_MODE_NOTE}</p>}
        {p.notice && <p class="save-notice" role="status">{p.notice}</p>}
        {w && <div class="ep-pair">
          <button class="ep-key ep-way ep-gold" data-a="continue-dice" aria-label={`Continue, ${continueWords(w)}`} onClick={p.onContinue}>
            <span>Continue<small>Day {w.day} of {w.days} · {w.stalls} stalls</small></span><PlayIcon />
          </button>
          <button class="ep-key" data-a="dice-new" onClick={p.onNewGame}>New game</button>
        </div>}
        <button class={'ep-key ep-way' + (w ? '' : ' ep-gold')} data-a="dice-computer" onClick={p.onComputer}>
          <span>Play vs computers<small>Easy, Normal or Hard rivals</small></span>
          <span class="ep-rivals" aria-hidden="true">{p.rivals.map(avatar => <span key={avatar}><img src={printCard('shopkeeper', avatar)} alt="" /></span>)}</span>
        </button>
        <button class="ep-key ep-way" data-a="dice-phone" onClick={p.onOnePhone}>
          <span>Pass &amp; Play<small>Share this phone</small></span><PlayIcon />
        </button>
        {room ? <button class="ep-key ep-way" data-a="dice-room-back" onClick={() => p.onRoom(room)}>
          <span>Back to your room<small>Room {room}</small></span><PlayIcon />
        </button> : <button class="ep-key ep-way" data-a="dice-friends" onClick={p.onFriends}>
          <span>Play with friends<small>Join online with a code or link</small></span><PlayIcon />
        </button>}
        <div class="ep-pair ep-tools">
          <button class="ep-key" data-a="guide" onClick={p.onGuide}>{p.book}How to play</button>
          <button class="ep-key" data-a="classic" aria-label="Classic Fruit Market, the original game" onClick={p.onClassic}>{p.classic}Classic</button>
        </div>
        {p.record && <strong class="ep-record" data-a="dice-record">{p.record}</strong>}
      </main>
      <div class="ep-display">
        <div class="ep-fan" role="group" aria-label="Explore the cards">
          {samples.map(card => <button type="button" key={card.title} aria-label={'Inspect ' + card.title} aria-haspopup="dialog"
            onClick={() => { fx.tap(); inspect(card); }}><img alt="" src={card.src} draggable={false}/></button>)}
        </div>
        <div class="ep-stock" aria-hidden="true">
          <div>{fruits.map((fruit, i) => <img alt="" src={pieceImage(fruit, i + 3)} key={fruit} />)}</div>
          <span>{[5, 1, 1].map((n, i) => <img key={i} alt="" src={coinFace(n)} />)}</span>
        </div>
      </div>
    </div>
    {sample && <InspectSample card={sample} close={() => inspect(undefined)} back="Back to the stall" />}
  </div>;
}
