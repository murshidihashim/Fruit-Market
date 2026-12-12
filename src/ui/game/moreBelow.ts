// The "more below" mark of a list that scrolls inside the Dice Market's price sheets (panels/DiceDay.tsx): while the
// list can still be scrolled down, a mark at its foot says so, so a row out of sight is not missed.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { RefObject } from 'preact';

/** The least a list must still scroll, in pixels, for the mark to show (a hair of overflow is not "more"). */
export const MORE_BELOW_MIN = 8;

/** Is there more of a scrolling list below what shows? */
export function moreBelow(box: { scrollHeight: number; scrollTop: number; clientHeight: number }): boolean {
  return box.scrollHeight - box.scrollTop - box.clientHeight > MORE_BELOW_MIN;
}

/**
 * The mark's state for one list. It is measured when the list is first drawn, when the window or the list's own box
 * changes size, when the list is scrolled (`measure` is its onScroll) and every time `content` changes: `content` must name everything that
 * can make the list longer or shorter (the prices set, when a price adds or removes a line under a customer).
 */
export function useMoreBelow(content: string): { list: RefObject<HTMLDivElement>; below: boolean; measure: () => void } {
  const list = useRef<HTMLDivElement>(null);
  const [below, setBelow] = useState(false);
  const measure = () => { const el = list.current; if (el) setBelow(moreBelow(el)); };
  useEffect(() => {
    window.addEventListener('resize', measure);
    // The list's own box changes height without the window doing so (a tip over the board closes): measured then too.
    const el = list.current;
    const seen = el && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (el && seen) seen.observe(el);
    return () => { window.removeEventListener('resize', measure); seen?.disconnect(); };
  }, []);
  // (after the list has been drawn with the new content, so its new height is what is measured)
  useEffect(measure, [content]);
  return { list, below, measure };
}
