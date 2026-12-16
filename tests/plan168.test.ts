import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

// PLAN-168: the owner's UI craft rules (CLAUDE.md, "UI craft") across the Dice Market's own style sheets. These checks
// keep the sheets on the rules; the nested corners and the unchanged fit were checked in a browser (REP-197).
const SHEETS = ['dice', 'diceBuy', 'diceSell', 'dicePoster', 'diceOrder', 'diceDay', 'diceMorning', 'diceTurns', 'diceHome', 'diceGuide'];
const read = (f: string) => readFileSync(`src/ui/${f}.css`, 'utf8').replace(/\r\n/g, '\n');
const code = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const each = (fn: (file: string, css: string) => string[]) => SHEETS.flatMap((f) => fn(f, code(read(f))));

describe('Dice Market UI craft (PLAN-168)', () => {
  it('lines are alpha over the background, not a solid ink or grey', () => {
    const SOLID = /--(?:x|tk|j)-(?:ink|slate)\b|--x-(?:wood|edge)\b|--c-(?:4b5457|a9a08f|b9b1a2)\b/;
    // already alpha, or a colour that means something (a seat's colour, a crate's ink) with the ink only as a fallback
    const MEANING = /^(?:color-mix\(|var\(--(?:seat|k-ink),)/;
    const LINE = /(?:border(?:-(?:top|right|bottom|left))?|outline)\s*:\s*[\d.]+px\s+(?:solid|dashed|dotted|double)\s+([^;}]+)|border(?:-(?:top|right|bottom|left))?-color\s*:\s*([^;}]+)|inset 0 0 0 [\d.]+px\s+(var\([^)]+\))/g;
    const bad = each((f, css) => [...css.matchAll(LINE)].map((m) => m[1] ?? m[2] ?? m[3] ?? '').filter((v) => SOLID.test(v) && !MEANING.test(v.trim())).map((v) => `${f}: ${v.trim()}`));
    expect(bad).toEqual([]);
    // a line on a dark surface is light ink: dark ink over the dark walk-in card would vanish
    expect(code(read('dice'))).toMatch(/\.dice-tm-sqs i \{[^}]*inset 0 0 0 1\.5px var\(--x-line-light\)/);
    expect(code(read('dicePoster'))).toMatch(/\.dp-sqs > i \{[^}]*inset 0 0 0 1\.5px var\(--x-line-light\)/);
    expect(read('exchange')).toMatch(/--x-line: color-mix\(in oklch, var\(--x-ink\) \d+%, transparent\)/);
  });

  it('every gradient and colour mix works in OKLCH', () => {
    const bad = each((f, css) => [
      ...[...css.matchAll(/(?:linear|radial|conic)-gradient\(([^,]*)/g)].filter((m) => !/in oklch/.test(m[1])).map((m) => `${f}: gradient ${m[1]}`),
      ...[...css.matchAll(/color-mix\(in (\w+)/g)].filter((m) => m[1] !== 'oklch').map((m) => `${f}: color-mix in ${m[1]}`),
      ...(/\bhsla?\(/.test(css) ? [`${f}: hsl colour`] : []),
    ]);
    expect(bad).toEqual([]);
  });

  it('a height from the screen uses dvh where the browser has it', () => {
    const bad = each((f, css) => {
      const lines = css.split('\n');
      return lines.flatMap((l, i) => (/[\d.]+vh\b/.test(l) && !lines.slice(i, i + 6).some((n) => /dvh/.test(n)) ? [`${f}:${i + 1}`] : []));
    });
    expect(bad).toEqual([]);
  });

  it('the scrolling card row fades on the side with more cards', () => {
    const css = code(read('dicePoster'));
    expect(css).toMatch(/animation-timeline: scroll\(self inline\)/);
    expect(css).toMatch(/mask-image: linear-gradient\(90deg in oklch, transparent, black var\(--dp-fl\) calc\(100% - var\(--dp-fr\)\), transparent\)/);
    expect(css).toMatch(/--dp-fl: 15%/);
    expect(css).toMatch(/html\.fm-still \.dp-row\.scrolls \{ animation: dp-edges linear both !important; animation-timeline: scroll\(self inline\) !important; \}/);
  });

  it('on the dark morning cloth depth comes from lighter surfaces, not dark shadows', () => {
    const css = code(read('diceMorning'));
    const dark = [...css.matchAll(/box-shadow:[^;]*color-mix\(in oklch, var\(--x-ink\)[^;]*/g)].map((m) => m[0]);
    expect(dark).toEqual([]);
    expect(css).toMatch(/\.dm-back > \*, \.dm-face > \* \{ box-shadow: 0 0 0 5px color-mix\(in oklch, var\(--x-paper\)/);
  });

  it('a nested corner is the outer radius minus the padding', () => {
    expect(code(read('diceSell'))).toMatch(/\.sl-also \{[^}]*padding: 2px 6px;[^}]*border-radius: 8px;/);
    expect(code(read('diceSell'))).toMatch(/\.sl-also > \.tk-swatch \{ border-radius: 2px; \}/);
  });

  it('the How to play icon is drawn as heavy as its heading', () => {
    const tsx = readFileSync('src/ui/DiceHome.tsx', 'utf8');
    expect(tsx).toMatch(/function BookIcon\(\) \{[\s\S]*?stroke-width="2\.5"/);
  });
});
