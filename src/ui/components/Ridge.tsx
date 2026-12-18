/**
 * The mountain of "Weg zur 100" as an ink drawing: a winding trail with ten stations up to the flag, and a dot where the
 * record stands. Line art only (colours come from the page), used small on Heute and large on the Weg page.
 */
import '../design/ridge.css';

type Pt = [number, number];

/** The ten stations, from the first to the summit. */
export const STATIONS = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100] as const;

/** Start and the ten stations as drawn in a box of 340 x 250. */
const TRAIL: Pt[] = [
  [26, 232],
  [64, 212],
  [122, 216],
  [176, 198],
  [150, 168],
  [200, 152],
  [174, 120],
  [214, 106],
  [192, 84],
  [232, 64],
  [250, 36],
];
/** The mountain against the sky, left to right. */
const RIDGE: Pt[] = [
  [0, 206],
  [58, 146],
  [92, 166],
  [158, 92],
  [250, 34],
  [292, 92],
  [340, 140],
];
/** A second, lower range behind it. */
const BACK: Pt[] = [
  [0, 152],
  [40, 112],
  [72, 134],
  [108, 98],
  [142, 120],
];
/** The shaded face on the right of the summit, closed by the box. */
const SHADE: Pt[] = [
  [250, 34],
  [292, 92],
  [340, 140],
  [340, 250],
  [206, 250],
  [238, 150],
  [246, 86],
];

const BOX = { w: 340, h: 250 };

/** Curve from anchor i to the next one (Catmull-Rom written as a cubic). */
function leg(i: number): Pt[] {
  const p = (k: number) => TRAIL[Math.max(0, Math.min(TRAIL.length - 1, k))]!;
  const [a, b, c, e] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
  return [b, [b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6], [c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6], c];
}

/** Point on the way for a record: the leg it is on and how far along it. */
export function place(record: number): { leg: number; part: number } {
  const r = Math.max(0, Math.min(100, record));
  const index = Math.min(9, Math.floor(r / 10));
  return { leg: index, part: r >= 100 ? 1 : (r - index * 10) / 10 };
}

function onLeg(i: number, t: number): Pt {
  const [a, b, c, e] = leg(i) as [Pt, Pt, Pt, Pt];
  const u = 1 - t;
  const mix = (k: 0 | 1) => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * e[k];
  return [mix(0), mix(1)];
}

export function Ridge({ record, variant = 'large', label }: { record: number; variant?: 'small' | 'large'; label?: string }) {
  const small = variant === 'small';
  // The small picture is the same mountain, flatter.
  const k = small ? 0.46 : 1;
  const Y = (y: number) => Math.round(y * k * 10) / 10;
  const poly = (pts: Pt[]) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${Y(y)}`).join(' ');
  const here = place(record);
  const [yx, yy] = onLeg(here.leg, here.part);
  const hatch = `rg-hatch-${variant}`;
  const height = Y(BOX.h);
  const legPath = (i: number) => {
    const [a, b, c, e] = leg(i) as [Pt, Pt, Pt, Pt];
    return `M${a[0]} ${Y(a[1])} C${b[0]} ${Y(b[1])} ${c[0]} ${Y(c[1])} ${e[0]} ${Y(e[1])}`;
  };
  const legs = Array.from({ length: 10 }, (_, i) => i);
  const flagY = Y(34);
  return (
    <svg class={`rg rg-${variant}`} viewBox={`0 0 ${BOX.w} ${height}`} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <defs>
        <pattern id={hatch} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="5" class="rg-hatch" />
        </pattern>
      </defs>
      {/* Sun, with a few stars */}
      <g class="rg-sun">
        <circle cx="52" cy={Y(54)} r={small ? 9 : 15} fill={`url(#${hatch})`} />
        {Array.from({ length: 8 }, (_, i) => {
          const a = (i * Math.PI) / 4;
          const r0 = small ? 13 : 21;
          const r1 = small ? 18 : 28;
          return <line key={i} x1={52 + r0 * Math.cos(a)} y1={Y(54) + r0 * Math.sin(a)} x2={52 + r1 * Math.cos(a)} y2={Y(54) + r1 * Math.sin(a)} />;
        })}
      </g>
      <g class="rg-stars">
        <circle cx="128" cy={Y(28)} r="1.2" />
        <circle cx="172" cy={Y(46)} r="1" />
        <circle cx="300" cy={Y(26)} r="1.2" />
        <circle cx="318" cy={Y(52)} r="1" />
      </g>
      <path d={poly(BACK)} class="rg-back" />
      <path d={`${poly(RIDGE)} L340 ${height} L0 ${height} Z`} class="rg-mass" />
      <path d={`${poly(SHADE)} Z`} fill={`url(#${hatch})`} class="rg-shade" />
      <path d={poly(RIDGE)} class="rg-line" />
      {/* The trail: dashed, and drawn solid as far as the record goes */}
      {legs.map((i) => (
        <g key={i}>
          <path d={legPath(i)} class="rg-trail" />
          {(i < here.leg || (i === here.leg && here.part > 0)) && (
            <path d={legPath(i)} class="rg-walked" pathLength="100" stroke-dasharray={`${i < here.leg ? 100 : here.part * 100} 100`} style={{ animationDelay: `${i * 90}ms` }} />
          )}
        </g>
      ))}
      {STATIONS.map((n, i) => {
        const [x, y] = TRAIL[i + 1]!;
        const top = n === 100;
        const state = record >= n ? 'reached' : n === (STATIONS.find((s) => s > record) ?? 0) ? 'next' : 'far';
        const r = small ? (top ? 3.4 : 2.4) : top ? 11 : 8.5;
        return (
          <g key={n} class={`rg-stop ${state}`}>
            <circle cx={x} cy={Y(y)} r={r} class="rg-dot" />
            {!small && (
              <text x={x} y={Y(y) + 3.2} text-anchor="middle" class="rg-num">
                {n}
              </text>
            )}
          </g>
        );
      })}
      {/* Flag on the summit */}
      <g class="rg-flag">
        <path d={`M250 ${flagY} V${Y(34) - (small ? 14 : 30)}`} />
        <path d={`M250 ${flagY - (small ? 14 : 30)} l${small ? 14 : 24} ${small ? 4 : 7} l${small ? -14 : -24} ${small ? 4 : 7}`} class="rg-flag-cloth" />
      </g>
      <g class="rg-you" transform={`translate(${yx.toFixed(1)} ${Y(yy).toFixed(1)})`}>
        <circle r={small ? 7 : 12.5} class="rg-you-ring" />
        <circle r={small ? 3 : 4.5} class="rg-you-dot" />
      </g>
    </svg>
  );
}
