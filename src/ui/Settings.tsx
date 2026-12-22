// Settings: the switches (sound, vibration, Fast play, Reduced motion, music, reactions, game data), full
// screen, Replay the tutorial, your stats and About. Moved out of App.tsx (REP-140 A-02). PLAN-155: from the Dice Market,
// no reactions switch and the Dice Market's own record.
import { usePortraitOptions } from './portrait/options';
import { useState } from 'preact/hooks';
import { fx, setMusic } from './fx';
import { setStill } from './motion';
import { FAST_PLAY, REDUCED_MOTION, phoneStill } from './settingWords';
import { FullScreenButton } from './FullScreenButton';
import { resetTutorial } from './tutorial';
import { BackArrow } from './stampCard';
import { Toggle } from './Toggle';
import { loadDiceStats, loadSettings, loadStats, saveSettings, type Settings } from './store';
import { answerLink, forgetMe, linked, sessionHello } from '../net/player';

/** `dice`: opened from the Dice Market's home (PLAN-155): no online-only switch, and the Dice Market's own record in
 *  place of the Classic game's stats. */
export function SettingsScreen({ onBack, dice = false }: { onBack: () => void; dice?: boolean }) {
  const portrait = usePortraitOptions(dice);
  const [st, setSt] = useState<Settings>(loadSettings());
  // S19 (PLAN-110): "Replay the tutorial next game" says that it worked.
  const [replay, setReplay] = useState(false);
  // PLAN-134: the player number (asked for once on Home), and what "Forget my data" answered.
  const [link, setLink] = useState(linked());
  const [forgot, setForgot] = useState<'' | 'busy' | 'done' | 'later'>('');
  const stats = loadStats();
  const rec = loadDiceStats();
  // The phone's own reduced-motion setting: then the game's switch shows on (the phone's setting wins).
  const phone = phoneStill();
  const upd = (p: Partial<Settings>) => {
    const n = { ...st, ...p };
    setSt(n);
    saveSettings(n);
  };
  const privacy = <>
    {/* PLAN-133: the switch covers the match records too. PLAN-134: linking is its own switch, off until a yes. */}
    <Toggle on={st.analytics} set={(v) => upd({ analytics: v })} title="Share game data" text={portrait ? 'Anonymous counts and finished games.' : 'Counts and finished games, to fix crashes and balance the game. No names are sent.'} />
    <Toggle on={link && st.analytics} set={(v) => { answerLink(v); setLink(v); setForgot(''); if (v) sessionHello(); }} title="Link my games" text={portrait ? 'Group my games with a random number.' : 'A random player number, so your games can be counted together. Not your name, account or phone.'} />
  </>;
  const forget = <>
    <button class="btn wide po-forget" disabled={forgot === 'busy'} onClick={() => { fx.tap(); setForgot('busy'); void forgetMe().then((ok) => { setLink(false); setForgot(ok ? 'done' : 'later'); }); }}>Forget my data</button>
    {forgot === 'done' && <p class="tk-done" role="status">Done. Your player number and the games kept under it are deleted.</p>}
    {forgot === 'later' && <p class="tk-done" role="status">Your player number is gone from this phone. The server could not be reached: try again when online to delete the games kept under it.</p>}
  </>;
  const tutorial = <>
    <button class="btn wide" disabled={replay} onClick={() => { resetTutorial(); fx.tap(); setReplay(true); }}>Replay the tutorial next game</button>
    {replay && <p class="tk-done" role="status">Done. The tips will show in your next game.</p>}
  </>;
  const record = <>
    {dice
      ? (
        <div class="stats three" data-a="dice-stats">
          <div><b>{rec.played}</b><small>Games</small></div>
          <div><b>{rec.wins}</b><small>Wins</small></div>
          <div><b>{rec.bestCash !== undefined ? `$${rec.bestCash}` : '–'}</b><small>Best cash</small></div>
        </div>
      )
      : (
        <div class="stats">
          <div><b>{stats.played}</b><small>Games</small></div>
          <div><b>{stats.wins}</b><small>Wins</small></div>
          <div><b>${stats.bestCash}</b><small>Best</small></div>
          <div><b>{stats.totalSold}</b><small>Fruit sold</small></div>
        </div>
      )}
  </>;
  const about = <>
    <p>Fruit Market: a game designed by Murshidi bin Md Hashim.</p>
    <p class="muted">No ads. An account is optional and only keeps your trophies, looks and records. Your games stay on your phone. If you allow it, counts (like "a game was finished") and your finished games, without your name, are sent to help improve the game.</p>
    <p><a href="/privacy.html" target="_blank" rel="noopener">Privacy policy</a></p>
    <p class="muted">Version {__APP_VERSION__}</p>
  </>;
  return (
    <div class={portrait ? 'page tk-page settings fm-portrait po' : 'page tk-page settings'}>
      <header class="topbar"><button class="icon-btn" aria-label="Back" onClick={onBack}><BackArrow /></button><div class="day"><b>Settings</b></div></header>
      <main class="scroll pad">
        <section class="panel">
          {portrait && <h3>At the table</h3>}
          <Toggle on={st.sound} set={(v) => upd({ sound: v })} title="Sound" text="Coins, cards and cheers." />
          <Toggle on={st.haptics} set={(v) => upd({ haptics: v })} title="Vibration" text="A small buzz when you buy." />
          {/* PLAN-123: "Fast" speeds up every move on the table and the computers' turns (motion.ts setBaseSpeed), so it
              is named for what it does; Reduced motion is the game's own switch beside the phone's setting. */}
          {/* REP-140 B-15: the in-game menu has the same two switches, in the same words (settingWords.ts). */}
          <Toggle on={st.fast} set={(v) => upd({ fast: v })} title={FAST_PLAY.title} text={FAST_PLAY.text} />
          <Toggle on={st.still || phone} set={(v) => { upd({ still: v }); setStill(v); }} title={REDUCED_MOTION.title} text={REDUCED_MOTION.text(phone)} />
          <Toggle on={st.music} set={(v) => { upd({ music: v }); setMusic(v); }} title="Music" text="A gentle market tune." />
          {!dice && <Toggle on={st.reactions} set={(v) => upd({ reactions: v })} title="Show reactions" text="Emoji and short lines other players send in online games." />}
          {!portrait && <>{privacy}{forget}</>}
          <FullScreenButton />
          {!portrait && tutorial}
        </section>
        {portrait ? (
          <section class="panel">
            <h3>Your games</h3>
            {privacy}
            <details><summary>Your stats</summary>{record}</details>
            {tutorial}
            <details><summary>About &amp; privacy</summary>{about}</details>
            {forget}
          </section>
        ) : (
          <>
            <section class="panel"><h3>Your stats</h3>{record}</section>
            <section class="panel small"><h3>About</h3>{about}</section>
          </>
        )}
      </main>
      {portrait && <footer class="po-foot"><button class="btn primary" onClick={onBack}>Done</button></footer>}
    </div>
  );
}

declare const __APP_VERSION__: string;
