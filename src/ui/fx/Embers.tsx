/** Slow rising embers behind the home screen hero, like above a forge. */
import { useEffect, useRef } from 'preact/hooks';

interface Ember {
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
    const resize = () => {
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    };
    resize();
    const spawn = (anywhere = false): Ember => ({
      x: Math.random() * width,
      y: anywhere ? Math.random() * height : height + 6,
      r: 0.6 + Math.random() * 1.9,
      speed: 0.18 + Math.random() * 0.5,
      sway: 4 + Math.random() * 14,
      phase: Math.random() * Math.PI * 2,
      life: 0.5 + Math.random() * 0.5,
    });
    const embers = Array.from({ length: Math.round(count * intensity) }, () => spawn(true));
    let frame = 0;
    let visible = true;
    const observer = new IntersectionObserver((e) => (visible = !!e[0]?.isIntersecting));
    observer.observe(canvas);
    const sizes = new ResizeObserver(resize);
    sizes.observe(canvas);
    let last = performance.now();
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      if (!visible || document.visibilityState !== 'visible') return;
      const dt = Math.min(3, (now - last) / 16.67);
      last = now;
      ctx.clearRect(0, 0, width, height);
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < embers.length; i++) {
        const e = embers[i]!;
        e.y -= e.speed * dt;
        const x = e.x + Math.sin(now / 900 + e.phase) * e.sway;
        const fade = Math.max(0, Math.min(1, (e.y / height) * 1.4)) * e.life;
        if (e.y < -6) embers[i] = spawn();
        ctx.fillStyle = `rgba(255,${Math.round(110 + 80 * fade)},61,${0.16 * fade})`;
        ctx.beginPath();
        ctx.arc(x, e.y, e.r * 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgba(255,${Math.round(150 + 90 * fade)},110,${0.85 * fade})`;
        ctx.beginPath();
        ctx.arc(x, e.y, e.r, 0, Math.PI * 2);
        ctx.fill();
      }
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
