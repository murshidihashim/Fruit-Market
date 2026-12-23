// PLAN-167: Dice Market private rooms. The room server plays the Dice Market as the set-up page starts it, takes the
// Offer turns in the open and the secret prices from everyone at once, and never shows a stall's prices or rack to
// anyone else before the game does.
import { describe, expect, it, vi } from 'vitest';
import { report } from '../scripts/matches';
import { diceAction, dicePurchase } from '../src/engine/ai';
import { activePlayer, eveningOpen, placedBy, rowCustomers, type GameState } from '../src/engine/game';
import { tabletopFixture } from './tabletopFixtures';
import { DICE_DAYS } from '../src/engine/diceSetup';
import { cleanRecord, type MatchRecord } from '../src/net/matchRecord';
import { CHARACTER_AVATARS, DEFAULT_CONFIG, PROTOCOL_VERSION, RULES_VERSION, type ClientMsg, type RoomView, type ServerMsg } from '../src/net/protocol';
import { freshRoom, GRACE_MS, Room, type Conn, type RoomIO } from '../server/room';

class Client implements Conn {
  seat: number | null = null;
  inbox: string[] = [];
  closed = false;
  token = '';
  constructor(public id: string, private h: Harness) {}
  send(msg: ServerMsg) {
    const raw = JSON.stringify(msg);
    this.inbox.push(raw);
    if (msg.t === 'welcome') this.token = msg.token;
  }
  close() { this.closed = true; this.h.drop(this); }
  get view(): RoomView | null {
    for (let i = this.inbox.length - 1; i >= 0; i--) { const m = JSON.parse(this.inbox[i]); if (m.t === 'room') return m; }
    return null;
  }
  get errors(): string[] { return this.inbox.map((r) => JSON.parse(r)).filter((m) => m.t === 'error').map((m) => m.msg); }
  async say(msg: ClientMsg) { await this.h.room.message(this, JSON.stringify(msg)); }
}

class Harness implements RoomIO {
  list: Client[] = [];
  t = 1_000_000;
  alarmAt = 0;
  destroyed = false;
  n = 0;
  room = new Room(freshRoom('DICEAB', this.t, false, false, 2, 0, true), this);
  conns() { return this.list; }
  setSeat(c: Conn, seat: number | null) { c.seat = seat; }
  persist() {}
  now() { return this.t; }
  randomHex(b: number) { return Array.from({ length: b }, () => Math.floor(Math.random() * 256).toString(16).padStart(2, '0')).join(''); }
  randomInt(n: number) { return (this.n++ * 7919) % n; }
  setAlarm(at: number) { this.alarmAt = at; }
  destroy() { this.destroyed = true; }
  /** PLAN-133: the match records the room handed to the store. */
  records: MatchRecord[] = [];
  record(r: MatchRecord) { this.records.push(r); }
  connect(id: string) { const c = new Client(id, this); this.list.push(c); return c; }
  drop(c: Client) { this.list = this.list.filter((x) => x !== c); this.room.closed(c); }
}

let ids = 0;
const nid = () => `d${ids++}`;

async function diceRoom(h: Harness, ai = 0, people = 2) {
  const cs = Array.from({ length: people }, (_, i) => h.connect(`P${i}`));
  for (const [i, c] of cs.entries()) await c.say({ t: 'hello', rv: RULES_VERSION, pv: PROTOCOL_VERSION, name: `Stall ${i + 1}`, avatar: '' });
  await cs[0].say({ t: 'config', config: { ...DEFAULT_CONFIG, ai } });
  for (const c of cs) await c.say({ t: 'ready', ready: true });
  await cs[0].say({ t: 'start' });
  for (const c of cs) {
    const used = new Set(c.view!.seats.map((x) => x.avatar));
    await c.say({ t: 'character', avatar: CHARACTER_AVATARS.find((x) => !used.has(x))! });
    await c.say({ t: 'confirm' });
  }
  return cs;
}

/** One move for a person, decided only from their own view, as the computer would play it. */
async function diceStep(c: Client): Promise<boolean> {
  const v = c.view!;
  const g = v.game;
  if (!g || v.status !== 'playing') return false;
  const me = v.you;
  const act = (action: unknown) => c.say({ t: 'act', id: nid(), v: v.version, action } as ClientMsg).then(() => true);
  if ((g.phase === 'morning' || g.phase === 'reveal') && !v.votes.includes(me)) { await c.say({ t: 'continue', v: v.version }); return true; }
  if (g.phase === 'buy' && activePlayer(g) === me) {
    const die = dicePurchase(g, me);
    return act(die ? { kind: 'buy', fruit: die.f, pos: die.pos } : { kind: 'endBuy' });
  }
  if (g.phase === 'stall' && activePlayer(g) === me) return act(diceAction(g, me));
  if (g.phase === 'bid' && g.asks?.[me] === null) return act(diceAction(g, me));
  if (g.phase === 'order' && !v.submitted[me]) return act({ kind: 'order', price: null });
  if (g.phase === 'evening' && eveningOpen(g, me)) return act({ kind: 'endEvening' });
  return false;
}

async function playOut(h: Harness, cs: Client[], each?: () => void) {
  for (let i = 0; i < 6000 && h.room.d.status === 'playing'; i++) {
    let moved = false;
    for (const c of cs) if (await diceStep(c)) { moved = true; break; }
    each?.();
    if (!moved) throw new Error(`stuck in ${h.room.d.game?.phase} on day ${h.room.d.game?.day}`);
  }
}

describe('PLAN-167: Dice Market private rooms', () => {
  it('broadcasts a batch or a move as one revision and ignores a retransmission or stale drop', async () => {
    const h = new Harness();
    const [a, b] = await diceRoom(h, 2);
    const g = tabletopFixture('offer');
    g.players[1].kind = g.config.players[1].kind = 'human';
    h.room.d.game = g;
    const [lakshmi, priya, hadi] = rowCustomers(g);
    const v = a.view!.version;
    const batch: ClientMsg = { t: 'act', v, id: nid(), action: { kind: 'addOffers', offers: [
      { fruit: 'grape', pos: 3, customer: priya.id },
      { fruit: 'watermelon', pos: 2, customer: lakshmi.id },
    ] } };
    await a.say(batch);
    await a.say(batch);
    expect(a.errors).toEqual([]);
    expect(b.view!.version).toBe(v + 1);
    expect(placedBy(b.view!.game!, 0)).toHaveLength(2);
    const action = { kind: 'moveOffer', from: priya.id, fruit: 'grape', pos: 3, customer: hadi.id } as const;
    await a.say({ t: 'act', v, id: nid(), action });
    expect(a.errors).toHaveLength(1);
    expect(b.view!.version).toBe(v + 1);
    expect(placedBy(b.view!.game!, 0, priya.id)).toHaveLength(1);
    await a.say({ t: 'act', v: v + 1, id: nid(), action });
    expect(b.view!.version).toBe(v + 2);
    expect(placedBy(b.view!.game!, 0, hadi.id)).toHaveLength(1);
    expect(placedBy(b.view!.game!, 0, priya.id)).toHaveLength(0);
    expect(placedBy(b.view!.game!, 1)).toEqual(placedBy(g, 1));
    expect(activePlayer(a.view!.game!)).toBe(0);
  });

  it('a Dice room is private, keeps its kind whatever the host sends, and plays the Dice Market', async () => {
    expect(freshRoom('X', 0, true, true, 2, 0, true)).toMatchObject({ quick: false, config: { dice: true } });
    expect(freshRoom('X', 0, false, true, 2, 0, true).public).toBeUndefined();
    expect(freshRoom('X', 0).config.dice).toBeUndefined();
    const h = new Harness();
    const [a] = await diceRoom(h, 1);
    expect(a.view!.config.dice).toBe(true);
    const g = h.room.d.game!;
    expect(g.config).toMatchObject({ dice: true, days: DICE_DAYS, marketDays: true, upgrades: false, r7: true, core: false });
    expect(g.players.map((p) => p.kind)).toEqual(['human', 'human', 'ai']);
  });

  it('two people and up to four computers play a Dice game to the end, and the room finishes', async () => {
    for (const ai of [0, 1, 4]) {
      const h = new Harness();
      const cs = await diceRoom(h, ai);
      await playOut(h, cs);
      expect(h.room.d.status).toBe('finished');
      expect(h.room.d.game!.phase).toBe('over');
      expect(h.room.d.game!.players).toHaveLength(2 + ai);
      expect(cs[1].view!.status).toBe('finished');
    }
  });

  it('a stall\'s prices and rack never reach another phone before the game shows them', async () => {
    const h = new Harness();
    const cs = await diceRoom(h, 1);
    const seen = cs.map(() => 0);
    let priced = 0;
    let racks = 0;
    const check = () => {
      cs.forEach((c, me) => {
        for (const raw of c.inbox.slice(seen[me])) {
          const m = JSON.parse(raw) as ServerMsg;
          if (m.t !== 'room' || !m.game) continue;
          const v: GameState = m.game;
          expect(v.rng).toBe(0);
          if (v.phase === 'bid') {
            v.players.forEach((_, p) => {
              if (p === me) return;
              expect(v.asks?.[p] === null || v.asks?.[p]?.length === 0).toBe(true);
              expect(v.fruitAsks?.[p] === null || v.fruitAsks?.[p] === undefined || Object.keys(v.fruitAsks[p]!).length === 0).toBe(true);
              if (v.asks?.[p]?.length === 0) priced++;
            });
          }
          // A rival's rack shows only how many dice it holds (rackCount), outside the Offer and Price steps none of them.
          if (['morning', 'order', 'buy', 'evening'].includes(v.phase)) {
            expect(v.rackCount).toBeDefined();
            v.players.forEach((pl, p) => { if (p !== me) expect(Object.values(pl.stock).flat().every((n) => n === 0)).toBe(true); });
            racks++;
          }
        }
        seen[me] = c.inbox.length;
      });
    };
    await playOut(h, cs, check);
    expect(priced).toBeGreaterThan(0);
    expect(racks).toBeGreaterThan(0);
  });

  it('prices sent while another stall\'s arrive still count (the Price step is everyone at once)', async () => {
    const h = new Harness();
    const cs = await diceRoom(h, 0);
    for (let i = 0; i < 3000; i++) {
      const g = h.room.d.game!;
      if (g.phase === 'bid' && g.asks!.every((a) => a === null)) break;
      let moved = false;
      for (const c of cs) if (await diceStep(c)) { moved = true; break; }
      if (!moved) throw new Error('stuck');
    }
    const [a, b] = cs;
    const old = b.view!;
    const pa = diceAction(a.view!.game!, 0)!;
    const pb = diceAction(old.game!, 1)!;
    await a.say({ t: 'act', id: nid(), v: a.view!.version, action: pa } as ClientMsg);
    // b's prices were made on the view from before a's arrived.
    await b.say({ t: 'act', id: nid(), v: old.version, action: pb } as ClientMsg);
    expect(b.errors).toEqual([]);
    expect(h.room.d.game!.phase).not.toBe('bid');
  });

  it('a person who drops is played by the computer after the grace period and can come back', async () => {
    const h = new Harness();
    const [a, b] = await diceRoom(h, 0);
    for (let i = 0; i < 40; i++) if (!(await diceStep(a))) await diceStep(b);
    h.drop(b);
    h.t += GRACE_MS + 1;
    await h.room.alarm();
    expect(a.view!.seats[1].bot).toBe(true);
    await playOut(h, [a]);
    expect(h.room.d.status).toBe('finished');
  });

  it('a finished Dice game is recorded only when every person shares game data, nameless and through cleanRecord', async () => {
    for (const share of [true, false]) {
      const h = new Harness();
      const cs = Array.from({ length: 2 }, (_, i) => h.connect(`S${i}`));
      for (const [i, c] of cs.entries()) await c.say({ t: 'hello', rv: RULES_VERSION, pv: PROTOCOL_VERSION, name: `Secret Name ${i}`, avatar: '', share: share || i === 0 });
      await cs[0].say({ t: 'config', config: { ...DEFAULT_CONFIG, ai: 1 } });
      for (const c of cs) await c.say({ t: 'ready', ready: true });
      await cs[0].say({ t: 'start' });
      for (const c of cs) {
        const used = new Set(c.view!.seats.map((x) => x.avatar));
        await c.say({ t: 'character', avatar: CHARACTER_AVATARS.find((x) => !used.has(x))! });
        await c.say({ t: 'confirm' });
      }
      await playOut(h, cs);
      if (!share) { expect(h.records).toHaveLength(0); continue; }
      expect(h.records).toHaveLength(1);
      const r = h.records[0];
      const clean = cleanRecord(JSON.parse(JSON.stringify(r)));
      expect(clean).toEqual(r);
      expect(r.mode).toBe('online');
      expect(r.cfg.opts).toContain('dice');
      expect(r.days).toHaveLength(DICE_DAYS);
      // PLAN-169: the game has no stars, so the record carries none
      expect(r.days.every((d) => Array.isArray(d.rush) && d.stars === undefined)).toBe(true);
      expect(r.days.some((d) => d.rush!.some((c) => c[2].some((o) => o[3] > 0)))).toBe(true);
      expect(r.days.some((d) => d.prices.some((p) => p !== null))).toBe(true);
      expect(r.end.stars).toBeUndefined();
      const raw = JSON.stringify(r);
      expect(raw).not.toContain('Secret Name');
      expect(raw).not.toContain(h.room.d.code);
      for (const x of h.room.d.seats) expect(raw).not.toContain(x.token);
      // The reader (npm run matches) gives Dice games a section of their own.
      const out: string[] = [];
      const log = vi.spyOn(console, 'log').mockImplementation((...a: unknown[]) => { out.push(a.join(' ')); });
      try { report([r, { ...r, id: 'f'.repeat(16) }]); } finally { log.mockRestore(); }
      expect(out.join('\n')).toContain('Dice Market games: 2 (2 finished)');
      expect(out.join('\n')).not.toContain('Classic games');
    }
  });

  it('the old protocol is told to update', async () => {
    const h = new Harness();
    const c = h.connect('old');
    await c.say({ t: 'hello', rv: RULES_VERSION, pv: PROTOCOL_VERSION - 1, name: 'Old', avatar: '' });
    expect(c.errors[0]).toContain('Update the app');
  });
});
