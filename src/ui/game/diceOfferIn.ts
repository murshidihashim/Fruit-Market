// PLAN-162 (the owner, 2026-12-15: "make it so that it flows nicely from the buying to offer screen"): a Dice Market's
// buying turning into the Offer step. Both screens draw today's customers as the same cards at the same size; buying
// shows a walk-in face down under a "Today's customers" label, the Offer step shows every card face up a little
// higher, with a tray under each. So the cards carry over: before the Offer step is drawn the market and the label
// fade as a face-down walk-in starts to turn over; once it is drawn, each card is held where it was, the walk-in's
// face comes round in its place, then the cards rise to their new place and each tray unrolls down out of its card. Timings: motion.ts BEAT.offerIn. With reduced
// motion nothing of it plays (the Offer step is simply there); a tap hurries it like any beat.
import { diceOn, type GameState } from '../../engine/game';
import * as A from '../anim';

/** What the buying screen held as it left: where each customer card stood, and which of them was face down. */
export interface OfferWas { tops: number[]; backs: boolean[] }

/** The step from `prev` to `next` is a Dice Market's buying ending in the Offer step. */
export const offerComing = (prev: GameState, next: GameState): boolean =>
  diceOn(next.config) && prev.day === next.day && prev.phase === 'buy' && next.phase === 'stall';

const q = <T extends Element>(sel: string): T[] => (typeof document === 'undefined' ? [] : [...document.querySelectorAll<T>(sel)]);

/** Before the Offer step is drawn: the cards are measured, the market and the customers' label fade away and, as they
 *  fade, a face-down walk-in starts to turn over (its back turns away; its face comes round on the Offer step). */
export async function offerLeave(): Promise<OfferWas | null> {
  if (A.isReduced()) return null;
  const cols = q<HTMLElement>('.dz-cust .dp-col');
  if (!cols.length) return null;
  const backs = cols.map((c) => c.querySelector<HTMLElement>(':scope > .dp-card.back, :scope > .dz-scout'));
  const was: OfferWas = { tops: cols.map((c) => c.getBoundingClientRect().top), backs: backs.map(Boolean) };
  backs.forEach((back, i) => {
    if (!back) return;
    cols[i].style.perspective = '900px';
    back.animate([{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(90deg)' }],
      { duration: A.ms(A.BEAT.offerIn.turn / 2), easing: 'ease-in', fill: 'forwards' });
  });
  for (const el of q<HTMLElement>('.dice-table > .centre > .market-stall, .dz-cust > .dz-label')) {
    el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: A.ms(A.BEAT.offerIn.fade), easing: 'ease-in', fill: 'forwards' });
  }
  await A.wait(A.BEAT.offerIn.fade);
  return was;
}

/**
 * Once the Offer step is drawn (called right after it is committed: its first frame is held before it is painted):
 * the cards carry over from where they stood. Resolves when the last tray has unrolled.
 */
export async function offerArrive(was: OfferWas): Promise<void> {
  await new Promise<void>((r) => requestAnimationFrame(() => r()));
  const cols = q<HTMLElement>('.sl-cards .dp-col');
  // a different row (a card dealt or gone): no carry-over, the Offer step is simply there
  if (cols.length !== was.tops.length || A.isReduced()) return;
  const B = A.BEAT.offerIn;
  // the back turned away while the market faded: here the face comes round, the second half of the turn
  const turnEnd = was.backs.some(Boolean) ? B.turn / 2 : 0;
  const riseAt = turnEnd + B.pause;
  const total = riseAt + B.rise;
  const at = (t: number) => Math.min(1, t / total);
  const clean: (() => void)[] = [];
  cols.forEach((col, i) => {
    const card = col.querySelector<HTMLElement>(':scope > .dp-card') ?? (col.firstElementChild as HTMLElement | null);
    const zone = col.querySelector<HTMLElement>(':scope > .dp-zone');
    const dy = was.tops[i] - col.getBoundingClientRect().top;
    const back = was.backs[i];
    const hold = `translateY(${dy}px)`;
    if (back) {
      col.style.perspective = '900px';
      clean.push(() => { col.style.perspective = ''; });
    }
    if (card) {
      const face = back ? ' rotateY(-90deg)' : '';
      card.animate([
        { transform: `${hold}${face}`, offset: 0, easing: 'ease-out' },
        { transform: `${hold} rotateY(0deg)`, offset: at(turnEnd) },
        { transform: `${hold} rotateY(0deg)`, offset: at(riseAt), easing: A.EASE.travel },
        { transform: 'none', offset: 1 },
      ], { duration: A.ms(total) });
    }
    if (zone) {
      zone.animate([{ clipPath: 'inset(0 0 100% 0)', transform: `translateY(${dy - 24}px)` }, { clipPath: 'inset(0 0 0 0)', transform: 'none' }],
        { duration: A.ms(B.tray), delay: A.moveMs(riseAt + B.rise * 0.6 + i * B.gap), easing: A.EASE.sheet, fill: 'backwards' });
    }
  });
  for (const u of q<HTMLElement>('.sl-under')) {
    u.animate([{ opacity: 0 }, { opacity: 1 }], { duration: A.ms(B.tray), delay: A.moveMs(riseAt + B.rise * 0.6), easing: 'ease-out', fill: 'backwards' });
  }
  await A.timer(A.moveMs(riseAt + B.rise * 0.6 + Math.max(0, cols.length - 1) * B.gap + B.tray) + A.FRAME);
  clean.forEach((f) => f());
}
