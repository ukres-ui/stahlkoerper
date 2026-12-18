/** Funken in flight: small quiet dots that travel from one place to another, for paying and for being paid. */
import '../design/story.css';

const calm = () => document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches;

type Spot = Element | { x: number; y: number };

const centre = (spot: Spot) => {
  if (!(spot instanceof Element)) return spot;
  const box = spot.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
};

/**
 * Lets `count` sparks fly on an arc from `from` to `to`. Resolves when the first ones land (or at once with
 * reduced motion), so the caller can time the impact.
 */
export function flyFunken(from: Spot, to: Spot, count = 10): Promise<void> {
  if (calm() || typeof document.body.animate !== 'function') return Promise.resolve();
  const a = centre(from);
  const b = centre(to);
  const travel = Math.hypot(b.x - a.x, b.y - a.y);
  // Longer ways take a little longer, never slow.
  const base = Math.min(620, 360 + travel * 0.5);
  for (let i = 0; i < count; i++) {
    const dot = document.createElement('span');
    dot.className = 'fx-fly';
    const size = 4 + Math.random() * 3;
    dot.style.cssText = `left:${a.x - size / 2}px;top:${a.y - size / 2}px;width:${size}px;height:${size}px`;
    document.body.appendChild(dot);
    const dx = b.x - a.x + (Math.random() - 0.5) * 26;
    const dy = b.y - a.y + (Math.random() - 0.5) * 14;
    // The arc bulges sideways, each spark a bit differently.
    const bend = (Math.random() - 0.3) * 90;
    const mx = dx * 0.45 + bend;
    const my = dy * 0.45 - 30 - Math.random() * 40;
    const animation = dot.animate(
      [
        { transform: 'translate(0,0) scale(0.4)', opacity: 0 },
        { transform: `translate(${mx * 0.35}px,${my * 0.5}px) scale(1.25)`, opacity: 1, offset: 0.18 },
        { transform: `translate(${mx}px,${my}px) scale(1)`, opacity: 1, offset: 0.55 },
        { transform: `translate(${dx}px,${dy}px) scale(0.5)`, opacity: 0.9 },
      ],
      { duration: base + Math.random() * 160, delay: i * 34, easing: 'cubic-bezier(0.45, 0, 0.3, 1)', fill: 'both' },
    );
    animation.onfinish = () => dot.remove();
    setTimeout(() => dot.remove(), 1600);
  }
  return new Promise((done) => setTimeout(done, base * 0.92));
}
