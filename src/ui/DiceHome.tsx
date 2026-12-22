// The home screen the app opens on (PLAN-154): the Dice Market, the game as it is played now. Top to bottom: the four
// fruit lanes (the band the opening folds into), the title with the gear for Settings, the waiting game (Continue or a
// new game), the ways to play (against the computers, Pass & Play, PLAN-167: with friends online), How to play (DiceGuide.tsx, the owner's
// sheet), and apart from them all, one icon for the Classic Fruit Market. Classic is its own edition with its own home
// (Home.tsx): its modes, rules and saved games are never shown here.
import type { GameState } from '../engine/game';
import { Face } from './art';
import { RIVALS } from '../engine/data';
import { LaneBand } from './Home';
import { PlayIcon, continueWords } from './HomeCards';
import { DESKTOP_MODE_NOTE, inDesktopMode } from './phoneFit';
import { myAvatar } from './looks';
import { waitingGame } from './paused';
import { GUIDE_TAG } from './DiceGuide';
import { loadDiceStats, type DiceStats } from './store';
import { useTableEntry } from './tabletop/entryLoader';
import { setView, useSuitable, useTabletop } from './tabletop/preference';
import './journey-home.css';
import './diceHome.css';
import { PortraitHome } from './portrait/Entry';

export interface DiceHomeProps {
  /** The Dice Market's saved game (store.ts slot 'dice'), if any. */
  game: GameState | null;
  notice: string | null;
  onContinue: () => void;
  /** New game while a game waits: asks first, as starting over ends it. */
  onNewGame: () => void;
  onComputer: () => void;
  onOnePhone: () => void;
  /** PLAN-167: a private room for the Dice Market (open one, or join with a code). */
  onFriends: () => void;
  /** PLAN-167: the code of a room match left mid-way on this phone, to go back to (null: none). */
  room: string | null;
  onRoom: (code: string) => void;
  onGuide: () => void;
  onClassic: () => void;
  onSettings: () => void;
}

function GearIcon() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
      <path fill="currentColor" fill-rule="evenodd" d="M10.3 1h3.4l.5 2.6c.6.2 1.2.5 1.7.9l2.5-.9 1.7 2.9-2 1.7a7 7 0 0 1 0 1.9l2 1.7-1.7 2.9-2.5-.9c-.5.4-1.1.7-1.7.9l-.5 2.6h-3.4l-.5-2.6a7 7 0 0 1-1.7-.9l-2.5.9-1.7-2.9 2-1.7a7 7 0 0 1 0-1.9l-2-1.7 1.7-2.9 2.5.9c.5-.4 1.1-.7 1.7-.9zM12 7.6a2.9 2.9 0 1 0 0 5.8 2.9 2.9 0 0 0 0-5.8z" transform="translate(0 2)" />
    </svg>
  );
}

/** An open book, for How to play. */
function BookIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round">
      <path d="M12 6c-2-1.5-5-2-9-2v14c4 0 7 .5 9 2 2-1.5 5-2 9-2V4c-4 0-7 .5-9 2zM12 6v14" />
    </svg>
  );
}

/** A shopfront with an awning: the Classic Fruit Market's icon. */
function ClassicIcon() {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">
      <path d="M3 10l2-6h14l2 6M3 10c0 1.7 1.3 3 3 3s3-1.3 3-3c0 1.7 1.3 3 3 3s3-1.3 3-3c0 1.7 1.3 3 3 3s3-1.3 3-3M5 13v7h14v-7M10 20v-5h4v5" />
    </svg>
  );
}

export function DiceHome(p: DiceHomeProps) {
  const w = waitingGame(p.game);
  const me = myAvatar();
  const rivals = RIVALS.filter((r) => r.avatar !== me).slice(0, 3);
  const rec = loadDiceStats();
  const suitable = useSuitable();
  const tabletop = useTabletop();
  const entry = useTableEntry(tabletop);
  if (tabletop) return entry
    ? <entry.Home {...p} record={rec.played > 0 ? diceRecordWords(rec) : ''}
        gear={<GearIcon />} classic={<ClassicIcon />} book={<BookIcon />} />
    : <div role="status">Opening Fruit Market…</div>;
  if (import.meta.env.MODE !== 'single') return <PortraitHome {...p} record={rec.played > 0 ? diceRecordWords(rec) : ''}
    suitable={suitable} rivals={rivals.map(r => r.avatar)} gear={<GearIcon />} classic={<ClassicIcon />} book={<BookIcon />} />;
  return (
    <div class="home hm jh dh">
      <div class="hm-in">
        <LaneBand />
        <div class="hm-title jh-top dh-top">
          <h1 class="hm-name">Fruit<br /> Market</h1>
          {suitable && <button class="sb-btn" type="button" data-a="tabletop" style={{ width: 'auto', marginLeft: 'auto' }}
            onClick={() => setView('tabletop')}>Tabletop</button>}
          <button class="jh-gear" data-a="settings" aria-label="Settings" onClick={p.onSettings}><GearIcon /></button>
        </div>
        {inDesktopMode() && <p class="save-notice jh-desk" role="status">{DESKTOP_MODE_NOTE}</p>}
        <div class="hm-rest dh-rest">
          {p.notice && <p class="save-notice" role="status">{p.notice}</p>}
          <p class="dh-tag">2–6 players · 7 days · Most cash wins. {GUIDE_TAG}</p>
          {rec.played > 0 && <p class="dh-rec" data-a="dice-record">{diceRecordWords(rec)}</p>}
          {w && (
            <div class="jh-go-row dh-wait">
              <button class="jh-go jh-cont" data-a="continue-dice" aria-label={`Continue, ${continueWords(w)}`} onClick={p.onContinue}>
                <PlayIcon /><span><b>Continue</b><small>Day {w.day} of {w.days} · {w.stalls} stalls</small></span>
              </button>
              <button class="jh-new" data-a="dice-new" aria-label="New game" onClick={p.onNewGame}>New game</button>
            </div>
          )}
          <div class="dh-ways">
            <button class="dh-way dh-computer" data-a="dice-computer" onClick={p.onComputer}>
              <span class="dh-wt"><b>Play vs computers</b><small>Easy, Normal or Hard rivals</small></span>
              <span class="dh-faces" aria-hidden="true">{rivals.map((r) => <Face who={r.avatar} size={26} />)}</span>
            </button>
            <button class="dh-way dh-phone" data-a="dice-phone" onClick={p.onOnePhone}>
              <span class="dh-wt"><b>Pass &amp; Play</b><small>Friends share this phone</small></span>
            </button>
            {/* PLAN-167: online with friends; a match left mid-way is gone back to from here */}
            {p.room ? (
              <button class="dh-way dh-friends" data-a="dice-room-back" onClick={() => p.onRoom(p.room!)}>
                <span class="dh-wt"><b>Back to your room</b><small>{`Room ${p.room} · your game goes on`}</small></span>
              </button>
            ) : (
              <button class="dh-way dh-friends" data-a="dice-friends" onClick={p.onFriends}>
                <span class="dh-wt"><b>Play with friends</b><small>Online, with a code or a link</small></span>
              </button>
            )}
            <button class="dh-way dh-guide" data-a="guide" onClick={p.onGuide}>
              <BookIcon /><span class="dh-wt"><b>How to play</b><small>The rules on one page</small></span>
            </button>
          </div>
          <button class="dh-classic" data-a="classic" aria-label="Classic Fruit Market, the original game" onClick={p.onClassic}>
            <ClassicIcon /><span><b>Classic</b><small>The original game</small></span>
          </button>
        </div>
      </div>
    </div>
  );
}

/** PLAN-155: the line of the Dice Market's own record on its home (shown once a game is finished). */
export function diceRecordWords(r: DiceStats): string {
  // PLAN-169: the best is cash now; a record from before keeps no best until a game without stars is finished.
  return `Your games ${r.played} · Wins ${r.wins}${r.bestCash !== undefined ? ` · Best $${r.bestCash}` : ''}`;
}
