import * as A from '../anim';
import { lorryUrl } from '../exchangeArt';
import type { CrateDrop } from '../tableModel';
import { countMarket } from '../tableShown';
import { pieceImage } from '../tabletop/assets';

// Large loads travel in a short stream. The last piece carries the number
// left, so even a six-stall load fits into the same turn-opening beat.
export function loads(n: number): number[] {
  const shown = Math.min(3, n);
  return Array.from({ length: shown }, (_, i) => i === shown-1 ? n-i : 1);
}

export async function unloadLorry(crates: CrateDrop[]) {
  const market = document.querySelector<HTMLElement>('.pc-wholesale, .fm-portrait:not(.night-away) .dk-crates');
  const table = market?.closest('.pc-shell, .fm-portrait');
  const layer = table?.querySelector<HTMLElement>('.fx-layer');
  // The portrait morning still covers the truck's approach as the cards
  // return to their badge. Let it clear before the lorry parks.
  if (table?.querySelector('.dm.md-opening')) await A.wait(A.BEAT.deal.leave);
  if (!market?.isConnected || !layer?.isConnected || A.isReduced() || A.hurried()) {
    await Promise.all(crates.map(c => countMarket(c.f, c.pos, c.n)));
    return;
  }

  const box = market.getBoundingClientRect();
  const bounds = layer.getBoundingClientRect();
  const truck = document.createElement('img');
  truck.alt = '';
  truck.className = 'md-truck';
  truck.src = lorryUrl(0);
  truck.style.left = `${box.left + box.width / 2 - bounds.left}px`;
  truck.style.top = `${box.top - bounds.top}px`;
  layer.appendChild(truck);
  const drive = async (start: string, end: string, duration: number) => {
    const motion = truck.animate([{ transform: start }, { transform: end }], { duration: A.ms(duration), fill: 'both', easing: A.EASE.travel });
    await A.wait(duration);
    motion.finish();
  };
  try {
    const D = A.BEAT.lorry;
    const parked = 'translate(-50%, -100%)';
    await drive('translate(60vw,-100%)', parked, D.drive + 140);
    await Promise.all(crates.flatMap((c, i) => loads(c.n).map((amount, j) =>
      A.fly(truck, [`m-${c.f}-${c.pos}`, `mk-${c.f}`], <span class="md-unload">
        <img src={pieceImage(c.f,c.pos+1)} alt="" />
        {amount > 1 && <b>×{amount}</b>}
      </span>, {
        path: 'low', arc: 28, delay: i * D.gap * 2 + j * 78,
        duration: D.crate + 95, swell: false,
      }).then(() => countMarket(c.f, c.pos, amount))
    )));
    await drive(parked, 'translate(-85vw,-100%)', D.off);
  } finally {
    truck.remove();
  }
}
