// Renders the PNG app icons from public/icons/icon.svg. Run once after changing the logo.
import { Resvg } from '@resvg/resvg-js';
import { readFileSync, writeFileSync } from 'node:fs';

const svg = readFileSync('public/icons/icon.svg', 'utf8');
const inner = svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
const square = inner.replace('rx="112"', 'rx="0"');
const wrap = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${body}</svg>`;
// Maskable icons need the artwork inside the central 80 percent safe zone.
const maskable = wrap(`<rect width="512" height="512" fill="#0f1319"/><g transform="translate(51 51) scale(.8)">${square}</g>`);

const render = (source, size, file) => {
  const png = new Resvg(source, { fitTo: { mode: 'width', value: size } }).render().asPng();
  writeFileSync(`public/icons/${file}`, png);
};
render(svg, 192, 'icon-192.png');
render(svg, 512, 'icon-512.png');
render(maskable, 512, 'icon-maskable-512.png');
render(wrap(square), 180, 'apple-touch-icon.png');
console.log('icons written');
