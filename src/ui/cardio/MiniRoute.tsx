/** A route as a tiny drawing for the history list. */
export function MiniRoute({ points }: { points: [number, number][] }) {
  const lat0 = (points[0]![0] * Math.PI) / 180;
  const xy = points.map(([lat, lon]) => [lon * Math.cos(lat0), -lat] as const);
  const xs = xy.map((p) => p[0]);
  const ys = xy.map((p) => p[1]);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const w = Math.max(...xs) - minX;
  const h = Math.max(...ys) - minY;
  const scale = 36 / Math.max(w, h, 0.0001);
  const d = xy.map(([x, y]) => `${((x - minX) * scale + (44 - w * scale) / 2).toFixed(1)} ${((y - minY) * scale + (44 - h * scale) / 2).toFixed(1)}`).join('L');
  return (
    <svg class="mini-route" viewBox="0 0 44 44" aria-hidden="true">
      <path d={`M${d}`} />
    </svg>
  );
}
