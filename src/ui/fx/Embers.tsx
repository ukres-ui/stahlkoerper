/** Slow rising dust behind a hero: tiny dots in the text colour (white on black, black on white), very faint. */
import { useEffect, useRef } from 'preact/hooks';
import { cssVar } from './ink';

interface Mote {
  x: number;
  y: number;
  r: number;
  speed: number;
  sway: number;
  phase: number;
  life: number;
}

export function Embers({ count = 26, intensity = 1 }: { count?: number; intensity?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    if (document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let width = 0;
    let height = 0;
    let colour = cssVar('--text');
    const resize = () => {
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      colour = cssVar('--text');
    };
    resize();
    const spawn = (anywhere = false): Mote => ({
      x: Math.random() * width,
      y: anywhere ? Math.random() * height : height + 6,
      r: 0.5 + Math.random() * 1.1,
      speed: 0.12 + Math.random() * 0.32,
      sway: 3 + Math.random() * 9,
      phase: Math.random() * Math.PI * 2,
      life: 0.4 + Math.random() * 0.6,
    });
    const motes = Array.from({ length: Math.max(3, Math.round(count * 0.6 * intensity)) }, () => spawn(true));
    let frame = 0;
    let visible = true;
    let ticks = 0;
    const observer = new IntersectionObserver((e) => (visible = !!e[0]?.isIntersecting));
    observer.observe(canvas);
    const sizes = new ResizeObserver(resize);
    sizes.observe(canvas);
    let last = performance.now();
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      if (!visible || document.visibilityState !== 'visible') return;
      // The theme can change while this runs.
      if (++ticks % 90 === 0) colour = cssVar('--text');
      const dt = Math.min(3, (now - last) / 16.67);
      last = now;
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = colour;
      for (let i = 0; i < motes.length; i++) {
        const m = motes[i]!;
        m.y -= m.speed * dt;
        const x = m.x + Math.sin(now / 1200 + m.phase) * m.sway;
        const fade = Math.max(0, Math.min(1, (m.y / height) * 1.4)) * m.life;
        if (m.y < -6) motes[i] = spawn();
        ctx.globalAlpha = 0.4 * fade;
        ctx.beginPath();
        ctx.arc(x, m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      sizes.disconnect();
    };
  }, [count, intensity]);
  return <canvas ref={ref} class="embers" aria-hidden="true" />;
}
