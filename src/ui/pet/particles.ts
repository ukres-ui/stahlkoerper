/** Hearts, flames and eggshell that fly off the dragon. Plain spans, animated in pet.css, removed when done. */
export const calm = () => document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches;

export type Particle = 'heart' | 'flame' | 'spark' | 'shell';

/** `x` and `y` are percent of the host; `spread` and `rise` in pixels. */
export function emit(host: HTMLElement | null, kind: Particle, count: number, x: number, y: number, spread = 70, rise = 90) {
  if (!host || calm()) return;
  for (let i = 0; i < count; i++) {
    const p = document.createElement('i');
    p.className = `pet-p ${kind}`;
    p.style.left = `${x + (Math.random() - 0.5) * 10}%`;
    p.style.top = `${y + (Math.random() - 0.5) * 6}%`;
    p.style.setProperty('--dx', `${(Math.random() - 0.5) * 2 * spread}px`);
    p.style.setProperty('--dy', `${-rise * (0.5 + Math.random() * 0.8)}px`);
    p.style.setProperty('--r', `${(Math.random() - 0.5) * 200}deg`);
    p.style.setProperty('--s', `${0.7 + Math.random() * 0.8}`);
    p.style.animationDelay = `${i * 28}ms`;
    p.addEventListener('animationend', () => p.remove());
    host.appendChild(p);
  }
}
