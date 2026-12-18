/** Skeleton overlay on top of the camera picture (object-fit: contain). */
import { BONES, DOTS, LM, type Landmark, type Measurement } from '../../domain/pose-geometry';
import { OneEuro } from '../../domain/rep-counter';

export interface DrawnPoint {
  x: number;
  y: number;
  /** Visibility 0..1, fading while a joint is lost. */
  v: number;
}

const HOLD_MS = 450;

/**
 * Smooths the landmarks for drawing only (the counter has its own filters) so the skeleton does not
 * flicker, and keeps a lost joint on screen for a moment, fading out, instead of letting it vanish.
 */
export class PoseSmoother {
  private readonly fx: OneEuro[] = [];
  private readonly fy: OneEuro[] = [];
  private last: ({ x: number; y: number; v: number; t: number } | undefined)[] = [];

  smooth(lm: Landmark[] | undefined, width: number, height: number, t: number): (DrawnPoint | undefined)[] {
    const out: (DrawnPoint | undefined)[] = [];
    for (let i = 0; i < 33; i++) {
      const p = lm?.[i];
      const v = p?.visibility ?? 0;
      const previous = this.last[i];
      if (p && v >= 0.15) {
        this.fx[i] ??= new OneEuro(1.6, 0.015);
        this.fy[i] ??= new OneEuro(1.6, 0.015);
        // A joint that was gone for a while jumps to its new place instead of sliding there.
        if (!previous || t - previous.t > 300) {
          this.fx[i]!.reset();
          this.fy[i]!.reset();
        }
        const x = this.fx[i]!.next(p.x * width, t);
        const y = this.fy[i]!.next(p.y * height, t);
        this.last[i] = { x, y, v, t };
        out[i] = { x, y, v };
      } else if (previous && t - previous.t < HOLD_MS) {
        out[i] = { x: previous.x, y: previous.y, v: previous.v * (1 - (t - previous.t) / HOLD_MS) * 0.6 };
      } else {
        out[i] = undefined;
      }
    }
    return out;
  }

  reset() {
    this.last = [];
    for (const f of [...this.fx, ...this.fy]) f?.reset();
  }
}

export interface DrawFlags {
  depthAngle: number;
  badBody: boolean;
  flash: number;
  /** Show the elbow angle (while counting). */
  bar: boolean;
  /** The canvas is mirrored by CSS (front camera): numbers are turned back so they stay readable. */
  mirrored?: boolean;
}

const fade = (v: number) => Math.max(0.25, Math.min(1, (v - 0.15) / 0.45));

/**
 * The two colours of the skeleton, read from the style variables through the canvas element (its text colour and
 * `--red`) and kept until the theme changes. The camera screens set `--text` to white in both themes.
 */
let inkCache: { key: string; ink: string; warn: string } | undefined;
export function inkColors(canvas: HTMLCanvasElement): { ink: string; warn: string } {
  const key = `${document.documentElement.dataset.theme ?? ''}`;
  if (inkCache?.key !== key || !inkCache.ink) {
    const style = getComputedStyle(canvas);
    inkCache = { key, ink: style.color, warn: style.getPropertyValue('--red').trim() || style.color };
  }
  return inkCache;
}

/**
 * Draws the thin white skeleton. All lines use the text colour of the canvas (set in CSS from
 * the style variables) and differ only in opacity: fully white when the depth that counts is reached, grey before.
 * Only a hanging or piked body line uses the warning colour.
 */
export function drawPose(
  canvas: HTMLCanvasElement,
  video: HTMLVideoElement,
  points: (DrawnPoint | undefined)[] | undefined,
  m: Measurement | undefined,
  flags: DrawFlags,
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const cw = canvas.clientWidth;
  const ch = canvas.clientHeight;
  if (canvas.width !== Math.round(cw * ratio)) canvas.width = Math.round(cw * ratio);
  if (canvas.height !== Math.round(ch * ratio)) canvas.height = Math.round(ch * ratio);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, cw, ch);
  if (!video.videoWidth) return;
  // The picture is shown whole, so the skeleton matches exactly what the camera sees.
  const scale = Math.min(cw / video.videoWidth, ch / video.videoHeight);
  const ox = (cw - video.videoWidth * scale) / 2;
  const oy = (ch - video.videoHeight * scale) / 2;

  if (!points) return;
  const point = (i: number) => {
    const p = points[i];
    return p ? { x: p.x * scale + ox, y: p.y * scale + oy, v: p.v } : undefined;
  };
  const faced = m?.view === 'front' || m?.view === 'back';
  const side = m ? LM[m.side] : undefined;
  const active = new Set<number>(faced ? [11, 12, 13, 14, 15, 16, 0] : side ? Object.values(side) : []);
  const reached = !!m && m.elbow <= flags.depthAngle;
  const { ink, warn: warnInk } = inkColors(canvas);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const bone of BONES) {
    const p = point(bone.a);
    const q = point(bone.b);
    if (!p || !q) continue;
    const near = bone.part === 'body' && active.has(bone.a) && active.has(bone.b);
    const torso = !faced && near && side && ((bone.a === side.shoulder && bone.b === side.hip) || (bone.a === side.hip && bone.b === side.knee));
    const alpha = Math.min(fade(p.v), fade(q.v));
    const warn = !!torso && flags.badBody;
    ctx.strokeStyle = warn ? warnInk : ink;
    // The counted arm and body line are the strong ones; "reached" makes them fully white, before that they are grey.
    ctx.globalAlpha = near ? alpha * (reached || !flags.bar ? 1 : 0.6) : alpha * (bone.part === 'body' ? 0.34 : 0.26);
    ctx.lineWidth = (near ? 2.6 : 1.4) * (1 + flags.flash * 0.7);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(q.x, q.y);
    ctx.stroke();
  }
  ctx.fillStyle = ink;
  ctx.strokeStyle = ink;
  for (const i of DOTS) {
    const p = point(i);
    if (!p) continue;
    const isActive = active.has(i);
    const alpha = fade(p.v);
    const face = i <= 8;
    ctx.globalAlpha = alpha * (isActive ? (reached || !flags.bar ? 1 : 0.7) : 0.5);
    ctx.beginPath();
    ctx.arc(p.x, p.y, isActive ? 4 : face ? 1.8 : 2.6, 0, Math.PI * 2);
    ctx.fill();
    if (p.v < 0.3) {
      // A joint that is only guessed gets a thin ring, so it is clear which points are reliable.
      ctx.globalAlpha = alpha * 0.5;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 8, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // The elbow angle as a small number beside the joint (only when the count follows the real elbow).
  if (flags.bar && m && m.source === 'arm' && !faced && side) {
    const elbow = point(side.elbow);
    if (elbow) {
      ctx.save();
      ctx.translate(elbow.x, elbow.y);
      if (flags.mirrored) ctx.scale(-1, 1);
      ctx.globalAlpha = reached ? 1 : 0.7;
      ctx.fillStyle = ink;
      ctx.font = '500 13px "Inter Variable", system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(`${Math.round(m.elbow)}°`, 10, 20);
      ctx.restore();
    }
  }
  ctx.globalAlpha = 1;
}
