// Renders the app icons (the mark on black) with headless Chrome.
// Nothing opens on screen. Run: node scripts/make-icons.mjs
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const CHROME = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT = resolve('public/icons');
const TMP = resolve('.sim/icons-tmp');

// The mark comes from public/icons/icon.svg (scripts/make-logo.mjs writes it). Full-bleed black squares: iOS and Android
// round the corners themselves. `scale` keeps the ring inside the maskable safe zone.
const svgText = readFileSync(resolve('public/icons/icon.svg'), 'utf8');
const markInner = /<!--mark-->([\s\S]*?)<!--\/mark-->/.exec(svgText)?.[1];
if (!markInner) throw new Error('icon.svg has no mark');
const MARK = (scale, invert = false) => {
  const inner = markInner.replace(/scale\([\d.]+\)/, `scale(${scale})`);
  // The beta icons are the same mark in black on white, so the two apps are told apart on the home screen.
  const body = invert ? inner.replaceAll('#fff', '#000') : inner;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="100%" height="100%">
<rect width="512" height="512" fill="${invert ? '#fff' : '#000'}"/>${body}</svg>`;
};

const JOBS = [
  ['icon-192.png', 192, 7.6],
  ['icon-512.png', 512, 7.6],
  ['icon-maskable-512.png', 512, 6.6],
  ['apple-touch-icon.png', 180, 7.6],
  ['beta-icon-192.png', 192, 7.6, true],
  ['beta-icon-512.png', 512, 7.6, true],
  ['beta-icon-maskable-512.png', 512, 6.6, true],
  ['beta-apple-touch-icon.png', 180, 7.6, true],
];

rmSync(TMP, { recursive: true, force: true });
mkdirSync(TMP, { recursive: true });
for (const [name, size, scale, invert] of JOBS) {
  const page = resolve(TMP, `${name}.html`);
  writeFileSync(page, `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:${invert ? '#fff' : '#000'};overflow:hidden}svg{display:block;width:${size}px;height:${size}px}</style>${MARK(scale, invert)}`);
  const r = spawnSync(
    CHROME,
    ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--window-size=${size},${size}`, `--default-background-color=${invert ? 'ffffffff' : '000000ff'}`, `--screenshot=${resolve(OUT, name)}`, `file:///${page.replace(/\\/g, '/')}`],
    { stdio: 'ignore' },
  );
  if (r.status !== 0) throw new Error(`Chrome failed for ${name}`);
  console.log('wrote', name);
}
rmSync(TMP, { recursive: true, force: true });
