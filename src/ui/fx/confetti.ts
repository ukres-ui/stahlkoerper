/** Metal flakes and sparks for records and level ups, drawn on a temporary canvas. */
const COLORS = ['#ff6b3d', '#ffb066', '#f4c257', '#74b4ec', '#eef2f7', '#4fcf9a'];

interface Flake {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  angle: number;
  spin: number;
  color: string;
}

const reduced = () =>
  document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches;

export function confetti(options: { count?: number; durationMs?: number; origin?: 'bottom' | 'center' } = {}) {
  if (reduced()) return;
  const { count = 140, durationMs = 2600, origin = 'bottom' } = options;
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
    const speed = fromCenter ? 3 + Math.random() * 8 : 9 + Math.random() * 10;
    return {
      x: width * (fromCenter ? 0.5 : side),
      y: height * (fromCenter ? 0.38 : 1.02),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      w: 4 + Math.random() * 6,
      h: 7 + Math.random() * 9,
      angle: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 0.35,
      color: COLORS[i % COLORS.length]!,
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
      f.vy += 0.28 * dt;
      f.vx *= 0.985 ** dt;
      f.vy *= 0.99 ** dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.angle += f.spin * dt;
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.angle);
      ctx.fillStyle = f.color;
      ctx.fillRect(-f.w / 2, -f.h / 2, f.w, f.h * Math.abs(Math.cos(f.angle * 2)) + 1);
      ctx.restore();
    }
    if (age < durationMs) requestAnimationFrame(frame);
    else canvas.remove();
  };
  requestAnimationFrame(frame);
}
