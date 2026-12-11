// PLAN-137, Dice Market (trial): whether the game on screen is a Dice Market, for the small parts that draw a piece of
// fruit (its freshness letter becomes the number on its die). The game screen sets it as it renders (Game.tsx); a
// module value, so the many places that draw a piece need no new parameter. Only for show: no rule reads it.
import type { Stage } from '../engine/data';

const LETTER: Record<Stage, string> = { unripe: 'G', fresh: 'F', okay: 'O', notso: 'S' };
let on = false;

export const setDiceMode = (v: boolean): void => { on = v; };
export const diceMode = (): boolean => on;
/** The mark on a piece at a shelf position: its freshness letter, or in a Dice Market the number its die shows (the
 *  days it has left). */
export const pieceMark = (stage: Stage, pos: number): string => (on ? String(pos + 1) : LETTER[stage]);
/** What a customer of each kind accepts, as the lowest die number (Dice Market cards). */
export const PREF_DIE = { premium: '3+', everyday: '2+', bargain: '1+' } as const;
/** The same, in words (a card's spoken label). */
export const PREF_DIE_WORDS = { premium: 'Takes dice showing 3 or more.', everyday: 'Takes dice showing 2 or more.', bargain: 'Takes any die.' } as const;
