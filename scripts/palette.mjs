// Generates src/ui/palette.css from src/ui/palette.ts (PLAN-027).
//   node scripts/palette.mjs          write palette.css
//   node scripts/palette.mjs --check  fail if palette.css is out of date
import { readFileSync, writeFileSync } from 'node:fs';

export function paletteValues(tsText) {
  return [...tsText.matchAll(/^\s+\w+: '(#[0-9a-f]{6})',/gm)].map((m) => m[1]);
}
// PLAN-168 (the owner's UI craft rules): the palette is written in OKLCH, whose lightness is what the eye sees (HSL's
// is not), so mixes, tints and gradients built from it stay even. Each value is the same colour as its hex name: it
// converts back to exactly that hex (tests/palette.test.ts).
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const gam = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
/** '#rrggbb' to [L, C, H] in OKLCH (Björn Ottosson's matrices). */
export function hexToOklch(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16) / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const C = Math.hypot(A, B);
  const H = C < 1e-4 ? 0 : ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360;
  return [L, C, H];
}
/** [L, C, H] back to '#rrggbb' (clipped to sRGB). */
export function oklchToHex([L, C, H]) {
  const a = C * Math.cos((H * Math.PI) / 180), b = C * Math.sin((H * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  return `#${rgb.map((c) => Math.round(Math.min(1, Math.max(0, gam(c))) * 255).toString(16).padStart(2, '0')).join('')}`;
}
/** The CSS value: lightness and chroma to 4 places, hue to 2. */
export function oklchOf(hex) {
  const [L, C, H] = hexToOklch(hex);
  return `oklch(${+L.toFixed(4)} ${+C.toFixed(4)} ${+H.toFixed(2)})`;
}
export function paletteCss(tsText) {
  const names = [...new Set(paletteValues(tsText))].sort();
  return `/* Generated from palette.ts by scripts/palette.mjs. Do not edit. Values in OKLCH (PLAN-168); each name is its hex. */\n:root {\n${names.map((h) => `  --c-${h.slice(1)}: ${oklchOf(h)};`).join('\n')}\n}\n`;
}

if (import.meta.url === new URL(process.argv[1], 'file:///').href || process.argv[1]?.endsWith('palette.mjs')) {
  const ts = readFileSync('src/ui/palette.ts', 'utf8');
  const css = paletteCss(ts);
  if (process.argv.includes('--check')) {
    const now = readFileSync('src/ui/palette.css', 'utf8').replace(/\r\n/g, '\n');
    if (now !== css) { console.error('palette.css is out of date: run npm run palette'); process.exit(1); }
    console.log('palette.css is up to date');
  } else {
    writeFileSync('src/ui/palette.css', css);
    console.log('wrote src/ui/palette.css');
  }
}
