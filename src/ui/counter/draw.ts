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
  /** Show the depth bar (while counting). */
  bar: boolean;
}

const fade = (v: number) => Math.max(0.25, Math.min(1, (v - 0.15) / 0.45));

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

  if (points) {
    const point = (i: number) => {
      const p = points[i];
      return p ? { x: p.x * scale + ox, y: p.y * scale + oy, v: p.v } : undefined;
    };
    const faced = m?.view === 'front' || m?.view === 'back';
    const side = m ? LM[m.side] : undefined;
    const active = new Set<number>(faced ? [11, 12, 13, 14, 15, 16, 0] : side ? Object.values(side) : []);
    ctx.lineCap = 'round';
    for (const bone of BONES) {
      const p = point(bone.a);
      const q = point(bone.b);
      if (!p || !q) continue;
      const near = bone.part === 'body' && active.has(bone.a) && active.has(bone.b);
      const torso = !faced && near && side && ((bone.a === side.shoulder && bone.b === side.hip) || (bone.a === side.hip && bone.b === side.knee));
      const alpha = Math.min(fade(p.v), fade(q.v));
      const color = torso && flags.badBody ? '255,100,112' : near ? '79,207,154' : bone.part === 'body' ? '238,242,247' : '170,205,230';
      ctx.strokeStyle = `rgba(${color},${near ? alpha : alpha * (bone.part === 'body' ? 0.55 : 0.7)})`;
      ctx.lineWidth = near ? 5 : bone.part === 'body' ? 3 : 2;
      ctx.shadowColor = `rgba(${color},${alpha})`;
      ctx.shadowBlur = near ? 12 : 0;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(q.x, q.y);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
    for (const i of DOTS) {
      const p = point(i);
      if (!p) continue;
      const isActive = active.has(i);
      const alpha = fade(p.v);
      const face = i <= 8;
      ctx.fillStyle = `rgba(238,242,247,${alpha})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, isActive ? 5.5 : face ? 2.5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
      if (p.v < 0.3) {
        // A joint that is only guessed gets a thin ring, so it is clear which points are reliable.
        ctx.strokeStyle = `rgba(255,107,61,${alpha})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 8, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Elbow gauge: shows how far down the arm is (only when the count follows the real elbow).
    if (m && m.source === 'arm' && !faced && side) {
      const elbow = point(side.elbow);
      if (elbow) {
        const depth = Math.max(0, Math.min(1, (165 - m.elbow) / (165 - flags.depthAngle)));
        const reached = m.elbow <= flags.depthAngle;
        ctx.lineWidth = 6;
        ctx.strokeStyle = 'rgba(15,19,25,0.55)';
        ctx.beginPath();
        ctx.arc(elbow.x, elbow.y, 22, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = reached ? '#4fcf9a' : '#ff6b3d';
        ctx.beginPath();
        ctx.arc(elbow.x, elbow.y, 22, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * depth);
        ctx.stroke();
        if (flags.flash > 0) {
          ctx.strokeStyle = `rgba(79,207,154,${flags.flash})`;
          ctx.beginPath();
          ctx.arc(elbow.x, elbow.y, 22 + (1 - flags.flash) * 46, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }
  }

  // Depth bar at the left edge: the fill grows downwards with the movement, the line marks the depth that counts.
  if (flags.bar && m) {
    const top = 165;
    const bottom = 75;
    const frac = (angle: number) => Math.max(0, Math.min(1, (top - angle) / (top - bottom)));
    const barH = Math.min(ch * 0.4, 220);
    const x = Math.max(10, ox + 10);
    const y = oy + (ch - 2 * oy) * 0.5 - barH / 2;
    const reached = m.elbow <= flags.depthAngle;
    ctx.fillStyle = 'rgba(15,19,25,0.55)';
    ctx.beginPath();
    ctx.roundRect(x, y, 12, barH, 6);
    ctx.fill();
    ctx.fillStyle = reached ? '#4fcf9a' : '#ff6b3d';
    ctx.beginPath();
    ctx.roundRect(x, y, 12, Math.max(6, barH * frac(m.elbow)), 6);
    ctx.fill();
    const line = y + barH * frac(flags.depthAngle);
    ctx.strokeStyle = '#eef2f7';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - 4, line);
    ctx.lineTo(x + 16, line);
    ctx.stroke();
    if (flags.flash > 0) {
      ctx.strokeStyle = `rgba(79,207,154,${flags.flash})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(x - 3, y - 3, 18, barH + 6, 8);
      ctx.stroke();
    }
  }
}
