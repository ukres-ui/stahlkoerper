/** Metal flakes and sparks for records and level ups, drawn on a temporary canvas. */
const COLORS = ['#ff6b3d', '#ffb066', '#f4c257', '#74b4ec', '#eef2f7', '#4fcf9a'];

/** Looks from the Schmiede. `steel` is the standard flakes. */
export type ConfettiStyle = 'steel' | 'sparks' | 'stars' | 'hearts' | 'gold';
const STYLES: Record<ConfettiStyle, { colors: string[]; shape: 'flake' | 'dot' | 'star' | 'heart' }> = {
  steel: { colors: COLORS, shape: 'flake' },
  sparks: { colors: ['#ff6b3d', '#ffa15c', '#ffd27a', '#fff1c9'], shape: 'dot' },
  stars: { colors: ['#ffd447', '#fff2a8', '#ffb347', '#ffffff'], shape: 'star' },
  hearts: { colors: ['#ff6fa5', '#ff9cc2', '#ff4d8d', '#ffd1e3'], shape: 'heart' },
  gold: { colors: ['#f2c14e', '#ffd981', '#c99a1f', '#fff4cf'], shape: 'flake' },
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
  w: number;
  h: number;
  angle: number;
  spin: number;
  color: string;
}

const reduced = () =>
  document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches;

export function confetti(options: { count?: number; durationMs?: number; origin?: 'bottom' | 'center'; style?: ConfettiStyle } = {}) {
  if (reduced()) return;
  const { count = 140, durationMs = 2600, origin = 'bottom' } = options;
  const chosen = options.style ?? ((document.documentElement.dataset.confetti as ConfettiStyle | undefined) || 'steel');
  const look = STYLES[chosen] ?? STYLES.steel;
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
      color: look.colors[i % look.colors.length]!,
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
      if (look.shape === 'dot') {
        ctx.shadowColor = f.color;
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(0, 0, f.w * 0.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (look.shape === 'star') star(ctx, f.h * 0.9);
      else if (look.shape === 'heart' && HEART) {
        ctx.scale(f.h * 0.9, f.h * 0.9);
        ctx.fill(HEART);
      } else ctx.fillRect(-f.w / 2, -f.h / 2, f.w, f.h * Math.abs(Math.cos(f.angle * 2)) + 1);
      ctx.restore();
    }
    if (age < durationMs) requestAnimationFrame(frame);
    else canvas.remove();
  };
  requestAnimationFrame(frame);
}
