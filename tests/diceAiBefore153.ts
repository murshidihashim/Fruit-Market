// PLAN-153: play the Dice Market computer as it was before that package (DICE_AI_BEFORE_153), inside one describe
// block, for the tests that compare a whole game with a fingerprint made by older code.
import { afterAll, beforeAll } from 'vitest';
import { DICE_AI, DICE_AI_BEFORE_153, DICE_LEVEL } from '../src/engine/ai';
import type { Level } from '../src/engine/game';

export function useDiceAiBefore153(): void {
  const levels = structuredClone(DICE_LEVEL);
  const ai = structuredClone(DICE_AI);
  beforeAll(() => {
    for (const [k, v] of Object.entries(DICE_AI_BEFORE_153.levels)) Object.assign(DICE_LEVEL[k as Level], v);
    Object.assign(DICE_AI, structuredClone(DICE_AI_BEFORE_153.ai));
  });
  afterAll(() => {
    for (const k of Object.keys(levels) as Level[]) Object.assign(DICE_LEVEL[k], levels[k]);
    Object.assign(DICE_AI, ai);
  });
}
