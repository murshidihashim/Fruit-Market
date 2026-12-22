import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { UPGRADES, type UpgradeId } from '../../engine/data';
import type { GameState } from '../../engine/game';
import { seatColor } from '../tabletop/assets';
import { printCard } from '../tabletop/printIndex';
import { held, isReduced } from '../motion';
import './rivalBuilds.css';

interface Built { p:number; u:UpgradeId }

export function newBuilds(before:GameState, s:GameState, viewer:number):Built[] {
  if (before.day !== s.day || s.phase !== 'evening') return [];
  return s.players.flatMap((x,p) => p === viewer ? [] :
    x.upgrades.filter(u => !before.players[p]?.upgrades.includes(u)).map(u => ({p,u})));
}

// Room updates while choosing an upgrade are drawn immediately. Observe the public
// builds as well as the animation beats so they don't close the player's picker.
export function RivalBuilds({s,viewer,night}:{s:GameState;viewer:number;night:boolean}) {
  const last = useRef(s);
  const [cards,show] = useState<Built[]>([]);
  useLayoutEffect(() => {
    const next = newBuilds(last.current,s,viewer);
    last.current = s;
    if (night || s.phase !== 'evening') show(current => current.length ? [] : current);
    else if (next.length) show(current => current.concat(next));
  },[s,viewer,night]);
  useLayoutEffect(() => {
    if (!cards.length) return;
    const t = window.setTimeout(()=>show([]), held(2250));
    return () => window.clearTimeout(t);
  },[cards]);
  if (!cards.length || s.phase !== 'evening' || night) return null;
  return <aside role="status" class="built-row" data-still={isReduced()}>
    <button type="button" class="built-close" onClick={()=>show([])} aria-label="Dismiss rival upgrades">
      <span class="built-cap">Rival upgrades · ×</span>
      <span class="built-purchases">
        {cards.map(({p,u}) => <span key={p+'-'+u} style={{'--seat':seatColor(p)}}>
          <strong>{s.players[p].name}</strong>
          <img src={printCard('upgrade',u)} alt="" draggable={false}/>
          <span>{UPGRADES[u].title}</span>
        </span>)}
      </span>
    </button>
  </aside>;
}
