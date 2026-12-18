/**
 * Share pictures (1080 × 1350) drawn on a canvas, entirely on the device. Version 2, "Tinte": black or white like the
 * app's current look, one huge thin number (Inter 200), a line of narrator voice (Newsreader italic), hairlines and the
 * small logo. All colours come from the theme variables.
 */
import { LOGO_ARC, LOGO_ARC_WIDTH, LOGO_DOT, LOGO_DOT_R, LOGO_RING, LOGO_S, LOGO_TRACK_OPACITY, LOGO_TRACK_WIDTH } from '../components/logo-art';
import { share as text, progress } from '../../i18n/de';
import { feiern } from '../../i18n/feiern.v2.de';
import { longDay, num } from '../../i18n/format';
import { toDayKey } from '../../domain/dates';
import { ink, type Ink } from '../fx/ink';
import { saveFiles } from './save';

const W = 1080;
const H = 1350;
const PAD = 90;
/** The families as defined by @font-face in design/fonts.css. */
const SANS = '"Inter Variable", system-ui, -apple-system, "Segoe UI", sans-serif';
const VOICE = 'Newsreader, Georgia, "Times New Roman", serif';

interface Paper {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  c: Ink;
}

async function paper(): Promise<Paper> {
  try {
    await Promise.all([
      document.fonts.load(`200 300px ${SANS}`),
      document.fonts.load(`400 40px ${SANS}`),
      document.fonts.load(`600 40px ${SANS}`),
      document.fonts.load(`italic 400 40px ${VOICE}`),
    ]);
  } catch {
    /* system fonts are fine */
  }
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const c = ink();
  ctx.fillStyle = c.bg;
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  return { canvas, ctx, c };
}

interface Style {
  size: number;
  weight?: number;
  family?: string;
  italic?: boolean;
  color: string;
  align?: CanvasTextAlign;
  /** In em, for the big thin numerals. */
  spacing?: number;
  /** Shrinks the text until it fits this width. */
  fit?: number;
}

/** Writes one line of text. Returns the size that was used. */
function write(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, style: Style): number {
  const { weight = 400, family = SANS, italic, color, align = 'center', spacing = 0, fit } = style;
  let size = style.size;
  const apply = () => {
    ctx.font = `${italic ? 'italic ' : ''}${weight} ${size}px ${family}`;
    // Letter spacing is not in every browser; without it the text is a little wider, which is fine.
    (ctx as unknown as { letterSpacing: string }).letterSpacing = spacing ? `${(spacing * size).toFixed(1)}px` : '0px';
  };
  apply();
  if (fit) {
    while (size > 24 && ctx.measureText(value).width > fit) {
      size -= 6;
      apply();
    }
  }
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.fillText(value, x, y);
  (ctx as unknown as { letterSpacing: string }).letterSpacing = '0px';
  return size;
}

const hero = (ctx: CanvasRenderingContext2D, value: string, y: number, color: string, size = 520) =>
  write(ctx, value, W / 2, y, { size, weight: 200, spacing: -0.04, color, fit: W - 2 * PAD - 60 });

function rule(ctx: CanvasRenderingContext2D, y: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(PAD, y, W - 2 * PAD, 2);
}

/** The app mark in a box of `size` px, same drawing as components/Logo.tsx (it uses the same geometry). */
function logo(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color: string) {
  const k = size / 48;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = 'round';
  ctx.globalAlpha = LOGO_TRACK_OPACITY;
  ctx.lineWidth = LOGO_TRACK_WIDTH;
  ctx.beginPath();
  ctx.arc(24, 24, LOGO_RING, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.lineWidth = LOGO_ARC_WIDTH;
  ctx.stroke(new Path2D(LOGO_ARC));
  ctx.beginPath();
  ctx.arc(LOGO_DOT[0], LOGO_DOT[1], LOGO_DOT_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.fill(new Path2D(LOGO_S));
  ctx.restore();
}

/** Logo and name on top, a hairline under them. */
function header(p: Paper) {
  logo(p.ctx, PAD, 76, 64, p.c.text);
  write(p.ctx, text.title, PAD + 88, 121, { size: 36, weight: 600, spacing: -0.02, color: p.c.text, align: 'left' });
  rule(p.ctx, 176, p.c.line);
}

/** A hairline, the date and the sentence "Gezählt mit Stahlkörper" at the bottom. */
function footer(p: Paper) {
  rule(p.ctx, 1210, p.c.line);
  write(p.ctx, text.footer, PAD, 1280, { size: 32, color: p.c.muted, align: 'left' });
  write(p.ctx, longDay(toDayKey(new Date())), W - PAD, 1280, { size: 32, color: p.c.muted, align: 'right' });
}

/** Three figures in a row with hairlines between them. */
function trio(p: Paper, cells: [string, string][], y: number) {
  const { ctx, c } = p;
  const shown = cells.slice(0, 3);
  const width = (W - 2 * PAD) / shown.length;
  shown.forEach(([value, label], i) => {
    const x = PAD + width * i + width / 2;
    write(ctx, value, x, y, { size: 112, weight: 200, spacing: -0.04, color: c.text, fit: width - 40 });
    write(ctx, label, x, y + 52, { size: 30, color: c.muted, fit: width - 30 });
    if (i > 0) {
      ctx.fillStyle = c.line;
      ctx.fillRect(PAD + width * i, y - 100, 2, 170);
    }
  });
}

/** The way to 100: a hairline with a tick every ten and a dot where the record stands. */
function wayTo100(p: Paper, record: number, y: number) {
  const { ctx, c } = p;
  const x0 = PAD + 40;
  const x1 = W - PAD - 40;
  const at = (n: number) => x0 + ((x1 - x0) * Math.min(100, Math.max(0, n))) / 100;
  ctx.fillStyle = c.lineStrong;
  ctx.fillRect(x0, y - 1, x1 - x0, 2);
  ctx.fillStyle = c.text;
  ctx.fillRect(x0, y - 2, at(record) - x0, 4);
  for (let n = 0; n <= 100; n += 10) ctx.fillRect(at(n) - 1, y - (n <= record ? 12 : 8), 2, n <= record ? 24 : 16);
  ctx.beginPath();
  ctx.arc(at(record), y, 13, 0, Math.PI * 2);
  ctx.fillStyle = c.bg;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = c.text;
  ctx.stroke();
  write(ctx, '0', x0, y + 62, { size: 28, color: c.muted, align: 'left' });
  write(ctx, feiern.card.tickLabel, x1, y + 62, { size: 28, color: c.muted, align: 'right' });
}

async function send(canvas: HTMLCanvasElement, name: string) {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) return;
  await saveFiles([new File([blob], name, { type: 'image/png' })], text.title);
}

export async function shareRecordCard(record: number, camera: boolean) {
  const p = await paper();
  header(p);
  write(p.ctx, feiern.card.recordKicker, W / 2, 380, { size: 54, italic: true, family: VOICE, color: p.c.muted });
  hero(p.ctx, num(record), 830, p.c.text);
  write(p.ctx, feiern.card.recordUnit, W / 2, 915, { size: 42, color: p.c.muted });
  wayTo100(p, record, 1010);
  write(p.ctx, feiern.card.recordLine(camera), W / 2, 1160, { size: 46, italic: true, family: VOICE, color: p.c.text });
  footer(p);
  await send(p.canvas, 'stahlkoerper-rekord.png');
}

export async function shareWeekCard(week: { pushups: number; days: number; minutes: number; record: number }) {
  const p = await paper();
  header(p);
  write(p.ctx, feiern.card.weekKicker, W / 2, 360, { size: 54, italic: true, family: VOICE, color: p.c.muted });
  hero(p.ctx, num(week.pushups), 740, p.c.text, 440);
  write(p.ctx, feiern.card.weekUnit, W / 2, 822, { size: 42, color: p.c.muted });
  trio(
    p,
    [
      [num(week.days), text.days],
      [num(week.minutes), text.minutes],
      [num(week.record), progress.record],
    ],
    1010,
  );
  write(p.ctx, feiern.card.weekLine, W / 2, 1150, { size: 44, italic: true, family: VOICE, color: p.c.text });
  footer(p);
  await send(p.canvas, 'stahlkoerper-woche.png');
}

/** The same picture for a week, a month or a year: a title, the period, the record and three figures. */
export async function shareReportCard(card: { title: string; range: string; record: number; cells: [string, string][] }) {
  const p = await paper();
  header(p);
  write(p.ctx, card.title, W / 2, 340, { size: 54, italic: true, family: VOICE, color: p.c.muted });
  write(p.ctx, card.range, W / 2, 404, { size: 36, color: p.c.muted });
  hero(p.ctx, num(card.record), 810, p.c.text, 440);
  write(p.ctx, progress.record, W / 2, 892, { size: 42, color: p.c.muted });
  trio(p, card.cells, 1060);
  footer(p);
  await send(p.canvas, 'stahlkoerper-bericht.png');
}

/** The figures of the "Stahl-Bilanz" as one card. */
export interface StoryCard {
  title: string;
  name: string;
  level: number;
  /** Level and rank name in words. */
  rank: string;
  /** Up to six figures: value and label. The first one is the big one. */
  cells: [string, string][];
  /** Extra line under the figures, for example the arena rank. */
  line?: string;
}

/** Drawn ahead of the tap, so sharing starts at once. */
export async function drawStoryCard(card: StoryCard): Promise<HTMLCanvasElement> {
  const p = await paper();
  const { ctx, c } = p;
  header(p);
  write(ctx, card.name, W / 2, 290, { size: 50, italic: true, family: VOICE, color: c.muted, fit: W - 2 * PAD });
  write(ctx, card.title, W / 2, 366, { size: 64, weight: 600, spacing: -0.02, color: c.text });

  const [lead, ...rest] = card.cells;
  if (lead) {
    hero(ctx, lead[0], 690, c.text, 340);
    write(ctx, lead[1], W / 2, 758, { size: 40, color: c.muted });
  }
  write(ctx, card.rank, W / 2, 836, { size: 46, italic: true, family: VOICE, color: c.text, fit: W - 2 * PAD });
  if (card.line) write(ctx, card.line, W / 2, 886, { size: 32, color: c.muted, fit: W - 2 * PAD });

  // Up to five more figures in two rows of three.
  const grid = rest.slice(0, 5);
  const rows = Math.ceil(grid.length / 3);
  rule(ctx, 915, c.line);
  grid.forEach(([value, label], i) => {
    const row = Math.floor(i / 3);
    const inRow = Math.min(3, grid.length - row * 3);
    const width = (W - 2 * PAD) / inRow;
    const x = PAD + width * (i % 3) + width / 2;
    const y = 1015 + row * 134 + (rows === 1 ? 50 : 0);
    write(ctx, value, x, y, { size: 80, weight: 200, spacing: -0.04, color: c.text, fit: width - 36 });
    write(ctx, label, x, y + 38, { size: 27, color: c.muted, fit: width - 30 });
  });
  footer(p);
  return p.canvas;
}

export const shareStoryCard = (canvas: HTMLCanvasElement) => send(canvas, 'stahlkoerper-bilanz.png');
