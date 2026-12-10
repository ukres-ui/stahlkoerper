/** Skeleton over the camera picture, coloured by the form light so it reads from across the room. */
import { JOINT_INDEX, type JointName } from '../../domain/exercise-track/body';
import type { Light } from '../../domain/exercise-track/tracker';
import type { DrawnPoint } from '../counter/draw';

export const LIGHT_COLOR: Record<Light, string> = {
  good: '#4fcf9a',
  warn: '#f4c257',
  bad: '#ff6470',
  off: '#c3ccd9',
};

type Bone = [JointName, JointName];
const side = (h: 'L' | 'R'): Bone[] => [
  [`shoulder${h}`, `elbow${h}`],
  [`elbow${h}`, `wrist${h}`],
  [`shoulder${h}`, `hip${h}`],
  [`hip${h}`, `knee${h}`],
  [`knee${h}`, `ankle${h}`],
];
const BONES: Bone[] = [...side('L'), ...side('R'), ['shoulderL', 'shoulderR'], ['hipL', 'hipR']];

export function drawSkeleton(
  canvas: HTMLCanvasElement,
  video: HTMLVideoElement,
  points: (DrawnPoint | undefined)[],
  light: Light,
  near: 'L' | 'R',
  /** 1 right after a counted repetition, fading to 0. */
  flash: number,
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
  // The picture is shown whole, so the lines sit exactly on what the camera sees.
  const scale = Math.min(cw / video.videoWidth, ch / video.videoHeight);
  const ox = (cw - video.videoWidth * scale) / 2;
  const oy = (ch - video.videoHeight * scale) / 2;
  const at = (name: JointName) => {
    const p = points[JOINT_INDEX[name]];
    return p && p.v >= 0.2 ? { x: p.x * scale + ox, y: p.y * scale + oy, v: p.v } : undefined;
  };
  const color = LIGHT_COLOR[light];
  const unit = Math.max(3, Math.min(cw, ch) * 0.014);
  ctx.lineCap = 'round';
  for (const [a, b] of BONES) {
    const p = at(a);
    const q = at(b);
    if (!p || !q) continue;
    const far = a.endsWith(near === 'L' ? 'R' : 'L') && b.endsWith(near === 'L' ? 'R' : 'L');
    ctx.globalAlpha = Math.min(1, Math.min(p.v, q.v) * 1.4) * (far ? 0.45 : 0.95);
    // A dark edge keeps the line visible on bright floors, then the light colour on top.
    ctx.strokeStyle = 'rgba(5,7,10,0.55)';
    ctx.lineWidth = unit * (far ? 1 : 1.5) + 4;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(q.x, q.y);
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = unit * (far ? 1 : 1.5) * (1 + flash * 0.6);
    ctx.shadowColor = color;
    ctx.shadowBlur = far ? 0 : 10 + flash * 24;
    ctx.stroke();
    ctx.shadowBlur = 0;
  }
  for (const name of Object.keys(JOINT_INDEX) as JointName[]) {
    const p = at(name);
    if (!p) continue;
    ctx.globalAlpha = Math.min(1, p.v * 1.4);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(p.x, p.y, name === 'nose' ? unit * 1.7 : unit * 0.85, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}
