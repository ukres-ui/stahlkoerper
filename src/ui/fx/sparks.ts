/** A few forge sparks where an important button was pressed. */
export function burstAt(x: number, y: number, count = 10) {
  if (!x && !y) return;
  const root = document.documentElement;
  if (root.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (let i = 0; i < count; i++) {
    const spark = document.createElement('span');
    spark.className = 'spark';
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.6;
    const distance = 28 + Math.random() * 46;
    spark.style.left = `${x}px`;
    spark.style.top = `${y}px`;
    spark.style.setProperty('--dx', `${Math.cos(angle) * distance}px`);
    spark.style.setProperty('--dy', `${Math.sin(angle) * distance - 12}px`);
    document.body.appendChild(spark);
    spark.addEventListener('animationend', () => spark.remove());
    setTimeout(() => spark.remove(), 900);
  }
}
