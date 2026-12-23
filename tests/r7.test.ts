import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { RIVALS, R7_FAVOURS, type FavourId } from '../src/engine/data';
import { diceConfig } from '../src/engine/diceSetup';
import {
  activePlayer, beginBuying, bidOrder, buyLimit, canPlayFavour, canUpgrade, endBuyTurn, endEvening,
  eveningOpen, favourChoices, favourPool, finishReveal, handLimit, isDraftNight, keepFavour,
  marketCost, newGame, passOffer, placeDie, playFavour, shelfSize, submitPrices, type GameState,
} from '../src/engine/game';
import { redact } from '../server/room';
import { printCard } from '../src/ui/tabletop/printIndex';
import { tabletopFixture } from './tabletopFixtures';

function morning(n = 4) {
  const players = ['Saleh', 'Uncle Benny', 'Rosa', 'Ah Chen', 'Kiki', 'Raj'].slice(0,n).map(name =>
    ({ name, avatar: RIVALS.find(x => x.name === name)!.avatar, kind: 'human' as const, level: 'normal' as const }));
  return newGame(diceConfig(players, 19));
}
function skipDay(m: GameState) {
  let s = beginBuying(m);
  for (const p of s.order) s = endBuyTurn(s, p);
  for (let i = 0; i < 6 && s.phase === 'stall'; ++i) s = passOffer(s, activePlayer(s));
  s = finishReveal(s);
  for (const p of s.order) if (s.phase === 'evening' && eveningOpen(s,p)) s = endEvening(s,p);
  return s;
}
function withCard(id: FavourId) {
  const s = beginBuying(morning(3));
  expect(activePlayer(s)).toBe(1);
  s.players[1].favours = [id];
  s.favourDeck.splice(s.favourDeck.indexOf(id), 1);
  return s;
}
// Two sellers, each offering a single apple. Isolate the comparison from the random customer draw.
function rush(qty: number, faces: number[], prices = [3,3], day = 1, rosa = false, chen = false) {
  let s = beginBuying(morning(2));
  s.day = day;
  s.event = null;
  s.queue = [];
  s.forecast = { ...s.forecast!, name: 'Test shopper', id: 123, pref: 'everyday',
    wants: [{fruit:'apple',qty, max:8}], original: [{fruit:'apple',qty, max:8}] };
  s.players[0].trait = rosa ? 'haggler' : null;
  s.players[1].trait = chen ? 'charmer' : null;
  s.players[1].favours = ['handcart'];
  s.favourDeck = ['peek','freshen','juice'];
  for (const p of s.order) s.players[p].stock.apple[faces[p]-1]++;
  for (const p of s.order) s = endBuyTurn(s,p);
  for (const p of [1,0]) {
    s = placeDie(s,p,123,'apple',faces[p]-1);
    s = passOffer(s,p);
  }
  for (const p of [1,0]) s = submitPrices(s,p,{apple:prices[p]});
  return s;
}

describe('R7 seven-day tables', () => {
  it.each([2,3,4,5,6])('rotates without counting cash and seats Saleh first on Day 3 at %i stalls', n => {
    let s = morning(n);
    expect(s.order.map(p => s.players[p].cash)).toEqual([10,11,12,12,13,13].slice(0,n).map((v,i) => v + (s.order[i] === 0 ? 3 : 0)));
    expect(s.config.upgrades).toBe(false);
    expect(isDraftNight(s)).toBe(false);
    expect(s.favourDeck.length + s.players.flatMap(p=>p.favours).length).toBe(12);
    s.players[s.order[1]].cash = 80;
    s = skipDay(s);
    expect(s.order[0]).toBe(n-1);
    s = skipDay(s);
    expect(s.day).toBe(3);
    expect(s.order[0]).toBe(0);
    s.players[n-1].cash = 88;
    s = beginBuying(s);
    for (const p of s.order) s = bidOrder(s,p,4);
    expect(s.standing?.holder).toBe(n-1);
  });
  it('has four illustrated three-of-a-kind cards, one slot and no upgrades', () => {
    const s = morning();
    expect(handLimit(s.players[3],s.config)).toBe(1);
    expect(s.players[3].favours).toHaveLength(1);
    for (const id of R7_FAVOURS) {
      expect(favourPool(s.config).filter(f=>f===id)).toHaveLength(3);
      expect(existsSync(join('public', printCard('favour',id)))).toBe(true);
    }
    expect(canUpgrade(s,0,'barrow')).toBeTruthy();
  });
  it('uses wholesale changes per fruit with a $1 floor', () => {
    const s = morning();
    s.event = { ...s.event!, costFruit: { grape:-1, apple:2 } };
    expect([marketCost(s,'grape',1), marketCost(s,'apple',5),marketCost(s,'mango',4)]).toEqual([1,5,4]);
  });
  it('adds a single buy to Benny without expanding his rack and expires at night', () => {
    const s = withCard('handcart');
    const result = playFavour(s,1,0);
    expect(buyLimit(result.players[1],result.config)).toBe(6);
    expect(shelfSize(result.players[1],result.config)).toBe(8);
    expect(result.players[1].favours).toEqual([]);
    s.players[1].boughtToday = 1;
    expect(canPlayFavour(s,1,0)).toBeTruthy();
    const m = morning(3);
    m.players[1].extraBuy = 1;
    const next = skipDay(m);
    expect(buyLimit(next.players[1],next.config)).toBe(5);
  });
  it('freshens Green to 3 and juices only a legal piece for $2', () => {
    const s = withCard('freshen');
    s.players[1].stock.mango[4] = 1;
    expect(playFavour(s,1,0,{fruit:'mango',pos:4}).players[1].stock.mango[2]).toBe(1);
    const j = withCard('juice');
    j.players[1].stock.apple[1] = j.players[1].stock.apple[4] = 1;
    expect(() => playFavour(j,1,0,{fruit:'apple',pos:4})).toThrow();
    const pl = playFavour(j,1,0,{fruit:'apple',pos:1}).players[1];
    expect(pl.cash).toBe(j.players[1].cash + 2);
    expect(pl.stock.apple[1]).toBe(0);
  });
  it('Gossip privately reveals exactly one walk-in', () => {
    const s = withCard('peek');
    const result = playFavour(s,1,0,{customer:s.queue[0].id});
    expect(redact(result,1).queue[0].name).toBe(s.queue[0].name);
    expect(redact(result,0).queue[0].name).not.toBe(s.queue[0].name);
    expect(result.queue.filter(q=>q.seenBy?.includes(1))).toHaveLength(1);
  });
  it('sells by price, Rosa, freshness, then Offer order, but keeps by quantity then Offer order', () => {
    expect(rush(1,[3,6],[2,3]).results!.rush![0].winner).toBe(0);
    expect(rush(1,[3,6],[3,3],1,true).results!.rush![0].winner).toBe(0);
    expect(rush(1,[6,3]).results!.rush![0].winner).toBe(0);
    expect(rush(1,[6,6]).results!.rush![0].winner).toBe(1);
    expect(rush(2,[6,3],[2,3]).results!.rush![0].winner).toBe(1);
  });
  it.each([false,true])('keeps one including the old card and hides pending draws, Ah Chen = %s', chen => {
    const s = finishReveal(rush(2,[6,3],[3,3],1,false,chen));
    expect(s.phase).toBe('evening');
    expect(favourChoices(s.players[1],s.config)[0]).toEqual(chen ? ['handcart','peek','freshen'] : ['handcart','peek']);
    expect(redact(s,0).players[1].favourOffer?.flat()).not.toContain('peek');
    const kept = keepFavour(s,1,1);
    expect(kept.players[1].favours).toEqual(['peek']);
    expect(kept.favourDeck).toEqual(chen ? ['juice','handcart','freshen'] : ['freshen','juice']);
  });
  it('does not draw on the final day or skip payments', () => {
    const s = rush(2,[6,3],[3,3],7);
    expect(s.results!.favours).toHaveLength(0);
    expect(s.results!.rush![0].sales).toHaveLength(2);
    expect(finishReveal(s).phase).toBe('over');
  });
  it('retains the same price tie in a resumed earlier game', () => {
    const s = tabletopFixture('price');
    expect(submitPrices(s,0,{watermelon:5,grape:5}).results!.rush!.find(c=>c.name==='Lakshmi')!.offers.find(o=>o.player===0)?.sold).toEqual([]);
  });
});
