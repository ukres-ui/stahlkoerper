import '../design/story.css';

/** A few quiet dots where an important button was pressed: tiny, one colour, no glow (see .fx-dot in design/story.css). */
export function burstAt(x: number, y: number, count = 10) {
  if (!x && !y) return;
  const root = document.documentElement;
  if (root.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  // Callers ask for 8 to 30; the calm version needs far fewer to be seen.
  const dots = Math.max(4, Math.min(12, Math.round(count * 0.55)));
  for (let i = 0; i < dots; i++) {
    const dot = document.createElement('span');
    dot.className = 'fx-dot';
    const angle = (Math.PI * 2 * i) / dots + Math.random() * 0.6;
    const distance = 22 + Math.random() * 30;
    dot.style.left = `${x}px`;
    dot.style.top = `${y}px`;
    dot.style.setProperty('--dx', `${Math.cos(angle) * distance}px`);
    dot.style.setProperty('--dy', `${Math.sin(angle) * distance - 8}px`);
    document.body.appendChild(dot);
    dot.addEventListener('animationend', () => dot.remove());
    setTimeout(() => dot.remove(), 900);
  }
}
