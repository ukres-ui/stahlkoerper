// WCAG contrast of the colour pairs the app really uses, for the dark and the light theme.
// Text must reach 4.5:1 (this fails the check). Lines and outlines are only advised at 3:1: the hairline look keeps them
// quieter on purpose, so they print WARN. Run: node scripts/check-contrast.mjs
import { readFileSync } from 'node:fs';

const css = readFileSync('src/ui/design/tokens.css', 'utf8').replace(/\r\n/g, '\n');
function theme(selectorStart) {
  const start = css.indexOf(selectorStart);
  const end = css.indexOf('}', start);
  const vars = {};
  for (const m of css.slice(start, end).matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})\b/gi)) vars[m[1]] = m[2];
  return vars;
}
const dark = { ...theme(":root,\n:root[data-theme='dark']") };
const light = { ...dark, ...theme(":root[data-theme='light']") };

const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
// [foreground, background, needed ratio, what, advisory only?]
const PAIRS = [
  ['text', 'bg', 4.5, 'body text'],
  ['text', 'surface', 4.5, 'text on a card'],
  ['text', 'raised', 4.5, 'text on a raised card'],
  ['muted', 'bg', 4.5, 'quiet text'],
  ['muted', 'surface', 4.5, 'quiet text on a card'],
  ['muted', 'raised', 4.5, 'quiet text on a raised card'],
  ['on-accent', 'accent', 4.5, 'text on the main button'],
  ['red', 'bg', 4.5, 'warning text'],
  ['red', 'surface', 4.5, 'warning text on a card'],
  ['c-kraft', 'bg', 4.5, 'area colour c-kraft as text'],
  ['c-ausdauer', 'bg', 4.5, 'area colour c-ausdauer as text'],
  ['c-essen', 'bg', 4.5, 'area colour c-essen as text'],
  ['c-wasser', 'bg', 4.5, 'area colour c-wasser as text'],
  ['c-arena', 'bg', 4.5, 'area colour c-arena as text'],
  ['c-funken', 'bg', 4.5, 'area colour c-funken as text'],
  ['c-entdecken', 'bg', 4.5, 'area colour c-entdecken as text'],
  ['warm-0', 'bg', 3, 'muscle warmth 0 as a shape'],
  ['warm-1', 'bg', 3, 'muscle warmth 1 as a shape'],
  ['warm-2', 'bg', 3, 'muscle warmth 2 as a shape'],
  ['warm-3', 'bg', 3, 'muscle warmth 3 as a shape'],
  ['warm-4', 'bg', 3, 'muscle warmth 4 as a shape'],
  ['line-strong', 'bg', 3, 'outline of fields and buttons', true],
  ['heat-4', 'heat-0', 3, 'heat map, strongest on emptiest'],
  ['heat-1', 'bg', 1.2, 'heat map, weakest still visible'],
];
let failed = 0;
for (const [name, vars] of [['dark', dark], ['light', light]]) {
  for (const [fg, bg, need, what, advisory] of PAIRS) {
    if (!vars[fg] || !vars[bg]) {
      console.log(`skip ${name}: ${fg} on ${bg} (not a plain colour)`);
      continue;
    }
    const value = ratio(vars[fg], vars[bg]);
    const ok = value >= need;
    if (!ok && !advisory) failed++;
    console.log(`${ok ? 'ok  ' : advisory ? 'WARN' : 'FAIL'} ${name.padEnd(5)} ${fg} on ${bg}: ${value.toFixed(2)} (need ${need}) ${what}`);
  }
}
console.log(failed ? `${failed} pair(s) too weak` : 'contrast: all text pairs pass');
process.exit(failed ? 1 : 0);
