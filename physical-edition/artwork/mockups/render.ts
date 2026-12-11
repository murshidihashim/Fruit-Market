// Concept mockups for the physical edition (v0.1 proposal). First-pass visuals only, not final art.
// Run from the repo root:  npx vite-node physical-edition/artwork/mockups/render.ts
// Builds eight HTML pages from existing art (docs/studio/art-drafts/cards-18) and screenshots each to a PNG here.
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../../..');
const ART = resolve(ROOT, 'docs/studio/art-drafts/cards-18');
const FONTS = resolve(ROOT, 'node_modules/@fontsource');
const FOOTER = 'Concept mockup v0.1, not final art';

// ---------- palette (docs/ART-STYLE.md) ----------
const INK = '#2b2438';
const MAT = '#fbf3e1';
const PAPER = '#fffdf7';
const TERRA = '#c8553d';
const GOLD = '#f2c14e';
const TEAL = '#3e8f8c';
const WOOD = '#c9a779';
const WOOD_DARK = '#a8865c';

type Fruit = 'blueberry' | 'watermelon' | 'apple' | 'mango';
const FRUITS: Fruit[] = ['blueberry', 'watermelon', 'apple', 'mango'];
const FRUIT_NAME: Record<Fruit, string> = { blueberry: 'Blueberry', watermelon: 'Watermelon', apple: 'Apple', mango: 'Mango' };
const FRUIT_COL: Record<Fruit, string> = { blueberry: '#4f5bd5', watermelon: '#2e9e4f', apple: '#e0393e', mango: '#f2b705' };
const FRUIT_DARK: Record<Fruit, string> = { blueberry: '#333c9e', watermelon: '#1d6f36', apple: '#a8242a', mango: '#b98a00' };
const FRUIT_LIGHT: Record<Fruit, string> = { blueberry: '#6f7ae6', watermelon: '#47b868', apple: '#ee5f63', mango: '#f8cc3d' };
const LANE: Record<Fruit, string> = { blueberry: '#dfe3fa', watermelon: '#d9efd9', apple: '#f9e0d6', mango: '#fbecc4' };
const PRICE: Record<Fruit, number> = { blueberry: 2, watermelon: 3, apple: 3, mango: 4 };
const TOP: Record<Fruit, number> = { blueberry: 3, watermelon: 4, apple: 6, mango: 5 };
const DIE_NAME: Record<Fruit, string> = { blueberry: 'small cube, 1 to 3', watermelon: 'eight-sided, 1 to 4', apple: 'cube, 1 to 6', mango: 'ten-sided, 1 to 5' };

type State = 'Fresh' | 'Okay' | 'Soft' | 'Green';
const STATE_COL: Record<State, string> = { Fresh: '#9cca86', Okay: '#e6c86f', Soft: '#db8a6c', Green: '#b8cf9a' };
function stateOf(f: Fruit, n: number): State {
  if (f === 'mango' && n >= 4) return 'Green';
  return n >= 3 ? 'Fresh' : n === 2 ? 'Okay' : 'Soft';
}

// ---------- assets ----------
const MIME: Record<string, string> = { '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const cache = new Map<string, string>();
function dataUri(path: string): string {
  const hit = cache.get(path);
  if (hit) return hit;
  const uri = `data:${MIME[extname(path)] ?? 'application/octet-stream'};base64,${readFileSync(path).toString('base64')}`;
  cache.set(path, uri);
  return uri;
}
const art = (name: string): string => dataUri(resolve(ART, name));
const SHAPES = JSON.parse(readFileSync(resolve(ART, 'fruit-shapes.json'), 'utf8')) as Record<string, string>;

function fruit(f: Fruit, size: number, unripe = false): string {
  return `<svg class="fr" viewBox="0 0 32 32" width="${size}" height="${size}">${SHAPES[`${f}:${unripe ? 'unripe' : 'fresh'}`]}</svg>`;
}

function fontFace(family: string, pkg: string, file: string, weight: string): string {
  return `@font-face{font-family:'${family}';font-weight:${weight};src:url('${dataUri(resolve(FONTS, pkg, 'files', file))}') format('woff2');}`;
}
const FONT_CSS = [
  fontFace('Display', 'archivo-black', 'archivo-black-latin-400-normal.woff2', '400'),
  fontFace('Body', 'fredoka', 'fredoka-latin-400-normal.woff2', '400'),
  fontFace('Body', 'fredoka', 'fredoka-latin-600-normal.woff2', '600'),
  fontFace('Body', 'fredoka', 'fredoka-latin-700-normal.woff2', '700'),
  fontFace('Slab', 'alfa-slab-one', 'alfa-slab-one-latin-400-normal.woff2', '400'),
  fontFace('Hand', 'caveat', 'caveat-latin-700-normal.woff2', '700'),
].join('\n');

// ---------- dice ----------
// Shape, size and numeral style all differ, so the fruit never depends on colour alone:
// blueberry = small cube, round numeral · watermelon = pointed diamond (D8), slanted numeral ·
// mango = ten-sided round body (D10), underlined numeral · apple = big cube, slab numeral.
function die(f: Fruit, n: number, size: number, opts: { glyph?: boolean; ghost?: boolean } = {}): string {
  const c = FRUIT_COL[f];
  const d = FRUIT_DARK[f];
  const l = FRUIT_LIGHT[f];
  const glyph = opts.glyph ?? true;
  const num = (font: string, fs: number, y: number, extra = ''): string =>
    `<text x="50" y="${y}" text-anchor="middle" font-family="${font}" font-size="${fs}" fill="#fff" stroke="${INK}" stroke-width="7" paint-order="stroke" stroke-linejoin="round" ${extra}>${n}</text>`;
  let body = '';
  let gx = 82;
  let gy = 82;
  if (f === 'blueberry') {
    body = `<rect x="21" y="25" width="60" height="60" rx="12" fill="${d}" stroke="${INK}" stroke-width="4"/>
      <rect x="19" y="17" width="60" height="60" rx="12" fill="${c}" stroke="${INK}" stroke-width="4"/>
      ${num('Body', 44, 63, 'font-weight="700"')}`;
    gx = 78; gy = 80;
  } else if (f === 'apple') {
    body = `<rect x="8" y="14" width="86" height="84" rx="14" fill="${d}" stroke="${INK}" stroke-width="4"/>
      <rect x="6" y="4" width="86" height="84" rx="14" fill="${c}" stroke="${INK}" stroke-width="4"/>
      <rect x="15" y="13" width="68" height="66" rx="9" fill="none" stroke="${l}" stroke-width="3"/>
      ${num('Slab', 54, 66)}`;
    gx = 84; gy = 86;
  } else if (f === 'watermelon') {
    body = `<polygon points="50,3 95,50 50,97 5,50" fill="${c}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
      <polygon points="50,3 95,50 50,97" fill="${d}" opacity="0.55"/>
      <polygon points="50,14 82,58 18,58" fill="${l}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
      <path d="M18 58L50 97L82 58" fill="none" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
      ${num('Display', 34, 54, 'font-style="italic" transform="skewX(-8) translate(7 0)"')}`;
    gx = 80; gy = 84;
  } else {
    const pts: string[] = [];
    for (let i = 0; i < 10; i++) {
      const a = (Math.PI * 2 * i) / 10 - Math.PI / 2;
      pts.push(`${(50 + 47 * Math.cos(a)).toFixed(1)},${(50 + 47 * Math.sin(a)).toFixed(1)}`);
    }
    body = `<polygon points="${pts.join(' ')}" fill="${c}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
      <path d="M50 3L50 14M5.3 35.5L22 44M94.7 35.5L78 44M22.4 88L33 76M77.6 88L67 76" stroke="${INK}" stroke-width="3" fill="none"/>
      <polygon points="50,14 78,44 67,76 33,76 22,44" fill="${l}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
      ${num('Display', 38, 62)}
      <rect x="37" y="67" width="26" height="5" rx="2" fill="${INK}"/>`;
    gx = 84; gy = 84;
  }
  const g = glyph
    ? `<circle cx="${gx}" cy="${gy}" r="15" fill="${PAPER}" stroke="${INK}" stroke-width="3"/><g transform="translate(${gx - 10} ${gy - 10}) scale(0.625)">${SHAPES[`${f}:${f === 'mango' && n >= 4 ? 'unripe' : 'fresh'}`]}</g>`
    : '';
  const s = f === 'blueberry' ? size * 0.86 : size;
  return `<svg class="die" viewBox="0 0 104 104" width="${s}" height="${s}" style="${opts.ghost ? 'opacity:.35;' : ''}">${body}${g}</svg>`;
}
type D = [Fruit, number];
const dice = (list: D[], size: number): string => list.map(([f, n]) => die(f, n, size)).join('');

// Option B: a standard six-sided die with pips, fruit told by colour only.
function pipDie(f: Fruit, n: number, size: number): string {
  const spots: Record<number, number[][]> = {
    1: [[50, 50]], 2: [[30, 30], [70, 70]], 3: [[28, 28], [50, 50], [72, 72]], 4: [[30, 30], [70, 30], [30, 70], [70, 70]],
    5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]], 6: [[30, 26], [70, 26], [30, 50], [70, 50], [30, 74], [70, 74]],
  };
  const pips = (spots[n] ?? []).map(([x, y]) => `<circle cx="${x}" cy="${y}" r="8" fill="#fff" stroke="${INK}" stroke-width="2.5"/>`).join('');
  return `<svg viewBox="0 0 104 104" width="${size}" height="${size}"><rect x="10" y="14" width="86" height="84" rx="14" fill="${FRUIT_DARK[f]}" stroke="${INK}" stroke-width="4"/><rect x="6" y="6" width="88" height="88" rx="14" fill="${FRUIT_COL[f]}" stroke="${INK}" stroke-width="4"/>${pips}</svg>`;
}
// Option C: a custom engraved six-sided die, fruit picture and number on every face.
function engravedDie(f: Fruit, n: number, size: number): string {
  return `<svg viewBox="0 0 104 104" width="${size}" height="${size}"><rect x="10" y="14" width="86" height="84" rx="14" fill="${FRUIT_DARK[f]}" stroke="${INK}" stroke-width="4"/><rect x="6" y="6" width="88" height="88" rx="14" fill="${PAPER}" stroke="${INK}" stroke-width="4"/><rect x="6" y="6" width="88" height="88" rx="14" fill="${FRUIT_COL[f]}" opacity=".28"/><g transform="translate(12 14) scale(1.55)">${SHAPES[`${f}:fresh`]}</g><circle cx="72" cy="70" r="19" fill="${FRUIT_COL[f]}" stroke="${INK}" stroke-width="3"/><text x="72" y="81" text-anchor="middle" font-family="Display" font-size="30" fill="#fff" stroke="${INK}" stroke-width="5" paint-order="stroke">${n}</text></svg>`;
}

// ---------- shared CSS ----------
const CSS = `
${FONT_CSS}
*{box-sizing:border-box;margin:0;padding:0}
body{background:${MAT};font-family:'Body',sans-serif;color:${INK};}
#page{width:1200px;background:${MAT};position:relative;padding-bottom:16px;
  background-image:radial-gradient(${GOLD}33 2px,transparent 2.5px);background-size:28px 28px;}
.awn{height:44px;background:
  radial-gradient(circle at 30px 14px,${TERRA} 29px,transparent 30px) 0 0/120px 44px,
  radial-gradient(circle at 30px 14px,${PAPER} 29px,transparent 30px) 60px 0/120px 44px;
  filter:drop-shadow(0 3px 0 ${INK});}
.awnbar{height:16px;background:repeating-linear-gradient(90deg,${TERRA} 0 60px,${PAPER} 60px 120px);border-bottom:0}
h1{font-family:'Display';font-size:44px;line-height:1.05;padding:6px 30px 0;letter-spacing:.5px}
.sub{font-size:25px;padding:6px 30px 16px;font-weight:400;line-height:1.25}
.foot{margin:18px 30px 0;font-size:20px;font-weight:600;color:${INK};opacity:.75;display:flex;justify-content:space-between;border-top:3px dashed ${INK}55;padding-top:10px}
.die,.fr{display:block;flex:none}
.co{position:absolute;background:${INK};color:${PAPER};font-weight:600;font-size:21px;line-height:1;padding:7px 13px;border-radius:999px;white-space:nowrap;z-index:5;border:2px solid ${PAPER}}
.lab{font-family:'Display';letter-spacing:.5px}
.card{width:252px;height:352px;border:4px solid ${INK};border-radius:16px;background:${PAPER};overflow:hidden;position:relative;flex:none;display:flex;flex-direction:column}
.card.land{width:296px;height:212px}
.card img.pic{width:100%;object-fit:cover;display:block;border-bottom:4px solid ${INK}}
.coin{display:inline-flex;align-items:center;justify-content:center;background:${GOLD};border:3px solid ${INK};border-radius:999px;font-family:'Display';}
.pill{display:inline-block;border:3px solid ${INK};border-radius:999px;padding:4px 14px;font-weight:700;background:${PAPER}}
.panel{background:${PAPER};border:4px solid ${INK};border-radius:18px;padding:18px 20px;position:relative}
.panel h2{font-family:'Display';font-size:30px;line-height:1.1;margin-bottom:10px}
.big{font-size:26px;line-height:1.25}
.row{display:flex;align-items:center}
.stack{box-shadow:5px 5px 0 ${PAPER},6px 6px 0 2px ${INK},11px 11px 0 ${PAPER},12px 12px 0 2px ${INK}}
.hand{font-family:'Hand';font-weight:700}
.slot{width:72px;height:72px;border:3px dashed ${INK}66;border-radius:12px;display:flex;align-items:center;justify-content:center;background:${PAPER}aa}
`;

function page(title: string, sub: string, body: string, bg?: string): string {
  return `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body>
<div id="page"${bg ? ` style="background:${bg}"` : ''}>
  <div class="awnbar"></div><div class="awn"></div>
  <h1>${title}</h1><div class="sub">${sub}</div>
  ${body}
  <div class="foot"><span>${FOOTER}</span><span>Fruit Market, physical edition</span></div>
</div></body></html>`;
}

// ---------- components ----------
const zoom = (z: number, inner: string, extra = ''): string => `<div style="zoom:${z};${extra}">${inner}</div>`;

interface Customer { name: string; pic: string; wants: Fruit; count: number; max: number; accept: 1 | 2 | 3; placed?: number[] }
const ACCEPT_WORD: Record<number, string> = { 1: 'anything', 2: 'Fresh or Okay', 3: 'Fresh only' };
function customerCard(c: Customer): string {
  const slots = Array.from({ length: c.count }, (_, i) => {
    const p = c.placed?.[i];
    return `<div style="width:66px;height:66px;border-radius:12px;background:${LANE[c.wants]};border:3px solid ${INK};display:flex;align-items:center;justify-content:center;position:relative">
      ${p === undefined ? fruit(c.wants, 46) : `${die(c.wants, p, 58, { glyph: false })}`}</div>`;
  }).join('');
  return `<div class="card">
    <img class="pic" style="height:140px" src="${art(c.pic)}">
    <div class="lab" style="font-size:26px;padding:6px 12px 2px">${c.name}</div>
    <div style="display:flex;gap:7px;padding:4px 12px;justify-content:center">${slots}</div>
    <div style="display:flex;justify-content:space-between;align-items:center;padding:4px 12px 0;margin-top:auto;margin-bottom:10px">
      <div><div style="font-size:15px;font-weight:600;line-height:1">pays up to</div><div class="coin" style="font-size:30px;width:74px;height:50px;margin-top:3px">$${c.max}</div></div>
      <div style="text-align:right"><div style="font-size:15px;font-weight:600;line-height:1">accepts</div>
        <div style="display:flex;align-items:center;gap:6px;margin-top:3px"><span style="font-size:15px;font-weight:600;max-width:70px;line-height:1">${ACCEPT_WORD[c.accept]}</span><span class="lab" style="font-size:30px;background:${STATE_COL[c.accept === 3 ? 'Fresh' : c.accept === 2 ? 'Okay' : 'Soft']};border:3px solid ${INK};border-radius:10px;padding:1px 8px">${c.accept}+</span></div></div>
    </div></div>`;
}
// No customer back exists in the art drafts yet: a plain patterned back that shows only the fruit wanted.
function customerBack(f: Fruit): string {
  return `<div class="card" style="background:repeating-linear-gradient(45deg,${TEAL} 0 22px,#357c79 22px 44px);align-items:center;justify-content:center">
    <div style="width:170px;height:170px;border-radius:50%;background:${MAT};border:4px solid ${INK};display:flex;align-items:center;justify-content:center">${fruit(f, 116)}</div>
    <div class="lab" style="color:${PAPER};font-size:26px;margin-top:18px">TOMORROW</div></div>`;
}
function backCard(file: string): string {
  return `<div class="card"><img src="${art(file)}" style="width:100%;height:100%;object-fit:cover"></div>`;
}
function shopCard(name: string, file: string): string {
  return `<div class="card"><img class="pic" style="height:172px" src="${art(file)}">
    <div class="lab" style="font-size:34px;padding:10px 14px 0">${name}</div>
    <div style="font-size:19px;font-weight:600;padding:2px 14px;opacity:.8">Shopkeeper</div>
    <div style="margin:auto 12px 12px;border:3px dashed ${INK}66;border-radius:10px;padding:8px 10px;font-size:18px;line-height:1.15;font-weight:600">Perk: used in Advanced games only</div></div>`;
}
function priceTag(prices: Partial<Record<Fruit, number>>, owner = ''): string {
  const rows = FRUITS.map((f) => {
    const p = prices[f];
    return `<div style="display:flex;align-items:center;gap:6px;padding:0 10px;height:62px;border-top:3px solid ${INK}22;background:${LANE[f]}">
      ${fruit(f, 38)}<span style="font-weight:700;font-size:17px;flex:1;white-space:nowrap">${FRUIT_NAME[f]}</span>
      <div style="width:76px;height:48px;flex:none;border:3px solid ${INK};border-radius:10px;background:${PAPER};display:flex;align-items:center;justify-content:center"><span class="hand" style="font-size:44px;line-height:1;color:#1d3f9e;transform:rotate(-4deg)">${p === undefined ? '' : `$${p}`}</span></div></div>`;
  }).join('');
  return `<div class="card"><div style="background:${TERRA};color:${PAPER};height:64px;display:flex;align-items:center;gap:10px;padding:0 14px;border-bottom:4px solid ${INK}">
      <div style="width:20px;height:20px;border-radius:50%;background:${PAPER};border:3px solid ${INK}"></div>
      <div><div class="lab" style="font-size:26px;line-height:1">PRICE TAG</div><div style="font-size:15px;font-weight:600;line-height:1.1">${owner || 'one price per fruit'}</div></div></div>${rows}
      <div style="flex:1;display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:600;border-top:3px solid ${INK}22">dry-wipe: write, flip, wipe</div></div>`;
}
function priceTagBack(owner = ''): string {
  return `<div class="card" style="background:repeating-linear-gradient(-45deg,${TERRA} 0 22px,#b54a34 22px 44px);align-items:center;justify-content:center">
    <div style="background:${PAPER};border:4px solid ${INK};border-radius:14px;padding:14px 16px;text-align:center;transform:rotate(-6deg)">
      <div style="width:18px;height:18px;border-radius:50%;background:${TERRA};border:3px solid ${INK};margin:0 auto 6px"></div>
      <div class="lab" style="font-size:30px;line-height:1">PRICE<br>TAG</div></div>
    <div class="lab" style="color:${PAPER};font-size:24px;margin-top:18px">${owner || 'SECRET'}</div></div>`;
}
function pen(rot: number, len = 230): string {
  return `<div style="width:${len}px;height:20px;transform:rotate(${rot}deg);display:flex;flex:none">
    <div style="width:22%;background:${TERRA};border:3px solid ${INK};border-radius:8px 0 0 8px"></div>
    <div style="flex:1;background:${PAPER};border:3px solid ${INK};border-left:0"></div>
    <div style="width:0;height:0;border-top:10px solid transparent;border-bottom:10px solid transparent;border-left:22px solid ${INK}"></div></div>`;
}
function firstBuyer(size: number): string {
  return `<div style="width:${size}px;height:${size}px;border-radius:50%;background:${GOLD};border:${Math.max(3, size / 22)}px solid ${INK};display:flex;flex-direction:column;align-items:center;justify-content:center;box-shadow:0 ${size / 16}px 0 ${INK};flex:none">
    <div class="lab" style="font-size:${size * 0.4}px;line-height:.9">1st</div><div style="font-weight:700;font-size:${size * 0.15}px;line-height:1">BUYER</div></div>`;
}
function cube(col: string, size: number): string {
  return `<svg viewBox="0 0 40 40" width="${size}" height="${size}" style="flex:none;display:block"><rect x="6" y="9" width="30" height="29" rx="5" fill="${INK}"/><rect x="3" y="3" width="30" height="30" rx="5" fill="${col}" stroke="${INK}" stroke-width="3"/></svg>`;
}

// ----- landscape cards on the lorry mat -----
function eventCard(): string {
  return `<div class="card land"><img class="pic" style="height:126px" src="${art('event-calm.svg')}">
    <div style="padding:6px 12px"><div class="lab" style="font-size:24px;line-height:1">CALM DAY</div><div style="font-size:19px;font-weight:600">Nothing happens today.</div></div></div>`;
}
// Example numbers only: the real lorry deck comes from the simulations.
function lorryCard(seed: number, hi?: number): string {
  const head = `<tr><th style="text-align:left;padding-left:10px;font-size:15px">players</th>${FRUITS.map((f) => `<th>${fruit(f, 26)}</th>`).join('')}</tr>`;
  const rows = [2, 3, 4, 5, 6].map((p) => {
    const n: Record<Fruit, number> = { blueberry: p + (seed % 2), watermelon: p - 1 + ((seed + 1) % 2), apple: p, mango: Math.max(1, p - 2 + (seed % 2)) };
    return `<tr style="${p === hi ? `background:${GOLD};` : ''}"><td class="lab" style="text-align:left;padding-left:16px">${p}</td>${FRUITS.map((f) => `<td>${n[f]}</td>`).join('')}</tr>`;
  }).join('');
  return `<div class="card land"><div style="background:#0e9a58;color:${PAPER};height:38px;display:flex;align-items:center;gap:8px;padding:0 10px;border-bottom:4px solid ${INK}">
      <img src="${art('back-lorry.svg')}" style="width:28px;height:28px;object-fit:cover;object-position:50% 60%;border:2px solid ${INK};border-radius:6px"><span class="lab" style="font-size:22px">LORRY</span><span style="margin-left:auto;font-size:15px;font-weight:600">dice to unload</span></div>
    <table style="width:100%;border-collapse:collapse;text-align:center;font-weight:700;font-size:22px;line-height:1">${head}${rows}</table>
    <style>.card.land th svg{margin:2px auto}.card.land td{height:27px;border-top:2px solid ${INK}33}</style></div>`;
}

// ----- the lorry mat (design size 1000 x 790, about A4 landscape) -----
interface MatOpts { crates: Record<Fruit, number>; day: number; players?: number }
function lorryMat(o: MatOpts): string {
  const crate = (f: Fruit): string => `<div style="background:${LANE[f]};border:4px solid ${INK};border-radius:14px;height:250px;overflow:hidden;display:flex;flex-direction:column">
      <div style="display:flex;align-items:center;gap:8px;padding:8px 10px;background:${PAPER};border-bottom:4px solid ${INK}">
        ${fruit(f, 46, f === 'mango')}<div style="flex:1;line-height:1;white-space:nowrap"><div class="lab" style="font-size:20px;letter-spacing:0">${FRUIT_NAME[f].toUpperCase()}</div><div style="font-size:18px;font-weight:700;margin-top:3px">arrives on <span class="lab" style="background:${STATE_COL[stateOf(f, TOP[f])]};border:3px solid ${INK};border-radius:8px;padding:0 7px;font-size:22px">${TOP[f]}</span>${f === 'mango' ? ' <span style="font-size:16px">green</span>' : ''}</div></div>
        <div class="coin" style="width:60px;height:60px;font-size:28px;flex:none">$${PRICE[f]}</div></div>
      <div style="flex:1;display:flex;flex-wrap:wrap;gap:6px;align-content:center;justify-content:center;padding:6px;background-image:repeating-linear-gradient(0deg,transparent 0 40px,${INK}18 40px 43px)">
        ${Array.from({ length: o.crates[f] }, () => die(f, TOP[f], 68)).join('')}</div></div>`;
  const days = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'].map((d, i) => `<div style="flex:1;height:64px;border:4px solid ${INK};border-radius:999px;background:${i === o.day ? GOLD : PAPER};display:flex;align-items:center;justify-content:center;position:relative">
      <span class="lab" style="font-size:22px">${d}</span>${i === o.day ? `<div style="position:absolute;bottom:-14px;right:-8px">${cube(TERRA, 32)}</div>` : ''}</div>`).join('');
  const slot = (label: string, inner: string): string => `<div style="width:296px;height:212px;border:4px dashed ${INK}77;border-radius:16px;position:relative;display:flex;align-items:center;justify-content:center;background:${PAPER}88">
      <span class="lab" style="font-size:20px;opacity:.6;text-align:center">${label}</span><div style="position:absolute;inset:-4px">${inner}</div></div>`;
  return `<div style="width:1000px;height:790px;background:${MAT};border:5px solid ${INK};border-radius:26px;padding:16px 20px;display:flex;flex-direction:column;gap:12px;box-shadow:0 8px 0 ${INK}55">
    <div style="display:flex;align-items:center;gap:14px;height:66px">
      <img src="${art('back-lorry.svg')}" style="width:62px;height:62px;object-fit:cover;object-position:50% 62%;border:4px solid ${INK};border-radius:14px">
      <div class="lab" style="font-size:44px">THE LORRY</div>
      <div style="margin-left:auto;background:${INK};color:${PAPER};border-radius:999px;padding:8px 20px;font-weight:700;font-size:24px">The lorry leaves every night</div></div>
    <div style="display:flex;gap:16px;flex:1">
      <div style="flex:1;display:flex;flex-direction:column;gap:12px">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">${FRUITS.map(crate).join('')}</div>
        <div style="flex:1;background:${PAPER};border:4px solid ${INK};border-radius:14px;padding:6px 12px;display:flex;flex-direction:column;justify-content:center;gap:5px">
          <div class="lab" style="font-size:19px">DAY TRACK</div><div style="display:flex;gap:6px">${days}</div></div></div>
      <div style="display:flex;flex-direction:column;justify-content:space-between">
        ${slot("TODAY'S<br>EVENT", eventCard())}${slot("TODAY'S<br>LORRY", lorryCard(1, o.players))}${slot("TOMORROW'S<br>LORRY", lorryCard(2, o.players))}</div></div></div>`;
}

// ----- the stall board (design size 1000 x 704, about B5 landscape) -----
interface StallOpts { name: string; colour: string; store: D[]; counter: D[]; cash: number }
function stallBoard(o: StallOpts): string {
  const zone = (title: string, note: string, list: D[], tint: string): string => `<div style="flex:1;background:${tint};border:4px solid ${INK};border-radius:14px;padding:8px 10px">
      <div style="display:flex;align-items:baseline;gap:10px;margin-bottom:6px"><span class="lab" style="font-size:25px">${title}</span><span style="font-size:18px;font-weight:600">${note}</span></div>
      <div style="display:grid;grid-template-columns:repeat(4,72px);gap:7px;justify-content:center">${Array.from({ length: 8 }, (_, i) => `<div class="slot">${list[i] ? die(list[i][0], list[i][1], 64) : ''}</div>`).join('')}</div></div>`;
  const tens = Math.floor(o.cash / 10);
  const ones = o.cash % 10;
  const track = (label: string, at: number, mul: number): string => `<div style="display:flex;align-items:center;gap:8px"><span class="lab" style="width:74px;font-size:20px">${label}</span>
      ${Array.from({ length: 10 }, (_, i) => `<div style="flex:1;height:48px;border:3px solid ${INK};border-radius:10px;background:${i === at ? GOLD : PAPER};display:flex;align-items:center;justify-content:center;position:relative"><span class="lab" style="font-size:22px">$${i * mul}</span>${i === at ? `<div style="position:absolute;right:-9px;bottom:-9px">${cube(o.colour, 30)}</div>` : ''}</div>`).join('')}</div>`;
  const ups: [string, number, string][] = [['Juice Bar', 6, 'upgrade-juice-bar.svg'], ['Handcart', 6, 'upgrade-handcart.svg'], ['Premium Display', 5, 'upgrade-premium-display.svg'], ['Ripening Room', 4, 'upgrade-ripening-room.svg']];
  const guide = (word: State, nums: string): string => `<div style="display:flex;align-items:center;gap:8px"><span class="lab" style="width:66px;text-align:center;font-size:24px;background:${STATE_COL[word]};border:3px solid ${INK};border-radius:9px;padding:2px 0;${word === 'Green' ? `background-image:repeating-linear-gradient(45deg,transparent 0 6px,${INK}22 6px 9px);` : ''}">${nums}</span><span style="font-size:23px;font-weight:700">${word}</span></div>`;
  return `<div style="width:1000px;height:704px;background:${MAT};border:5px solid ${INK};border-radius:26px;overflow:hidden;display:flex;flex-direction:column;box-shadow:0 8px 0 ${INK}55">
    <div style="height:56px;background:repeating-linear-gradient(90deg,${o.colour} 0 50px,${PAPER} 50px 100px);border-bottom:5px solid ${INK};display:flex;align-items:center;justify-content:center">
      <span class="lab" style="font-size:30px;background:${PAPER};border:4px solid ${INK};border-radius:999px;padding:0 22px">${o.name.toUpperCase()}'S STALL</span></div>
    <div style="display:flex;flex-direction:column;gap:10px;padding:12px 16px;flex:1">
      <div style="display:flex;gap:10px">
        ${zone('STORE ROOM', 'not for sale', o.store, '#efe6d2')}${zone('COUNTER', 'for sale today', o.counter, '#fbe3c9')}
        <div style="width:190px;background:${PAPER};border:4px solid ${INK};border-radius:14px;padding:8px 10px;display:flex;flex-direction:column;gap:5px;justify-content:center">
          <div class="lab" style="font-size:19px;line-height:1">READ THE DIE</div>${guide('Fresh', '3+')}${guide('Okay', '2')}${guide('Soft', '1')}
          <div style="border-top:3px dashed ${INK}55;padding-top:5px;display:flex;align-items:center;gap:6px">${fruit('mango', 28, true)}<span style="font-size:16px;font-weight:700;line-height:1">mango only</span></div>${guide('Green', '5-4')}</div></div>
      <div style="background:${PAPER};border:4px solid ${INK};border-radius:14px;padding:8px 14px 12px;display:flex;flex-direction:column;gap:7px">
        <div style="display:flex;align-items:baseline;gap:10px"><span class="lab" style="font-size:22px">CASH</span><span style="font-size:18px;font-weight:600">tens + ones = your cash. Start on $10.</span></div>
        ${track('TENS', tens, 10)}${track('ONES', ones, 1)}</div>
      <div style="display:flex;gap:10px;flex:1;align-items:stretch">
        <div style="width:96px;display:flex;flex-direction:column;justify-content:center"><span class="lab" style="font-size:19px;line-height:1.05">UP-<br>GRADES</span><span style="font-size:15px;font-weight:600;line-height:1.05;margin-top:4px">Advanced. Mark with a cube.</span></div>
        ${ups.map(([n, p, f]) => `<div style="flex:1;border:4px solid ${INK};border-radius:14px;background:${PAPER};overflow:hidden;display:flex;flex-direction:column">
          <div style="position:relative"><img src="${art(f)}" style="width:100%;height:84px;object-fit:cover;display:block;border-bottom:3px solid ${INK}"><div class="coin" style="position:absolute;right:6px;top:8px;width:46px;height:46px;font-size:22px">$${p}</div></div>
          <div class="lab" style="font-size:19px;line-height:1;padding:0 8px;text-align:center;flex:1;display:flex;align-items:center;justify-content:center">${n}</div></div>`).join('')}</div></div></div>`;
}

// ---------- 01 setup ----------
function setup(): string {
  const stalls: StallOpts[] = [
    { name: 'Rosa', colour: TERRA, store: [['mango', 5], ['apple', 6]], counter: [['blueberry', 3], ['blueberry', 3]], cash: 10 },
    { name: 'Benny', colour: '#2e9e4f', store: [['mango', 5]], counter: [['watermelon', 4], ['apple', 6], ['apple', 6]], cash: 10 },
    { name: 'Chen', colour: '#4f5bd5', store: [['apple', 6]], counter: [['blueberry', 3], ['watermelon', 4]], cash: 10 },
    { name: 'Saleh', colour: GOLD, store: [['mango', 5], ['mango', 5]], counter: [['apple', 6], ['blueberry', 3]], cash: 10 },
  ];
  const k = 0.4;
  const group = (i: number, x: number, y: number, cardsLeft: boolean): string => {
    const s = stalls[i];
    const cards = `<div style="display:flex;flex-direction:column;gap:0">${zoom(k, shopCard(s.name, `shop-${s.name.toLowerCase()}.svg`))}${zoom(k, priceTagBack(s.name.toUpperCase()))}</div>`;
    const board = zoom(k, stallBoard(s));
    return `<div style="position:absolute;left:${x}px;top:${y}px;display:flex;gap:10px">${cardsLeft ? cards + board : board + cards}</div>`;
  };
  const today: Customer[] = [
    { name: 'Siti', pic: 'customer-siti.svg', wants: 'blueberry', count: 3, max: 5, accept: 2 },
    { name: 'Farid', pic: 'customer-farid.svg', wants: 'apple', count: 2, max: 6, accept: 3 },
    { name: 'Aisyah', pic: 'customer-aisyah.svg', wants: 'watermelon', count: 2, max: 6, accept: 2 },
    { name: 'Kumar', pic: 'customer-kumar.svg', wants: 'apple', count: 1, max: 5, accept: 1 },
  ];
  const tomorrow: Fruit[] = ['watermelon', 'blueberry', 'apple', 'blueberry'];
  const heap: D[] = [['apple', 6], ['blueberry', 3], ['mango', 5], ['watermelon', 4], ['blueberry', 3], ['apple', 6], ['mango', 5], ['watermelon', 4], ['apple', 6]];
  const table = `<div style="position:relative;margin:0 20px;width:1160px;height:1130px;background:${WOOD};border:10px solid ${WOOD_DARK};border-radius:40px;background-image:repeating-linear-gradient(90deg,transparent 0 140px,${WOOD_DARK}33 140px 143px)">
    <div style="position:absolute;inset:0;margin:-10px">
    ${group(0, 30, 50, true)}${group(1, 619, 50, false)}${group(2, 30, 818, true)}${group(3, 619, 818, false)}
    <div style="position:absolute;left:26px;top:420px;width:128px;height:128px;border-radius:50%;background:${PAPER};border:5px solid ${INK};box-shadow:inset 0 0 0 10px ${MAT}"></div>
    <div style="position:absolute;left:32px;top:432px;width:116px;display:flex;flex-wrap:wrap;gap:1px;justify-content:center">${dice(heap, 34)}</div>
    <div style="position:absolute;left:165px;top:384px">${zoom(0.476, lorryMat({ crates: { blueberry: 5, watermelon: 3, apple: 4, mango: 3 }, day: 0, players: 4 }))}</div>
    <div style="position:absolute;left:672px;top:384px;display:flex;gap:8px">${today.map((c) => zoom(k, customerCard(c))).join('')}</div>
    <div style="position:absolute;left:672px;top:604px;display:flex;gap:8px">${tomorrow.map((f) => zoom(k, customerBack(f))).join('')}</div>
    <div style="position:absolute;left:566px;top:768px">${firstBuyer(54)}</div>
    <div style="position:absolute;left:30px;top:610px;display:flex;gap:6px">${zoom(0.22, `<div class="stack" style="border-radius:16px">${backCard('back-event.svg')}</div>`)}${zoom(0.22, `<div class="stack" style="border-radius:16px">${backCard('back-lorry.svg')}</div>`)}</div>
    <div class="co" style="left:22px;top:702px">Card decks</div>
    <div class="co" style="left:30px;top:340px">&uarr; Price tag, face down</div>
    <div class="co" style="left:290px;top:340px">&uarr; Stall board</div>
    <div class="co" style="left:450px;top:340px">&darr; Event + lorry cards</div>
    <div class="co" style="left:690px;top:340px;background:${TERRA}">&darr; TODAY: 4 customers, face up</div>
    <div class="co" style="left:690px;top:548px;background:${TEAL}">&darr; TOMORROW: face down</div>
    <div class="co" style="left:22px;top:556px">Dice supply</div>
    <div class="co" style="left:165px;top:773px">&uarr; Lorry mat: 4 crates + day track</div>
    <div class="co" style="left:630px;top:773px;background:${TERRA}">&larr; First Buyer token</div>
    <div class="co" style="left:930px;top:773px">&darr; Shopkeeper card</div>
    ${['Rosa', 'Benny'].map((n, i) => `<div class="co" style="left:${i ? 780 : 290}px;top:8px;background:${PAPER};color:${INK};border-color:${INK}">Player ${i + 1}: ${n}</div>`).join('')}
    ${['Chen', 'Saleh'].map((n, i) => `<div class="co" style="left:${i ? 780 : 290}px;top:1090px;background:${PAPER};color:${INK};border-color:${INK}">Player ${i + 3}: ${n}</div>`).join('')}
    </div></div>`;
  return page('SET-UP FOR 4 PLAYERS', 'The whole table from above, Monday morning. Fruit is dice. Everyone starts with $10.', table);
}

// ---------- 02 player stall ----------
function playerStall(): string {
  const board = stallBoard({ name: 'Rosa', colour: TERRA, store: [['mango', 5], ['mango', 4], ['apple', 5]], counter: [['blueberry', 3], ['blueberry', 2], ['watermelon', 3], ['apple', 2], ['mango', 3]], cash: 17 });
  const body = `<div style="position:relative;display:flex;gap:26px;padding:10px 26px 0;align-items:flex-start">
    <div style="position:relative">${zoom(0.86, board)}
      <div class="co" style="left:170px;top:232px">8 dice in all, store room + counter</div>
      <div class="co" style="left:560px;top:275px;background:${TERRA}">Cash now: $10 + $7 = $17</div></div>
    <div style="display:flex;flex-direction:column;gap:16px;align-items:center">
      ${zoom(0.82, shopCard('Rosa', 'shop-rosa.svg'))}
      ${zoom(0.82, priceTag({ blueberry: 4, watermelon: 6, apple: 4, mango: 9 }, "Rosa's prices"))}
      ${pen(-6, 220)}
    </div></div>
    <div style="display:flex;gap:14px;padding:22px 26px 0">
      ${[['1', 'Stall board', 'About B5, landscape. One per player.'], ['2', 'Shopkeeper card', 'Your picture and colour.'], ['3', 'Price tag + pen', 'Write prices in secret, then flip.']].map(([n, t, d]) => `<div class="panel" style="flex:1;display:flex;gap:12px;align-items:center;padding:12px 16px"><span class="coin" style="width:50px;height:50px;font-size:26px;flex:none">${n}</span><div><div class="lab" style="font-size:23px">${t}</div><div style="font-size:21px;line-height:1.15">${d}</div></div></div>`).join('')}</div>`;
  return page('YOUR STALL', 'Everything one player needs: a board, a shopkeeper, a price tag and a pen.', body);
}

// ---------- 03 lorry ----------
function lorry(): string {
  const body = `<div style="position:relative;width:1000px;margin:4px auto 0">${lorryMat({ crates: { blueberry: 5, watermelon: 3, apple: 4, mango: 3 }, day: 2, players: 4 })}</div>
    <div style="display:flex;gap:18px;padding:30px 30px 0;align-items:stretch">
      <div class="panel" style="display:flex;gap:18px;align-items:center;flex:1.5">
        ${zoom(1.12, lorryCard(1, 4))}
        <div><h2>Lorry card</h2><div class="big">One row for each table size, 2 to 6 players. Put that many dice in each crate.</div><div style="font-size:19px;font-weight:600;margin-top:8px;opacity:.75">Numbers shown are examples.</div></div></div>
      <div class="panel" style="flex:1"><h2>Each crate shows</h2>
        <div class="big" style="display:flex;flex-direction:column;gap:10px">
          <div class="row" style="gap:12px"><span class="coin" style="width:52px;height:52px;font-size:26px;flex:none">$2</span>the price of one die</div>
          <div class="row" style="gap:12px"><span class="lab" style="background:${STATE_COL.Fresh};border:3px solid ${INK};border-radius:8px;width:52px;text-align:center;flex:none">3</span>the number it arrives on</div>
          <div class="row" style="gap:12px">${cube(TERRA, 46)}<span>Buy up to 4 dice a day</span></div>
          <div class="row" style="gap:12px"><span style="width:52px;display:flex;justify-content:center;flex:none">${die('apple', 6, 46)}</span><span>Unsold dice go back at night</span></div></div></div></div>`;
  return page('THE LORRY (WHOLESALE)', 'Every morning the lorry unloads fresh dice into four crates. Whatever is left goes back at night.', body);
}

// ---------- 04 rush ----------
function rush(): string {
  const siti: Customer = { name: 'Siti', pic: 'customer-siti.svg', wants: 'blueberry', count: 3, max: 5, accept: 2 };
  const tag = (p: number, col = TERRA): string => `<div style="background:${PAPER};border:4px solid ${INK};border-radius:12px;padding:2px 12px 2px 8px;display:flex;align-items:center;gap:6px;box-shadow:4px 4px 0 ${col}">${fruit('blueberry', 34)}<span class="hand" style="font-size:50px;line-height:1;color:#1d3f9e">$${p}</span></div>`;
  const stall = (name: string, p: number, ds: number[], note: string, noteCol: string): string => `<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:8px">
      <img src="${art(`shop-${name.toLowerCase()}.svg`)}" style="width:150px;height:100px;object-fit:cover;border:4px solid ${INK};border-radius:12px">
      <div class="lab" style="font-size:24px;line-height:1">${name}</div>${tag(p)}
      <div style="display:flex;gap:4px;height:64px;align-items:center">${ds.map((n) => die('blueberry', n, 62)).join('')}</div>
      <div style="background:${noteCol};border:3px solid ${INK};border-radius:999px;font-weight:700;font-size:21px;padding:2px 12px;white-space:nowrap">${note}</div></div>`;
  const cashRow = (name: string, from: number, to: number): string => `<div style="display:flex;align-items:center;gap:8px;font-size:25px;font-weight:700"><span style="width:84px">${name}</span><span class="coin" style="padding:2px 12px;font-size:23px">$${from}</span><span style="font-size:30px">&rarr;</span><span class="coin" style="padding:2px 12px;font-size:23px;background:${to > from ? '#9cca86' : PAPER}">$${to}</span><span style="font-size:21px">${to > from ? `+$${to - from}` : 'no sale'}</span></div>`;
  const body = `<div style="display:grid;grid-template-columns:1fr 1fr;gap:18px;padding:4px 26px 0">
    <div class="panel"><h2><span style="color:${TERRA}">1.</span> The customer</h2>
      <div style="display:flex;gap:18px;align-items:center">${zoom(1.05, customerCard(siti))}
        <div class="big" style="display:flex;flex-direction:column;gap:14px"><div><b>Siti wants 3 blueberries.</b></div><div>She pays up to <b>$5</b> each.</div><div>She accepts <b>2+</b>: Fresh or Okay, not Soft.</div></div></div></div>
    <div class="panel"><h2><span style="color:${TERRA}">2.</span> Everyone flips their price tag</h2>
      <div style="display:flex;gap:8px;margin-top:14px">${stall('Rosa', 3, [3], 'cheapest', '#9cca86')}${stall('Benny', 4, [2, 3], 'next', '#e6c86f')}${stall('Chen', 5, [3, 1], 'dearest', '#db8a6c')}</div>
      <div style="font-size:21px;background:${MAT};border-radius:10px;padding:6px 10px;margin-top:16px;text-align:center">Stalls are open: everyone sees the dice. Only prices are secret.</div></div>
    <div class="panel"><h2><span style="color:${TERRA}">3.</span> Cheapest sells first, then the next</h2>
      <div style="display:flex;gap:16px;align-items:center">${zoom(1.05, customerCard({ ...siti, placed: [3, 2, 3] }))}
        <div style="display:flex;flex-direction:column;gap:9px;font-size:23px;line-height:1.15">
          <div class="row" style="gap:8px">${die('blueberry', 3, 44)}<span>&larr; <b>1st:</b> Rosa, $3</span></div><div class="row" style="gap:8px">${die('blueberry', 2, 44)}<span>&larr; <b>2nd:</b> Benny, $4</span></div><div class="row" style="gap:8px">${die('blueberry', 3, 44)}<span>&larr; <b>3rd:</b> Benny, $4</span></div><div style="font-size:20px">Benny's lowest die goes first.</div>
          <div style="font-size:20px;background:${MAT};border-radius:10px;padding:6px 8px">The dice go on the card. Chen sells nothing.</div></div></div></div>
    <div class="panel"><h2><span style="color:${TERRA}">4.</span> Move the cash markers</h2>
      <div style="display:flex;flex-direction:column;gap:12px;margin-top:6px">${cashRow('Rosa', 12, 15)}${cashRow('Benny', 11, 19)}${cashRow('Chen', 14, 14)}</div>
      <div style="margin-top:18px;border-top:4px dashed ${INK}55;padding-top:14px">
        <div class="lab" style="font-size:24px;margin-bottom:8px">TIE? SAME PRICE: HIGHER DIE WINS</div>
        <div style="display:flex;align-items:center;gap:12px;font-size:22px;font-weight:700">
          ${tag(4)}${die('blueberry', 3, 62)}<span style="background:#9cca86;border:3px solid ${INK};border-radius:999px;padding:2px 12px">sells first</span></div>
        <div style="display:flex;align-items:center;gap:12px;font-size:22px;font-weight:700;margin-top:8px">
          ${tag(4)}${die('blueberry', 2, 62)}<span style="opacity:.8">waits</span></div>
        <div style="font-size:20px;margin-top:8px">Still tied: whoever bought earlier today.</div></div></div>
    </div>`;
  return page('THE RUSH: ONE SALE, STEP BY STEP', 'Customers always buy from the cheapest stall that has what they accept.', body);
}

// ---------- 05 dice and freshness ----------
function freshness(): string {
  const cols = [6, 5, 4, 3, 2, 1];
  const order: Fruit[] = ['apple', 'mango', 'watermelon', 'blueberry'];
  const bin = `<svg viewBox="0 0 60 60" width="62" height="62"><rect x="14" y="20" width="32" height="34" rx="5" fill="${PAPER}" stroke="${INK}" stroke-width="4"/><rect x="8" y="12" width="44" height="9" rx="4" fill="${INK}"/><rect x="24" y="5" width="12" height="8" rx="3" fill="${INK}"/><path d="M24 28v18M36 28v18" stroke="${INK}" stroke-width="4" stroke-linecap="round"/></svg>`;
  const row = (f: Fruit): string => `<div style="display:flex;align-items:center;background:${LANE[f]};border:4px solid ${INK};border-radius:16px;padding:8px 6px 8px 12px">
      <div style="width:206px;display:flex;align-items:center;gap:8px">${fruit(f, 54)}<div style="line-height:1.05"><div class="lab" style="font-size:22px">${FRUIT_NAME[f]}</div><div style="font-size:17px;font-weight:600">${DIE_NAME[f]}</div></div></div>
      ${cols.map((n) => `<div style="width:132px;display:flex;align-items:center">${n <= TOP[f] ? `<div style="width:100px;display:flex;flex-direction:column;align-items:center;gap:4px"><div style="height:82px;display:flex;align-items:center">${die(f, n, 80)}</div>
        <div class="lab" style="width:100px;text-align:center;font-size:20px;border:3px solid ${INK};border-radius:999px;background:${STATE_COL[stateOf(f, n)]};${stateOf(f, n) === 'Green' ? `background-image:repeating-linear-gradient(45deg,transparent 0 6px,${INK}22 6px 9px);` : ''}">${stateOf(f, n)}</div></div><div style="width:32px;text-align:center;font-size:30px;font-weight:700">&rarr;</div>` : ''}</div>`).join('')}
      <div style="width:100px;display:flex;flex-direction:column;align-items:center">${bin}<div style="font-size:18px;font-weight:700">spoiled</div></div></div>`;
  const optBox = (letter: string, title: string, pics: string, text: string): string => `<div class="panel" style="flex:1"><h2 style="font-size:26px"><span style="color:${TERRA}">Option ${letter}:</span> ${title}</h2>
      <div style="display:flex;gap:12px;align-items:flex-end;margin:10px 0">${pics}</div><div style="font-size:22px;line-height:1.2">${text}</div></div>`;
  const starts: D[] = [['blueberry', 3], ['watermelon', 4], ['mango', 5], ['apple', 6]];
  const body = `<div style="padding:0 26px">
    <div style="display:flex;align-items:center;gap:14px;margin-bottom:12px"><span class="lab" style="font-size:28px;background:${GOLD};border:4px solid ${INK};border-radius:999px;padding:4px 20px">OPTION A (PROPOSED): A DIFFERENT SHAPE FOR EACH FRUIT</span></div>
    <div style="display:flex;flex-direction:column;gap:10px">${order.map(row).join('')}</div>
    <div style="display:flex;gap:14px;margin-top:14px">
      <div class="panel" style="flex:1;background:${INK};color:${PAPER};padding:12px 18px"><div class="lab" style="font-size:24px;color:${GOLD}">EVERY NIGHT</div><div class="big">Turn every die down one. A die on 1 then spoils.</div></div>
      <div class="panel" style="flex:1;padding:12px 18px"><div class="lab" style="font-size:24px">ONE RULE</div><div class="big">3+ Fresh, 2 Okay, 1 Soft. Mango 5 and 4 are Green: not for sale yet.</div></div></div>
    <div class="lab" style="font-size:24px;margin:22px 0 10px">ALSO CONSIDERED</div>
    <div style="display:flex;gap:14px">
      ${optBox('B', 'all standard dice', starts.map(([f, n]) => `<div style="text-align:center">${pipDie(f, n, 74)}<div style="font-size:18px;font-weight:700">starts ${n}</div></div>`).join(''), 'Ordinary six-sided dice, easy to buy. But fruit is told by colour alone.')}
      ${optBox('C', 'custom engraved dice', starts.map(([f, n]) => `<div style="text-align:center">${engravedDie(f, n, 74)}<div style="font-size:18px;font-weight:700">starts ${n}</div></div>`).join(''), 'One cube shape with the fruit picture on every face. Needs custom-made dice.')}</div></div>`;
  return page('FRUIT DICE AND FRESHNESS', 'The number on top is the days the fruit has left. Dice are turned, never rolled.', body);
}

// ---------- 06 secret pricing ----------
function pricing(): string {
  const reveal: [string, Partial<Record<Fruit, number>>][] = [
    ['Rosa', { blueberry: 3, apple: 5 }], ['Benny', { blueberry: 4, watermelon: 6 }], ['Chen', { blueberry: 5, apple: 4, mango: 9 }], ['Saleh', { watermelon: 5, apple: 5 }]];
  const dial = `<svg viewBox="0 0 120 120" width="130" height="130"><circle cx="60" cy="60" r="54" fill="${PAPER}" stroke="${INK}" stroke-width="5"/>${[1, 2, 3, 4, 5, 6, 7, 8].map((n, i) => { const a = (i / 8) * Math.PI * 2 - Math.PI / 2; return `<text x="${(60 + 40 * Math.cos(a)).toFixed(1)}" y="${(67 + 40 * Math.sin(a)).toFixed(1)}" text-anchor="middle" font-family="Display" font-size="17" fill="${INK}">${n}</text>`; }).join('')}<path d="M60 60L84 36" stroke="${TERRA}" stroke-width="8" stroke-linecap="round"/><circle cx="60" cy="60" r="9" fill="${INK}"/></svg>`;
  const tokens = `<div style="display:flex;flex-wrap:wrap;width:150px;gap:5px;justify-content:center">${[1, 2, 3, 4, 5, 6].map((n) => `<span class="coin" style="width:44px;height:44px;font-size:20px">$${n}</span>`).join('')}</div>`;
  const screen = `<svg viewBox="0 0 160 110" width="170" height="117"><polygon points="6,96 40,84 40,14 6,26" fill="#b54a34" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/><rect x="40" y="14" width="80" height="70" fill="${TERRA}" stroke="${INK}" stroke-width="5"/><polygon points="154,96 120,84 120,14 154,26" fill="#b54a34" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/><path d="M52 32h56M52 48h56M52 64h56" stroke="${PAPER}" stroke-width="5" stroke-linecap="round"/></svg>`;
  const alt = (title: string, pic: string, text: string): string => `<div style="flex:1;background:${MAT};border:3px solid ${INK};border-radius:14px;padding:12px;display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center"><div style="height:130px;display:flex;align-items:center">${pic}</div><div class="lab" style="font-size:23px">${title}</div><div style="font-size:21px;line-height:1.15">${text}</div></div>`;
  const body = `<div style="padding:0 26px;display:flex;flex-direction:column;gap:18px">
    <div style="display:flex;gap:18px">
      <div class="panel" style="flex:1.15"><h2>The price tag card</h2>
        <div style="display:flex;gap:20px;align-items:flex-start;margin-top:6px">
          <div style="text-align:center">${zoom(1.08, priceTag({ blueberry: 4, watermelon: 6, apple: 4 }, "Rosa's prices"))}<div class="pill" style="font-size:21px;margin-top:10px">face up: filled in</div></div>
          <div style="text-align:center">${zoom(1.08, priceTagBack('ROSA'))}<div class="pill" style="font-size:21px;margin-top:10px">face down: secret</div></div></div>
        <div style="display:flex;align-items:center;gap:16px;margin-top:16px">${pen(-4, 200)}<span style="font-size:22px;line-height:1.15">Poker-card size, dry-wipe. One price for each fruit on your counter.</span></div>
        <div style="display:flex;flex-direction:column;gap:10px;margin-top:18px;border-top:4px dashed ${INK}55;padding-top:16px">${[['1', 'Write your prices behind your hand.'], ['2', 'Put the card face down.'], ['3', 'Everyone flips at the same time.']].map(([n, t]) => `<div class="row" style="gap:12px;font-size:24px"><span class="coin" style="width:44px;height:44px;font-size:22px;flex:none">${n}</span>${t}</div>`).join('')}</div></div>
      <div class="panel" style="flex:1;background:${INK};color:${PAPER}"><h2 style="color:${GOLD}">The reveal</h2>
        <div class="big" style="margin-bottom:12px">"Open!" Everyone flips together.</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px 10px;justify-items:center;color:${INK}">
          ${reveal.map(([n, p]) => zoom(0.86, priceTag(p, `${n}'s prices`))).join('')}</div></div></div>
    <div class="panel"><h2>Other ways we looked at</h2>
      <div style="display:flex;gap:14px">
        ${alt('Price dial', dial, 'Four dials on every board. More parts to make.')}
        ${alt('Number tokens', tokens, 'Lots of small pieces to sort and lose.')}
        ${alt('Shutter screen', screen, 'Hides the dice too. Kept as an Advanced option.')}</div></div></div>`;
  return page('SECRET PRICING', 'Write your prices where nobody can see, put the card face down, then all reveal at once.', body);
}

// ---------- 07 box contents ----------
function contents(): string {
  const tile = (count: string, label: string, pic: string, w: number, note = ''): string => `<div style="width:${w}px;background:${PAPER};border:4px solid ${INK};border-radius:18px;padding:14px 12px 12px;display:flex;flex-direction:column;align-items:center;gap:10px;position:relative">
      <div style="flex:1;display:flex;align-items:center;justify-content:center;min-height:150px;gap:10px">${pic}</div>
      <div style="display:flex;align-items:center;gap:8px;justify-content:center"><span class="coin" style="font-size:25px;padding:1px 12px;white-space:nowrap">${count}</span><span style="font-size:22px;font-weight:700;line-height:1.05">${label}</span></div>
      ${note ? `<div style="font-size:19px;font-weight:600;opacity:.8;text-align:center;line-height:1.1">${note}</div>` : ''}</div>`;
  const stack = (inner: string, z: number): string => `<div style="zoom:${z}"><div class="stack" style="border-radius:16px;margin:0 14px 14px 0">${inner}</div></div>`;
  const blank = (text: string, col: string): string => `<div class="card" style="background:${col};align-items:center;justify-content:center"><div class="lab" style="font-size:40px;text-align:center;line-height:1.05">${text}</div></div>`;
  const cardSets: [string, string, string][] = [
    ['36', 'customers', customerCard({ name: 'Farid', pic: 'customer-farid.svg', wants: 'apple', count: 2, max: 6, accept: 3 })],
    ['5', 'guests', customerCard({ name: 'Guest', pic: 'customer-grace.svg', wants: 'watermelon', count: 3, max: 8, accept: 2 })],
    ['21', 'events', backCard('back-event.svg')],
    ['20', 'lorries', backCard('back-lorry.svg')],
    ['8', 'shopkeepers', backCard('back-shopkeeper.svg')],
    ['12', 'favours', backCard('back-favour.svg')],
    ['6', 'reference', blank('HOW<br>TO<br>PLAY', MAT)],
    ['2', 'spare', blank('', PAPER)],
  ];
  const cards = `<div style="background:${PAPER};border:4px solid ${INK};border-radius:18px;padding:14px 16px">
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px"><span class="coin" style="font-size:30px;padding:2px 18px">110</span><span class="lab" style="font-size:30px">CARDS</span></div>
      <div style="display:flex;justify-content:space-between">${cardSets.map(([n, l, c]) => `<div style="text-align:center">${stack(c, 0.46)}<div style="margin-top:4px"><span class="lab" style="font-size:26px">${n}</span><br><span style="font-size:20px;font-weight:700">${l}</span></div></div>`).join('')}</div></div>`;
  const pile = (f: Fruit): string => {
    const n = TOP[f];
    const list: number[] = [n, n - 1, n, 1, n, 2, n];
    return `<div style="flex:1;background:${LANE[f]};border:3px solid ${INK};border-radius:14px;padding:10px;text-align:center"><div style="display:flex;flex-wrap:wrap;justify-content:center;gap:2px;height:122px;align-content:center">${list.map((v) => die(f, v, 56)).join('')}</div><div style="font-size:21px;font-weight:700">${FRUIT_NAME[f]}</div><div style="font-size:18px;font-weight:600">${DIE_NAME[f]}</div></div>`;
  };
  const diceBlock = `<div style="background:${PAPER};border:4px solid ${INK};border-radius:18px;padding:14px 16px">
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px;flex-wrap:wrap"><span class="coin" style="font-size:30px;padding:2px 18px">about 100</span><span class="lab" style="font-size:30px">FRUIT DICE</span><span style="font-size:22px;font-weight:600">(final count from testing)</span></div>
      <div style="display:flex;gap:12px">${FRUITS.map(pile).join('')}</div></div>`;
  const miniBoard = stack(stallBoard({ name: 'Rosa', colour: TERRA, store: [], counter: [], cash: 10 }), 0.24);
  const miniMat = zoom(0.24, lorryMat({ crates: { blueberry: 0, watermelon: 0, apple: 0, mango: 0 }, day: 0 }));
  const cubes = (col: string, n: number): string => `<div style="display:flex;flex-wrap:wrap;width:108px;gap:2px;justify-content:center">${Array.from({ length: n }, () => cube(col, 24)).join('')}</div>`;
  const book = (t: string, w: number, h: number, col: string): string => `<div style="width:${w}px;height:${h}px;background:${col};border:4px solid ${INK};border-radius:8px;display:flex;flex-direction:column;align-items:center;justify-content:center;box-shadow:5px 5px 0 ${INK}55"><div class="lab" style="font-size:17px;text-align:center;line-height:1.05;color:${PAPER}">FRUIT<br>MARKET</div><div style="font-size:15px;font-weight:700;color:${PAPER};margin-top:6px">${t}</div></div>`;
  const body = `<div style="padding:0 26px;display:flex;flex-direction:column;gap:14px">
    ${cards}${diceBlock}
    <div style="display:flex;gap:14px;justify-content:space-between">
      ${tile('6', 'stall boards', miniBoard, 276)}
      ${tile('1', 'lorry mat', miniMat, 276)}
      ${tile('6 + 6', 'price tags, pens', `${stack(priceTag({ blueberry: 4 }), 0.4)}<div style="width:30px;height:120px;position:relative"><div style="position:absolute;left:-46px;top:50px">${pen(-70, 124)}</div></div>`, 276)}
      ${tile('12 + 12', 'cubes', `${cubes(GOLD, 12)}${cubes(TEAL, 12)}`, 276, 'cash markers, upgrade markers')}</div>
    <div style="display:flex;gap:14px;justify-content:space-between">
      ${tile('1', 'First Buyer token', firstBuyer(110), 276)}
      ${tile('1', 'day marker', cube(TERRA, 86), 276)}
      ${tile('1', 'rulebook', book('Rules', 110, 150, TERRA), 276)}
      ${tile('1', 'quick-start sheet', book('Quick start', 150, 106, TEAL), 276)}</div></div>`;
  return page('WHAT IS IN THE BOX', 'Everything for 2 to 6 players. Counts follow the v0.1 proposal.', body);
}

// ---------- 08 packaging ----------
function packaging(): string {
  const icon = (svg: string, big: string, small: string): string => `<div style="display:flex;align-items:center;gap:8px">${svg}<div style="line-height:1"><div class="lab" style="font-size:26px">${big}</div><div style="font-size:16px;font-weight:700">${small}</div></div></div>`;
  const people = (c: string): string => `<svg viewBox="0 0 48 40" width="50" height="42"><circle cx="16" cy="12" r="8" fill="${c}"/><path d="M2 38c0-12 28-12 28 0z" fill="${c}"/><circle cx="34" cy="14" r="7" fill="${c}"/><path d="M24 38c2-10 22-10 22 0z" fill="${c}"/></svg>`;
  const clock = (c: string, bg: string): string => `<svg viewBox="0 0 40 40" width="42" height="42"><circle cx="20" cy="20" r="17" fill="${bg}" stroke="${c}" stroke-width="5"/><path d="M20 10v11l8 5" stroke="${c}" stroke-width="5" fill="none" stroke-linecap="round"/></svg>`;
  const age = (c: string, bg: string): string => `<svg viewBox="0 0 40 40" width="42" height="42"><rect x="3" y="3" width="34" height="34" rx="9" fill="${bg}" stroke="${c}" stroke-width="5"/><path d="M20 11v18M11 20h18" stroke="${c}" stroke-width="5" stroke-linecap="round"/></svg>`;
  const icons = (c: string, bg: string): string => `${icon(people(c), '2 to 6', 'players')}${icon(clock(c, bg), '30 to 45', 'minutes')}${icon(age(c, bg), '10+', 'age')}`;
  const badge = `<div style="width:124px;height:124px;border-radius:50%;background:${PAPER};border:4px solid ${INK};display:flex;flex-direction:column;align-items:center;justify-content:center;transform:rotate(10deg);box-shadow:0 0 0 5px ${GOLD},0 0 0 9px ${INK}">
      <div style="font-size:15px;font-weight:700;line-height:1">DESIGNED IN</div><div class="lab" style="font-size:17px;line-height:1.3;letter-spacing:0;color:${TERRA}">MALAYSIA</div><div style="display:flex;gap:2px;margin-top:2px">${fruit('mango', 22)}${fruit('watermelon', 22)}</div></div>`;
  const win = (file: string, rot: number): string => `<div style="width:226px;height:156px;border:5px solid ${INK};border-radius:14px;overflow:hidden;transform:rotate(${rot}deg);box-shadow:0 6px 0 ${INK}66;background:${PAPER}"><img src="${art(file)}" style="width:100%;height:100%;object-fit:cover;display:block"></div>`;
  const frontDice: D[] = [['apple', 6], ['blueberry', 3], ['mango', 5], ['watermelon', 4], ['apple', 4], ['blueberry', 2], ['mango', 3]];
  const front = `<div style="width:740px;height:521px;background:${GOLD};border:5px solid ${INK};border-radius:14px;overflow:hidden;position:relative;box-shadow:10px 10px 0 ${INK}55;flex:none">
      <div class="awnbar" style="height:12px"></div><div class="awn"></div>
      <div style="position:absolute;inset:0;background-image:radial-gradient(${PAPER}55 3px,transparent 3.5px);background-size:30px 30px;pointer-events:none"></div>
      <div style="position:absolute;left:28px;top:64px"><div class="lab" style="font-size:72px;line-height:.92;color:${INK};text-shadow:4px 4px 0 ${PAPER}">FRUIT<br>MARKET</div>
        <div style="font-size:25px;font-weight:700;margin-top:10px;line-height:1.1">Buy fresh. Price in secret.<br>Sell before it rots.</div></div>
      <div style="position:absolute;right:26px;top:66px">${badge}</div>
      <div style="position:absolute;left:14px;right:14px;top:276px;display:flex;justify-content:space-between">${win('shop-rosa.svg', -3)}${win('shop-pakdin.svg', 1)}${win('shop-farah.svg', 3)}</div>
      <div style="position:absolute;left:0;right:0;bottom:62px;height:54px;display:flex;justify-content:center;align-items:flex-end;gap:6px">${frontDice.map(([f, n], i) => `<div style="transform:rotate(${(i % 3) * 8 - 8}deg)">${die(f, n, 58)}</div>`).join('')}</div>
      <div style="position:absolute;left:0;right:0;bottom:0;height:62px;background:${INK};color:${PAPER};display:flex;align-items:center;gap:20px;padding:0 16px">
        ${icons(PAPER, INK)}<div style="margin-left:auto;font-size:15px;font-weight:600;text-align:right;line-height:1.15">Game design by<br>Murshidi bin Md Hashim</div></div></div>`;
  const side = (w: number, long: boolean): string => `<div style="width:${w}px;height:100px;background:${TERRA};border:5px solid ${INK};border-radius:10px;color:${PAPER};display:flex;align-items:center;gap:14px;padding:0 16px;box-shadow:6px 6px 0 ${INK}55;overflow:hidden">
      <div class="lab" style="font-size:${long ? 36 : 32}px;line-height:.95;white-space:nowrap">FRUIT MARKET</div>
      ${long ? `<div style="display:flex;gap:4px;margin-left:auto">${FRUITS.map((f) => `<div style="background:${PAPER};border:3px solid ${INK};border-radius:50%;width:44px;height:44px;flex:none;display:flex;align-items:center;justify-content:center">${fruit(f, 30)}</div>`).join('')}</div>` : `<div style="margin-left:auto">${die('apple', 6, 54)}</div>`}</div>`;
  const tablePic = resolve(HERE, '01-setup-4-players.png');
  const backPhoto = existsSync(tablePic)
    ? `<img src="${dataUri(tablePic)}" style="width:100%;height:100%;object-fit:cover;object-position:50% 55%;display:block">`
    : `<div style="width:100%;height:100%;background:${WOOD}"></div>`;
  const back = `<div style="width:560px;height:394px;background:${MAT};border:5px solid ${INK};border-radius:14px;overflow:hidden;box-shadow:8px 8px 0 ${INK}55;display:flex;flex-direction:column;flex:none">
      <div style="height:150px;border-bottom:5px solid ${INK};position:relative">${backPhoto}<div class="lab" style="position:absolute;left:10px;top:10px;background:${GOLD};border:3px solid ${INK};border-radius:999px;padding:2px 14px;font-size:18px">Run a stall for one market week</div></div>
      <div style="flex:1;padding:10px 16px;display:flex;flex-direction:column;justify-content:center;gap:8px;font-size:23px;font-weight:600;line-height:1.1">
        ${[['apple', 'Fruit is dice. The number is the days it has left.'], ['blueberry', 'Price in secret, then everyone reveals together.'], ['mango', 'The cheapest stall sells first. Most cash wins.']].map(([f, t]) => `<div style="display:flex;align-items:center;gap:10px"><span style="width:48px;display:flex;justify-content:center;flex:none">${die(f as Fruit, TOP[f as Fruit], 46)}</span><span>${t}</span></div>`).join('')}</div>
      <div style="height:50px;background:${INK};color:${PAPER};display:flex;align-items:center;gap:18px;padding:0 14px;zoom:.8">${icons(PAPER, INK)}</div></div>`;
  const body = `<div style="padding:4px 26px 0;display:flex;flex-direction:column;gap:26px">
    <div style="display:flex;gap:30px;align-items:flex-start">
      <div><div class="pill" style="font-size:21px;margin-bottom:12px">Front, 27 x 19 cm</div>${front}</div>
      <div style="flex:1;display:flex;flex-direction:column;gap:16px;padding-top:44px">
        <div class="panel"><h2 style="font-size:26px">The box</h2><div style="font-size:23px;line-height:1.2">About 27 x 19 x 5 cm.<br>Fits the six stall boards flat.</div></div>
        <div class="pill" style="font-size:21px;align-self:flex-start">Short side, 19 x 5 cm</div>${side(370, false)}
        <div class="panel" style="display:flex;gap:10px;align-items:center;justify-content:center">${fruit('apple', 56)}${fruit('blueberry', 56)}${fruit('watermelon', 56)}${fruit('mango', 56)}</div></div></div>
    <div style="display:flex;gap:30px;align-items:flex-start">
      <div><div class="pill" style="font-size:21px;margin-bottom:12px">Back (sketch)</div>${back}</div>
      <div style="display:flex;flex-direction:column;gap:12px">
        <div class="pill" style="font-size:21px;align-self:flex-start">Long side, 27 x 5 cm</div>${side(540, true)}
        <div class="panel" style="margin-top:10px"><h2 style="font-size:26px">On the front</h2><div style="font-size:23px;line-height:1.2">Title and tagline, three shopkeepers from the game, fruit dice, players, time and age.</div></div>
        <div class="panel"><h2 style="font-size:26px">On the back</h2><div style="font-size:23px;line-height:1.2">A photo of the table and three short reasons to play.</div></div></div></div></div>`;
  return page('THE BOX', 'A first idea for the packaging: warm, busy and clearly a Malaysian market.', body);
}

// ---------- render ----------
const PAGES: [string, () => string][] = [
  ['01-setup-4-players', setup],
  ['02-player-stall', playerStall],
  ['03-lorry-wholesale', lorry],
  ['04-rush-resolution', rush],
  ['05-dice-freshness', freshness],
  ['06-secret-pricing', pricing],
  ['07-box-contents', contents],
  ['08-packaging', packaging],
];

async function main(): Promise<void> {
  const only = process.argv.slice(2);
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 }, deviceScaleFactor: 2 });
  for (const [name, build] of PAGES) {
    if (only.length && !only.some((o) => name.includes(o))) continue;
    const tab = await ctx.newPage();
    await tab.setContent(build(), { waitUntil: 'load' });
    await tab.evaluate(() => document.fonts.ready.then(() => undefined));
    await tab.locator('#page').screenshot({ path: resolve(HERE, `${name}.png`) });
    await tab.close();
    console.log(`wrote ${name}.png`);
  }
  await browser.close();
}

main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
