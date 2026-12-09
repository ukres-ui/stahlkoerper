/** Skeleton overlay on top of the camera picture (object-fit: contain). */
import { LM, SKELETON, type Landmark, type Measurement } from '../../domain/pose-geometry';

export function drawPose(
  canvas: HTMLCanvasElement,
  video: HTMLVideoElement,
  landmarks: Landmark[] | undefined,
  m: Measurement | undefined,
  flags: { depthAngle: number; badBody: boolean; flash: number },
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
  if (!landmarks || !video.videoWidth) return;
  // The picture is shown whole, so the skeleton matches exactly what the camera sees.
  const scale = Math.min(cw / video.videoWidth, ch / video.videoHeight);
  const ox = (cw - video.videoWidth * scale) / 2;
  const oy = (ch - video.videoHeight * scale) / 2;
  const point = (i: number) => {
    const p = landmarks[i];
    if (!p || (p.visibility ?? 1) < 0.35) return undefined;
    return { x: p.x * video.videoWidth * scale + ox, y: p.y * video.videoHeight * scale + oy };
  };

  const side = m ? LM[m.side] : undefined;
  const active = new Set<number>(side ? Object.values(side) : []);
  ctx.lineCap = 'round';
  for (const [a, b] of SKELETON) {
    const p = point(a);
    const q = point(b);
    if (!p || !q) continue;
    const near = active.has(a) && active.has(b);
    const torso = near && side && ((a === side.shoulder && b === side.hip) || (a === side.hip && b === side.knee));
    ctx.strokeStyle = torso && flags.badBody ? '#ff6470' : near ? '#4fcf9a' : 'rgba(238,242,247,0.35)';
    ctx.lineWidth = near ? 5 : 2.5;
    ctx.shadowColor = ctx.strokeStyle;
    ctx.shadowBlur = near ? 12 : 0;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(q.x, q.y);
    ctx.stroke();
  }
  ctx.shadowBlur = 0;
  for (const i of active) {
    const p = point(i);
    if (!p) continue;
    ctx.fillStyle = '#eef2f7';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Elbow gauge: shows how far down the arm is.
  if (side && m) {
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
