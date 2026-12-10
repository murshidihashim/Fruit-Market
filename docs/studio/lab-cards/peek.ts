import { aiStep } from './engine/ai';
import { beginBuying, finishReveal, newGame, servingCustomers, crateStock } from './engine/game';
const g = globalThis as { __CARDS__?: boolean };
g.__CARDS__ = process.argv.includes('cards'); (globalThis as { __FACEUP__?: boolean }).__FACEUP__ = process.argv.includes('faceup');
const seed = Number(process.argv.filter((a) => /^\d+$/.test(a)).pop() ?? 7);
let s = newGame({ players: [0, 1, 2].map((i) => ({ name: `Stall ${'ABC'[i]}`, kind: 'ai' as const, level: 'normal' as const, avatar: '' })), days: 10, unripe: true, upgrades: true, events: true, seed });
let shown = 0;
for (let i = 0; i < 5000 && s.phase !== 'over'; i++) {
  if (s.phase === 'morning') s = beginBuying(s);
  else if (s.phase === 'reveal') {
    const r = s.results!;
    console.log(`\nDAY ${s.day}  event: ${s.event?.name ?? '-'}  income ${r.income.join('/')}  cash ${s.players.map((p) => p.cash).join('/')}`);
    for (const l of r.lines) console.log(`  ${l.name}: ${l.want} ${l.fruit} (top $${l.max}) -> ${l.offers.filter((o) => o.sold).map((o) => `${'ABC'[o.player]} sold ${o.sold} at $${o.price}`).join(', ') || 'nobody'}`);
    s = finishReveal(s);
  } else {
    if (s.phase === 'bid' && shown !== s.day && s.prices?.every?.((x: unknown) => x)) shown = s.day;
    const before = s.phase;
    const n = aiStep(s); if (!n) throw new Error('stuck');
    if (before === 'buy' && s.day <= 2) { const d = n.players.map((q, i) => q.boughtToday - s.players[i].boughtToday); const who = d.findIndex((x) => x > 0); if (who >= 0) console.log(`   buy d${s.day}: ${'ABC'[who]} cash ${s.players[who].cash}->${n.players[who].cash} stock ${JSON.stringify(n.players[who].stock)} trait ${n.players[who].trait}`); }
    if (before === 'bid' && n.phase !== 'bid') {
      console.log(`  crates d${s.day}: ` + s.players.map((_, p) => 'ABC'[p] + ' ' + Object.entries(crateStock(n, p)).map(([f, t]) => [f, (t as number[]).reduce((a, b) => a + b, 0)]).filter(([, c]) => c).map(([f, c]) => `${c} ${f}`).join('+')).join(' | '));
      console.log(`  wants: ` + servingCustomers(s).map((c) => c.name + ':' + c.wants.map((w) => `${w.qty} ${w.fruit}`).join('+')).join(' | '));
    }
    s = n;
  }
}
console.log('final cash', s.players.map((p) => p.cash).join('/'));
