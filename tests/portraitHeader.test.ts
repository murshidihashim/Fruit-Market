import { describe, it, expect } from 'vitest';
import { publicView } from '../src/engine/game';
import { tomorrowCards } from '../src/ui/portrait/Header';
import { tabletopFixture } from './tabletopFixtures';

describe('Compact portrait • Tomorrow', () => {
  it('shows only public clues during the auction and never the hidden identities in image paths or labels', () => {
    const state = tabletopFixture('day5');
    const view = publicView(state, 0);
    const cards = tomorrowCards(view, 0, false);
    expect(cards.map(c => c.src.split('/').pop())).toEqual(['c16.webp', 'clue-grape.webp', 'clue-apple-watermelon.webp']);
    expect(cards).toEqual(tomorrowCards(state, 0, false));
  });
  it('does not carry a private peek across a shared handover or into a rival’s view', () => {
    const state = tabletopFixture('day5');
    const walkIn = state.nextQueue[0];
    walkIn.seenBy = [0];
    expect(tomorrowCards(state, 0, false)[1].src).not.toContain('clue-');
    expect(tomorrowCards(state, 0, true)[1].src).toContain('clue-grape');
    expect(tomorrowCards(state, 1, false)[1].src).toContain('clue-grape');
    expect(tomorrowCards({ ...state, day:state.config.days }, 0, false)).toEqual([]);
  });
});
