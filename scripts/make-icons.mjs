// Renders the app icons "S im Ring" (white hairline ring and S on black) with headless Chrome.
// Nothing opens on screen. Run: node scripts/make-icons.mjs
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const CHROME = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT = resolve('public/icons');
const TMP = resolve('.sim/icons-tmp');

// Full-bleed black squares: iOS and Android round the corners themselves. `scale` keeps the ring inside the maskable safe zone.
const MARK = (scale) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="100%" height="100%">
<rect width="512" height="512" fill="#000"/>
<g transform="translate(256 256) scale(${scale}) translate(-24 -24)" fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round">
<circle cx="24" cy="24" r="21" stroke-width="1.8"/>
<path d="M29.66 12.9A8 6.5 0 1 0 24 24A8 6.5 0 1 1 18.34 35.1" stroke-width="3.4"/></g></svg>`;

const JOBS = [
  ['icon-192.png', 192, 7.6],
  ['icon-512.png', 512, 7.6],
  ['icon-maskable-512.png', 512, 6.6],
  ['apple-touch-icon.png', 180, 7.6],
];

rmSync(TMP, { recursive: true, force: true });
mkdirSync(TMP, { recursive: true });
for (const [name, size, scale] of JOBS) {
  const page = resolve(TMP, `${name}.html`);
  writeFileSync(page, `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:#000;overflow:hidden}svg{display:block;width:${size}px;height:${size}px}</style>${MARK(scale)}`);
  const r = spawnSync(
    CHROME,
    ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--window-size=${size},${size}`, '--default-background-color=000000ff', `--screenshot=${resolve(OUT, name)}`, `file:///${page.replace(/\\/g, '/')}`],
    { stdio: 'ignore' },
  );
  if (r.status !== 0) throw new Error(`Chrome failed for ${name}`);
  console.log('wrote', name);
}
rmSync(TMP, { recursive: true, force: true });
