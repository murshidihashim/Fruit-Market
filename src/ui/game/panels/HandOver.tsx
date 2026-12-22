// Passing a shared phone (pass-and-play): the next person's name, what their turn is, and (S8, PLAN-110) their own day
// since they last held the phone. The screen hides the whole table: the last person's crate and price tags go with it
// (PLAN-099). Nothing of anyone else's is on it.
import { FAVOURS, type FavourId } from '../../../engine/data';
import { diceOn, fruitPricingOn, type GameState } from '../../../engine/game';
import { Face } from '../../art';
import { printCard } from '../../tabletop/printIndex';
import type { OwnDay } from '../dayWords';

/** What the next person is asked to do, by the step their turn is at (null: nothing to say). */
export function handOverAsk(s: GameState): string | null {
  // Dice Market 2.0: the Price step is the secret one (the Offer step is played in the open, with no hand-over).
  if (diceOn(s.config) && s.phase === 'bid') return fruitPricingOn(s.config) ? 'Your turn to set your prices. Keep them to yourself.' : 'Your turn to set your asking prices. Keep them to yourself.';
  return s.phase === 'buy' ? 'Your turn to buy fruit.' : s.phase === 'tie' ? 'One of your prices is tied. Play Favoured Trade, or keep it?' : null;
}

/** `p`: the person the phone goes to; `mine`: their own day not yet shown to them; `onTap`: the screen was tapped. */
export function HandOver({ s, p, mine, onTap, desktop }: { desktop?: boolean; s: GameState; p: number; mine: OwnDay | null; onTap: () => void }) {
  const pl = s.players[p];
  const ask = handOverAsk(s);
  const own = mine && (
    <div class="ho-own" role="note">
      <b class="ho-lab">Your Day {mine.day}</b>
      <span>{mine.line}</span>
      {mine.won.map((f: FavourId) => <span>Favour won: {FAVOURS[f].title}</span>)}
      {mine.choose ? <span>{mine.choose === 1 ? 'Favour won: keep one of the two you drew, this evening' : `Favours won: ${mine.choose}. Keep one of each two you drew, this evening`}</span> : null}
      {mine.order && <span>{mine.order}</span>}
      {mine.night.map((t) => <span>{t}</span>)}
    </div>
  );
  const portrait = !desktop && diceOn(s.config) && import.meta.env.MODE !== 'single';
  return (
    <div class={portrait ? 'handoff fm-portrait ep-handoff' : 'handoff'} onClick={onTap}>
      {portrait && <div class="ep-backs" aria-hidden="true">
        <img src={printCard('back', 'shopkeeper')} alt=""/><img src={printCard('back', 'shopkeeper')} alt=""/>
      </div>}
      <div class="ho-card">
        {portrait ? <b class="ho-lab">Private turn</b> : <div class="avatar xl"><Face who={pl.avatar} size={96} /></div>}
        <span class="ho-lab">{desktop ? 'Pass to' : 'Pass the phone to'}</span>
        <h2>{pl.name}</h2>
        {portrait ? <p>Only {pl.name} should see the next screen.</p> : ask ? <p>{ask}</p> : null}
        {portrait && own ? <details onClick={e => e.stopPropagation()}>
          <summary>Review my day</summary>
          {own}
        </details> : own}
        <button class={portrait ? 'ep-key ep-gold' : 'btn primary big'}>Tap to start</button>
      </div>
    </div>
  );
}
