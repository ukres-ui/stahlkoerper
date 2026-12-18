/**
 * Skeleton over the camera picture, thin and white. All lines use the text colour of the canvas
 * (set in CSS from the style variables); the form light only changes how strong they are:
 * good is fully white, warn and off are grey, bad switches to the warning colour.
 */
import { JOINT_INDEX, type JointName } from '../../domain/exercise-track/body';
import type { Light } from '../../domain/exercise-track/tracker';
import { inkColors, type DrawnPoint } from '../counter/draw';

/** How strong the skeleton is drawn for each form light. */
export const LIGHT_STRENGTH: Record<Light, number> = {
  good: 1,
  warn: 0.72,
  bad: 0.9,
  off: 0.5,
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
  const strength = LIGHT_STRENGTH[light];
  const unit = Math.max(2, Math.min(cw, ch) * 0.007);
  ctx.lineCap = 'round';
  const { ink, warn } = inkColors(canvas);
  ctx.strokeStyle = light === 'bad' ? warn : ink;
  for (const [a, b] of BONES) {
    const p = at(a);
    const q = at(b);
    if (!p || !q) continue;
    const far = a.endsWith(near === 'L' ? 'R' : 'L') && b.endsWith(near === 'L' ? 'R' : 'L');
    ctx.globalAlpha = Math.min(1, Math.min(p.v, q.v) * 1.4) * (far ? 0.3 : strength);
    ctx.lineWidth = unit * (far ? 0.7 : 1) * (1 + flash * 0.8);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(q.x, q.y);
    ctx.stroke();
  }
  ctx.fillStyle = ink;
  for (const name of Object.keys(JOINT_INDEX) as JointName[]) {
    const p = at(name);
    if (!p) continue;
    ctx.globalAlpha = Math.min(1, p.v * 1.4) * Math.max(0.5, strength);
    ctx.beginPath();
    ctx.arc(p.x, p.y, name === 'nose' ? unit * 1.6 : unit * 1.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}
