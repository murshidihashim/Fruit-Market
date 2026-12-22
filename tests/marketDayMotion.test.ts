import { describe, expect, it } from 'vitest';
import { publicView } from '../src/engine/game';
import { saleAt } from '../src/ui/game/saleMotion';
import { newBuilds } from '../src/ui/game/rivalBuilds';
import { holdRush, releaseRush, shownFavours } from '../src/ui/rushShown';
import { tabletopFixture } from './tabletopFixtures';

describe('Market day receipts', () => {
  it('pays every seller separately and only draws for the completed card', () => {
    const s = tabletopFixture('rush');
    const view = {s,viewer:0,shared:false};
    expect(saleAt(view,0)).toBeNull();
    expect(saleAt(view,1)?.draw).toBeNull();
    expect(saleAt(view,3)?.draw).toBeNull();
    const split = saleAt(view,2)!;
    expect(split.payments).toEqual([{player:1,amount:20},{player:0,amount:5}]);
    expect(split.draw).toMatchObject({player:1, face:'', title:''});
    expect(saleAt({...view,s:publicView(s,0)},2)).toEqual(split);
    expect(saleAt({...view,viewer:1,shared:true},2)?.draw?.face).toBe('');
    expect(saleAt({...view,viewer:1},2)?.draw?.face).toBeTruthy();
    s.results!.favours = [];
    expect(saleAt(view,2)?.draw).toBeNull();
  });

  it('an unresolved choice leaves old cards in hand and reveals neither option', () => {
    const s = tabletopFixture('rush');
    const record = s.results!.favours[0];
    record.choose = [record.favour,'fridge'];
    const draw = saleAt({s,viewer:record.player,shared:false},2)?.draw;
    expect(draw).toMatchObject({pick:true,face:'',title:''});
    holdRush(s.results!, s.players.length);
    try {
      expect(shownFavours(record.player, ['existing'])).toEqual(['existing']);
    } finally { releaseRush(); }
  });

  it('returns the stake and awards a Favour only on full delivery', () => {
    for (const key of ['full','short']) {
      const s = tabletopFixture(key);
      const view = {s,viewer:0,shared:false};
      const receipt = saleAt(view,(s.results!.rush?.length ?? 0)+1)!;
      expect(receipt.from).toContain('order-due');
      expect(receipt.payments).toEqual([{player:0,amount:key === 'full' ? 36 + s.results!.order!.stake : 27}]);
      expect(!!receipt.draw).toBe(key === 'full');
    }
  });

  it('shows only newly purchased rival upgrades, once, on the same evening', () => {
    const before = tabletopFixture('evening');
    const after = structuredClone(before);
    after.players[0].upgrades.push('coldroom');
    after.players[1].upgrades.push('premium');
    expect(newBuilds(before,after,0)).toEqual([{p:1,u:'premium'}]);
    expect(newBuilds(after,after,0)).toEqual([]);
    expect(newBuilds(before,{...after,day:after.day+1},0)).toEqual([]);
    expect(newBuilds(before,{...after,phase:'morning'},0)).toEqual([]);
  });
});
