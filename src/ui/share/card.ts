/** Share pictures (1080 × 1350) drawn on a canvas, entirely on the device. */
import { share as text, progress } from '../../i18n/de';
import { longDay, num } from '../../i18n/format';
import { toDayKey } from '../../domain/dates';
import { saveFiles } from './save';

const W = 1080;
const H = 1350;
const DISPLAY = '"Barlow Condensed", "Arial Narrow", sans-serif';
const BODY = 'Barlow, system-ui, sans-serif';

async function canvasWithFonts(): Promise<{ canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D }> {
  try {
    await Promise.all([document.fonts.load(`700 300px ${DISPLAY}`), document.fonts.load(`500 40px ${BODY}`)]);
  } catch {
    /* system fonts are fine */
  }
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#181e27');
  bg.addColorStop(1, '#0b0e13');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  // Heat from below.
  const heat = ctx.createRadialGradient(W / 2, H + 120, 60, W / 2, H + 120, 900);
  heat.addColorStop(0, 'rgba(255,107,61,0.45)');
  heat.addColorStop(1, 'rgba(255,107,61,0)');
  ctx.fillStyle = heat;
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 90; i++) {
    const x = (i * 397) % W;
    const y = H - ((i * 211) % 620);
    ctx.fillStyle = `rgba(255,${150 + ((i * 37) % 90)},110,${0.15 + ((i * 13) % 50) / 100})`;
    ctx.beginPath();
    ctx.arc(x, y, 1.5 + (i % 4), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.textAlign = 'center';
  return { canvas, ctx };
}

function write(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, size: number, color: string, family = DISPLAY, weight = 700) {
  ctx.font = `${weight} ${size}px ${family}`;
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
}

function ring(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, ratio: number) {
  ctx.lineWidth = 34;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#2d3745';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#ff6b3d';
  ctx.shadowColor = '#ff6b3d';
  ctx.shadowBlur = 50;
  ctx.beginPath();
  ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.01, Math.min(1, ratio)));
  ctx.stroke();
  ctx.shadowBlur = 0;
}

async function send(canvas: HTMLCanvasElement, name: string) {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) return;
  await saveFiles([new File([blob], name, { type: 'image/png' })], text.title);
}

function footer(ctx: CanvasRenderingContext2D) {
  write(ctx, longDay(toDayKey(new Date())), W / 2, H - 120, 40, '#9eabbc', BODY, 500);
  write(ctx, text.footer, W / 2, H - 60, 40, '#eef2f7', BODY, 600);
}

export async function shareRecordCard(record: number, camera: boolean) {
  const { canvas, ctx } = await canvasWithFonts();
  write(ctx, text.title, W / 2, 150, 90, '#eef2f7');
  ring(ctx, W / 2, 620, 360, record / 100);
  write(ctx, num(record), W / 2, 730, 330, '#ffffff');
  write(ctx, text.pushups, W / 2, 815, 56, '#9eabbc', BODY, 600);
  write(ctx, text.record, W / 2, 1090, 70, '#ff6b3d');
  write(ctx, camera ? progress.camera : progress.self, W / 2, 1150, 36, '#9eabbc', BODY, 500);
  footer(ctx);
  await send(canvas, 'stahlkoerper-rekord.png');
}

export async function shareWeekCard(week: { pushups: number; days: number; minutes: number; record: number }) {
  const { canvas, ctx } = await canvasWithFonts();
  write(ctx, text.weekTitle, W / 2, 160, 100, '#eef2f7');
  ring(ctx, W / 2, 500, 250, week.record / 100);
  write(ctx, num(week.record), W / 2, 575, 220, '#ffffff');
  write(ctx, progress.record, W / 2, 640, 36, '#9eabbc', BODY, 500);
  const cells: [string, string][] = [
    [num(week.pushups), text.pushups],
    [num(week.days), text.days],
    [num(week.minutes), text.minutes],
  ];
  cells.forEach(([value, label], i) => {
    const x = (W / 3) * i + W / 6;
    write(ctx, value, x, 980, 130, '#ff6b3d');
    write(ctx, label, x, 1040, 36, '#9eabbc', BODY, 500);
  });
  footer(ctx);
  await send(canvas, 'stahlkoerper-woche.png');
}

/** The same picture for a week, a month or a year: a title, the period, the record ring and three figures. */
export async function shareReportCard(card: { title: string; range: string; record: number; cells: [string, string][] }) {
  const { canvas, ctx } = await canvasWithFonts();
  write(ctx, card.title, W / 2, 160, 100, '#eef2f7');
  write(ctx, card.range, W / 2, 225, 44, '#9eabbc', BODY, 500);
  ring(ctx, W / 2, 560, 240, card.record / 100);
  write(ctx, num(card.record), W / 2, 635, 210, '#ffffff');
  write(ctx, progress.record, W / 2, 700, 36, '#9eabbc', BODY, 500);
  card.cells.slice(0, 3).forEach(([value, label], i) => {
    const x = (W / 3) * i + W / 6;
    write(ctx, value, x, 1020, value.length > 5 ? 100 : 130, '#ff6b3d');
    write(ctx, label, x, 1080, 36, '#9eabbc', BODY, 500);
  });
  footer(ctx);
  await send(canvas, 'stahlkoerper-bericht.png');
}

/** The figures of the "Stahl-Bilanz" as one card. */
export interface StoryCard {
  title: string;
  name: string;
  level: number;
  /** Level and rank name in words. */
  rank: string;
  /** Up to six figures: value and label. */
  cells: [string, string][];
  /** Extra line under the figures, for example the arena rank. */
  line?: string;
}

/** A plate with two cut corners, the shape of the forged panels. */
function plate(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, cut: number) {
  ctx.beginPath();
  ctx.moveTo(x + cut, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + h - cut);
  ctx.lineTo(x + w - cut, y + h);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x, y + cut);
  ctx.closePath();
}

/** Drawn ahead of the tap, so sharing starts at once. */
export async function drawStoryCard(card: StoryCard): Promise<HTMLCanvasElement> {
  const { canvas, ctx } = await canvasWithFonts();
  write(ctx, card.title, W / 2, 130, 96, '#eef2f7');
  write(ctx, card.name, W / 2, 195, 46, '#ffa15c', BODY, 600);

  // Level as a forged hexagon.
  const cy = 358;
  const hex = (r: number) => {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 2;
      ctx[i ? 'lineTo' : 'moveTo'](W / 2 + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    ctx.closePath();
  };
  const metal = ctx.createLinearGradient(W / 2 - 120, cy - 120, W / 2 + 120, cy + 120);
  metal.addColorStop(0, '#ffa15c');
  metal.addColorStop(1, '#c9431a');
  ctx.shadowColor = '#ff6b3d';
  ctx.shadowBlur = 60;
  ctx.fillStyle = metal;
  hex(128);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#181e27';
  hex(106);
  ctx.fill();
  write(ctx, num(card.level), W / 2, cy + 48, 140, '#ffffff');
  write(ctx, card.rank, W / 2, 540, 48, '#eef2f7', BODY, 600);

  card.cells.slice(0, 6).forEach(([value, label], i, all) => {
    // A single plate in the last row sits in the middle.
    const alone = i === all.length - 1 && i % 2 === 0;
    const x = alone ? W / 2 - 235 : i % 2 ? W / 2 + 12 : 58;
    const y = 580 + Math.floor(i / 2) * 176;
    ctx.fillStyle = 'rgba(34,43,55,0.92)';
    plate(ctx, x, y, 470, 160, 30);
    ctx.fill();
    ctx.fillStyle = '#ff6b3d';
    ctx.fillRect(x + 30, y, 90, 6);
    write(ctx, value, x + 235, y + 102, value.length > 7 ? 84 : 100, '#ffffff');
    write(ctx, label, x + 235, y + 142, 32, '#9eabbc', BODY, 500);
  });
  if (card.line) write(ctx, card.line, W / 2, 1155, 42, '#ffa15c', BODY, 600);
  footer(ctx);
  return canvas;
}

export const shareStoryCard = (canvas: HTMLCanvasElement) => send(canvas, 'stahlkoerper-bilanz.png');
