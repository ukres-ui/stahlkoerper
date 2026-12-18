/** Own drawing of a route in one ink that grows stronger from the start to the end. Needs no network. */
import { distanceM } from '../../domain/geo';
import { cardio as text } from '../../i18n/de';
import { km } from '../../i18n/format';

type Point = [number, number];

/** From a faint line at the start to the full text colour at the end. */
const ink = (t: number) => ({ stroke: 'var(--text)', strokeOpacity: 0.3 + 0.7 * t });

export function RouteView({ points, height = 220, live }: { points: Point[]; height?: number; live?: boolean }) {
  if (points.length < 2) return <div class="route-empty" style={{ height: `${height}px` }} />;
  const lat0 = (points[0]![0] * Math.PI) / 180;
  const xy = points.map(([lat, lon]) => [lon * Math.cos(lat0), -lat] as const);
  const xs = xy.map((p) => p[0]);
  const ys = xy.map((p) => p[1]);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const w = Math.max(...xs) - minX;
  const h = Math.max(...ys) - minY;
  const span = Math.max(w / 1.5, h, 0.0006);
  const scale = 200 / span;
  const offX = (320 - w * scale) / 2;
  const offY = (220 - h * scale) / 2;
  const at = (i: number): Point => [(xy[i]![0] - minX) * scale + offX, (xy[i]![1] - minY) * scale + offY];

  // At most 90 colored pieces keep the drawing light.
  const pieces: { d: string; t: number }[] = [];
  const step = Math.max(1, Math.ceil((points.length - 1) / 90));
  for (let i = 0; i < points.length - 1; i += step) {
    const end = Math.min(points.length - 1, i + step);
    let d = `M${at(i).join(' ')}`;
    for (let j = i + 1; j <= end; j++) d += `L${at(j).join(' ')}`;
    pieces.push({ d, t: i / (points.length - 1) });
  }

  // A marker for every full kilometre.
  const marks: { n: number; at: Point }[] = [];
  let covered = 0;
  for (let i = 1; i < points.length; i++) {
    covered += distanceM({ lat: points[i - 1]![0], lon: points[i - 1]![1] }, { lat: points[i]![0], lon: points[i]![1] });
    if (covered >= (marks.length + 1) * 1000) marks.push({ n: marks.length + 1, at: at(i) });
  }

  const start = at(0);
  const end = at(points.length - 1);
  return (
    <svg class={`route${live ? ' live' : ''}`} viewBox="0 0 320 220" style={{ height: `${height}px` }} role="img" aria-label={text.routeLabel(km(covered))}>
      {pieces.map((p, i) => (
        <path key={i} d={p.d} style={live ? ink(p.t) : { ...ink(p.t), animationDelay: `${(i / pieces.length) * 900}ms` }} />
      ))}
      {marks.slice(0, 40).map((m) => (
        <g key={m.n} class="route-mark">
          <circle cx={m.at[0]} cy={m.at[1]} r="8" />
          <text x={m.at[0]} y={m.at[1] + 3.5} text-anchor="middle">
            {m.n}
          </text>
        </g>
      ))}
      <circle class="route-start" cx={start[0]} cy={start[1]} r="6" />
      {live ? (
        <g>
          <circle class="route-pulse" cx={end[0]} cy={end[1]} r="12" />
          <circle class="route-end" cx={end[0]} cy={end[1]} r="6" />
        </g>
      ) : (
        <circle class="route-end" cx={end[0]} cy={end[1]} r="6" />
      )}
    </svg>
  );
}
