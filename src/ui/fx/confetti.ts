/**
 * Confetti for records and level ups, drawn on a temporary canvas: thin strokes and small squares in grey steps
 * (white and grey on black, black and grey on white), fewer and smaller than before. The looks from the Schmiede
 * keep their shapes (dots, stars, hearts) but share the same greys.
 */
import { greys } from './ink';

/** Looks from the Schmiede. `steel` is the standard strokes and squares. */
export type ConfettiStyle = 'steel' | 'sparks' | 'stars' | 'hearts' | 'gold';
type Shape = 'stroke' | 'square' | 'dot' | 'star' | 'heart';
const SHAPES: Record<ConfettiStyle, Shape[]> = {
  steel: ['stroke', 'stroke', 'square'],
  sparks: ['dot'],
  stars: ['star'],
  hearts: ['heart'],
  gold: ['stroke'],
};

const HEART = typeof Path2D === 'undefined' ? undefined : new Path2D('M0 0.9 C-1.6 -0.2 -1.3 -1.1 -0.5 -1.1 C-0.1 -1.1 0 -0.8 0 -0.6 C0 -0.8 0.1 -1.1 0.5 -1.1 C1.3 -1.1 1.6 -0.2 0 0.9 Z');

function star(ctx: CanvasRenderingContext2D, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? r : r * 0.45;
    const a = (Math.PI / 5) * i - Math.PI / 2;
    ctx[i === 0 ? 'moveTo' : 'lineTo'](Math.cos(a) * radius, Math.sin(a) * radius);
  }
  ctx.closePath();
  ctx.fill();
}

interface Flake {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Size of the piece: a stroke is `size` long and 1.5 thick, a square is `size` wide. */
  size: number;
  angle: number;
  spin: number;
  color: string;
  shape: Shape;
}

const reduced = () =>
  document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches;

export function confetti(options: { count?: number; durationMs?: number; origin?: 'bottom' | 'center'; style?: ConfettiStyle } = {}) {
  if (reduced()) return;
  const { count: asked = 140, durationMs = 2600, origin = 'bottom' } = options;
  const chosen = options.style ?? ((document.documentElement.dataset.confetti as ConfettiStyle | undefined) || 'steel');
  const shapes = SHAPES[chosen] ?? SHAPES.steel;
  const colors = greys();
  // Callers still ask for 60 to 180; calm means about a third of that.
  const count = Math.max(10, Math.round(asked * 0.35));
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:80';
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const width = window.innerWidth;
  const height = window.innerHeight;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.remove();
    return;
  }
  ctx.scale(ratio, ratio);

  const flakes: Flake[] = Array.from({ length: count }, (_, i) => {
    const fromCenter = origin === 'center';
    const side = i % 2 === 0 ? 0.12 : 0.88;
    const angle = fromCenter ? Math.random() * Math.PI * 2 : -Math.PI / 2 + (side < 0.5 ? 0.35 : -0.35) + (Math.random() - 0.5) * 0.7;
    const speed = fromCenter ? 2.5 + Math.random() * 6.5 : 10 + Math.random() * 9;
    return {
      x: width * (fromCenter ? 0.5 : side),
      y: height * (fromCenter ? 0.38 : 1.02),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: 6 + Math.random() * 8,
      angle: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 0.3,
      color: colors[i % colors.length]!,
      shape: shapes[i % shapes.length]!,
    };
  });

  const start = performance.now();
  let last = start;
  const frame = (now: number) => {
    const dt = Math.min(2.5, (now - last) / 16.67);
    last = now;
    const age = now - start;
    ctx.clearRect(0, 0, width, height);
    ctx.globalAlpha = Math.max(0, Math.min(1, (durationMs - age) / 600));
    for (const f of flakes) {
      f.vy += 0.26 * dt;
      f.vx *= 0.985 ** dt;
      f.vy *= 0.99 ** dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.angle += f.spin * dt;
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.angle);
      ctx.fillStyle = f.color;
      if (f.shape === 'dot') {
        ctx.beginPath();
        ctx.arc(0, 0, f.size * 0.22, 0, Math.PI * 2);
        ctx.fill();
      } else if (f.shape === 'star') star(ctx, f.size * 0.6);
      else if (f.shape === 'heart' && HEART) {
        ctx.scale(f.size * 0.6, f.size * 0.6);
        ctx.fill(HEART);
      } else if (f.shape === 'square') {
        // Turns over while it falls.
        const side = f.size * 0.4;
        const flat = Math.abs(Math.cos(f.angle * 2)) * 0.8 + 0.2;
        ctx.fillRect(-side / 2, (-side * flat) / 2, side, side * flat);
      } else ctx.fillRect(-f.size / 2, -0.75, f.size, 1.5);
      ctx.restore();
    }
    if (age < durationMs) requestAnimationFrame(frame);
    else canvas.remove();
  };
  requestAnimationFrame(frame);
}
