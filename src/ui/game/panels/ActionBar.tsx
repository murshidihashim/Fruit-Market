// The bar along the bottom: what's happening now, and the main button for this phase.
// While you buy, Undo and Done keep their places the whole time (PLAN-085): they are not taken away while a piece is
// on its way, and a tap on Done then is kept until the piece has landed.
import { FAVOURS } from '../../../engine/data';
import { count, diceOn, shelfSize, type Player } from '../../../engine/game';
import { Face } from '../../art';
import { fx } from '../../fx';
import { shownBoughtCount, shownMarket } from '../../tableShown';
import { lorryDue } from '../../table';
import { tokenOnItsWay } from '../../firstShown';
import { eveningWaitLine } from '../evening';
import { thenBuys } from '../../diceBuy';
import { canUndo } from '../turn';
import type { GameController } from '../useGameController';

export function ActionBar({ c, pl, limit, picker, online }: { c: GameController; pl: Player | undefined; limit: number; picker: number; online: boolean }) {
  const { s, busy, night, active, activeHuman, votedMe, waitingFor, humansNotVoted, humansMissingBids, eveningWaits, freeFruit, point } = c;
  // Rules 18: a stall with no ripe fruit takes no stocking or pricing turn, so its player was never asked.
  const nothingRipe = !!s.players[c.viewer] && count(s.players[c.viewer].stock, undefined, true) === 0;
  // REP-133 A-01: on a shared phone the next person's buttons wait for their hand-over (the bar keeps its room).
  // PLAN-123 (finding 1): while a rival's purchases are still travelling the game has already passed the turn on, so
  // the bar says whose purchases they are, and this stall's buttons come once they have landed.
  const rivalBeat = busy && s.phase === 'buy' && c.mover !== null && !c.ownBeat;
  // (and only once the market can be bought from: not while the lorry or the First token's beat still plays)
  const myBuy = s.phase === 'buy' && activeHuman && !!pl && !c.handoffDue && !rivalBeat && (!busy || c.ownBeat);
  const rivalBuy = s.phase === 'buy' && (!activeHuman || rivalBeat);
  const buyer = rivalBeat && c.mover !== null ? s.players[c.mover] : pl;
  // The lorry is unloading: buying has just started and a crate has not landed yet (PLAN-123: read from the lanes as
  // drawn, so the words go as the last crate lands).
  const unloading = busy && s.phase === 'buy' && !!lorryDue(s, shownMarket(s.market));
  // From the moment this stall opens to the end of the rush the round table lies over this bar with a foot of its own
  // (PLAN-099; panels/RushTable.tsx), and the game table does not draw the bar then.
  // A beat that plays by itself says what it is ('': a beat that has nothing to add here, and no other hint shows
  // then either). Not on your own buying turn: the buttons stay where they are.
  // PLAN-104: while the First token goes round the seats or slides to today's first buyer, the bar does not give away
  // where it lands: it keeps its room, empty, and your buying buttons wait too, until the token is there.
  const drawing = tokenOnItsWay();
  // PLAN-123: the lorry unloads while the token goes round (useGameController), so the bar says what is happening then
  // too, in words that do not give away where the token lands.
  const beat = drawing ? (unloading ? 'The lorry unloads · who buys first…' : '')
    : !busy || (myBuy && !unloading) ? null
    // The night's own heading says it (the text audit, entry 391): the bar is empty, and no other hint shows then.
    : night ? ''
    : s.phase === 'morning' || unloading ? 'The lorry unloads…'
    // The bell rings before the rush, and at the flip before a Favoured Trade question; a card just played travels to
    // its tag under the open rows (PLAN-085).
    : s.phase === 'reveal' || s.phase === 'tie' ? ''
    : null;
  const quiet = beat === null;
  const bought = pl ? shownBoughtCount(active, pl.boughtToday) : 0;
  // S9 (PLAN-110): what can still be bought is the smaller of the day's pieces and the shelf's free spaces.
  const room = pl ? Math.max(0, shelfSize(pl) - count(pl.stock)) : 0;
  const more = Math.min(Math.max(0, limit - bought), room);
  const after = point?.after;
  const dice = diceOn(s.config);
  return (
    <footer class="actionbar">
      {/* PLAN-146, Dice Market: while the lorry unloads the bar also offers to skip the unloading (a tap anywhere on the
          table does the same, as before) */}
      {!quiet && (dice && unloading && !night
        ? <><div class="hint-bar dz-hint">{drawing ? 'The lorry unloads · who buys first…' : 'The lorry unloads…'}</div><button class="btn ghost dz-skip" onClick={c.hurry}>Tap to skip</button></>
        : <div class="hint-bar">{beat}</div>)}
      {!busy && s.phase === 'morning' && (votedMe
        ? <div class="hint-bar waiting-dots">Waiting for {waitingFor(humansNotVoted)}</div>
        : picker >= 0 ? <div class="hint-bar">Pick a perk to start buying</div>
        : <button class="btn primary wide big" onClick={c.proceed}>Start buying</button>)}
      {myBuy && pl && !drawing && !unloading && (
        <>
          {/* S3 (DEC-120): Undo takes back purchases only. After a favour card it says so: it goes back to just after the
              card, which stays played. */}
          {/* PLAN-142, Dice Market: the arrow alone did not say what the button is, so it carries its word there too */}
          <button class={`btn ghost ${after || dice ? 'undo-after' : ''} ${dice ? 'dz-undo' : ''}`} aria-label={after ? `Undo purchases after ${FAVOURS[after].title}` : 'Undo purchases'} disabled={!canUndo(point, s, active, online)} onClick={c.undo}>{dice ? (after ? <>Undo<small>after {FAVOURS[after].title}</small></> : 'Undo') : <>↶{after && <small>after {FAVOURS[after].title}</small>}</>}</button>
          {/* A free fruit to pick is said on the Done button itself: a hint between the two buttons used to push Done
              along and make it narrower, and they keep their places the whole turn. */}
          <button class={`btn primary big ${dice ? 'dz-done' : ''}`} onClick={() => { fx.tap(); c.endBuy(); }}>{bought ? 'Done buying' : 'Skip buying'} <small class="btn-sub">{freeFruit !== null ? 'pick a free piece' : room === 0 ? (dice ? 'rack full' : 'shelf full') : dice ? (bought ? (s.queue.length ? 'Reveal walk-ins after buying' : `${more} more allowed`) : 'No purchases yet') : `${more} more allowed`}</small></button>
        </>
      )}
      {c.handoffDue && s.phase === 'buy' && <div class="hint-bar" />}
      {quiet && rivalBuy && (dice && buyer
        ? <div class="hint-bar dz-hint"><span>Waiting for {buyer.name}…</span><small>{thenBuys(s, rivalBeat && c.mover !== null ? c.mover : active)}</small></div>
        : <div class="hint-bar">{buyer && <Face who={buyer.avatar} size={22} />} {buyer?.name} is buying…</div>)}
      {quiet && s.phase === 'order' && <div class={`hint-bar ${online ? 'waiting-dots' : ''}`}>{online ? `Your bid is in. Waiting for ${waitingFor(humansMissingBids) || 'the others'}` : 'Rivals are bidding for the standing order…'}</div>}
      {quiet && s.phase === 'stall' && <div class={`hint-bar ${online ? 'waiting-dots' : ''}`}>{online ? `${nothingRipe ? 'Nothing ripe to sell' : 'Stall open'}. Waiting for ${waitingFor(humansMissingBids) || 'the others'}` : 'Rivals are filling their crates…'}</div>}
      {quiet && s.phase === 'bid' && <div class={`hint-bar ${online ? 'waiting-dots' : ''}`}>{online ? `Prices sealed. Waiting for ${waitingFor(humansMissingBids) || 'the others'}` : 'Rivals are setting secret prices…'}</div>}
      {quiet && s.phase === 'tie' && <div class="hint-bar">{pl && <Face who={pl.avatar} size={22} />} {pl?.name} has a tied price and is deciding…</div>}
      {!busy && s.phase === 'evening' && activeHuman && <button class="btn primary wide big" onClick={() => { fx.tap(); c.act({ kind: 'endEvening' }); }}>Lights out <small class="btn-sub">next day</small></button>}
      {/* an evening beat of your own (an upgrade being built): the bar keeps its room */}
      {busy && quiet && s.phase === 'evening' && activeHuman && <div class="hint-bar" />}
      {/* Rules 19: nobody waits for a turn in the evening. Online, once you have said Lights out, the bar says who the
          evening is still waiting for. Offline the computers decide as the evening opens, so the bar only keeps its room. */}
      {quiet && s.phase === 'evening' && !activeHuman && (online
        ? <div class="hint-bar waiting-dots">{eveningWaitLine(waitingFor(eveningWaits))}</div>
        : <div class="hint-bar" />)}
      {!busy && s.phase === 'reveal' && (votedMe
        ? <div class="hint-bar waiting-dots">Waiting for {waitingFor(humansNotVoted)}</div>
        : <button class="btn primary wide big" onClick={() => { c.setHandedTo(null); c.proceed(); }}>
            {s.day >= s.config.days ? 'See results' : 'Close for the day'}
          </button>)}
    </footer>
  );
}
