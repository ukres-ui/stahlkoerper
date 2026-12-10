/** Sparks and iron hits of the chest opening. */
import { audioContext, playBuffer, unlockAudio } from '../../services/audio';

export const calm = () => document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches;

/** `x` and `y` are percent of the host; `spread` and `rise` in pixels. Plain spans, removed when done. */
export function sparks(host: HTMLElement | null, count: number, x: number, y: number, spread: number, rise: number) {
  if (!host || calm()) return;
  for (let i = 0; i < count; i++) {
    const p = document.createElement('i');
    p.className = 'loot-spark';
    p.style.left = `${x + (Math.random() - 0.5) * 10}%`;
    p.style.top = `${y + (Math.random() - 0.5) * 6}%`;
    p.style.setProperty('--dx', `${(Math.random() - 0.5) * 2 * spread}px`);
    p.style.setProperty('--dy', `${-rise * (0.5 + Math.random() * 0.8)}px`);
    p.style.setProperty('--s', `${0.7 + Math.random() * 0.8}`);
    p.style.animationDelay = `${i * 28}ms`;
    p.addEventListener('animationend', () => p.remove());
    host.appendChild(p);
  }
}

/** Iron hit on a chest, higher with every tap. */
export function clank(step: number) {
  unlockAudio();
  const ctx = audioContext();
  if (!ctx) return;
  const rate = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, Math.ceil(0.22 * rate), rate);
  const data = buffer.getChannelData(0);
  const f = 340 + step * 130;
  for (let i = 0; i < data.length; i++) {
    const t = i / rate;
    const p = i / data.length;
    data[i] = (Math.sin(2 * Math.PI * f * t) + 0.6 * Math.sin(2 * Math.PI * f * 2.76 * t) + (p < 0.06 ? Math.random() - 0.5 : 0)) * 0.17 * (1 - p) ** 3;
  }
  playBuffer(buffer);
}
