/** "Bergtour zur 100": the record as a climber on the way to the summit. */
import { GAME } from '../../domain/gamification.config';
import { home } from '../../i18n/de';

/** Path from the valley to the summit, x and y in view box units. */
const PATH: [number, number][] = [
  [14, 150],
  [62, 138],
  [92, 120],
  [128, 124],
  [158, 100],
  [190, 94],
  [208, 70],
  [236, 74],
  [258, 48],
  [284, 40],
  [306, 16],
];

const lengths = PATH.slice(1).map(([x, y], i) => Math.hypot(x - PATH[i]![0], y - PATH[i]![1]));
const total = lengths.reduce((a, b) => a + b, 0);

function at(ratio: number): [number, number] {
  let left = Math.max(0, Math.min(1, ratio)) * total;
  for (let i = 0; i < lengths.length; i++) {
    const l = lengths[i]!;
    if (left <= l) {
      const t = left / l;
      const [x0, y0] = PATH[i]!;
      const [x1, y1] = PATH[i + 1]!;
      return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t];
    }
    left -= l;
  }
  return PATH[PATH.length - 1]!;
}

const line = PATH.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(' ');

export function Climb({ record }: { record: number }) {
  const ratio = record / 100;
  const [cx, cy] = at(ratio);
  const walked = Math.max(0, Math.min(1, ratio)) * total;
  return (
    <svg class="climb" viewBox="0 0 320 168" role="img" aria-label={`${home.climb}: ${record} / 100`}>
      <path class="climb-back" d="M0 168 L40 112 L74 134 L132 62 L176 108 L238 36 L272 62 L320 8 L320 168 Z" />
      <path class="climb-front" d={`${line} L320 24 L320 168 L0 168 Z`} />
      <path d={line} class="climb-trail" />
      <path d={line} class="climb-walked" stroke-dasharray={`${walked} ${total}`} />
      {GAME.milestones
        .filter((m) => m < 100)
        .map((m) => {
          const [x, y] = at(m / 100);
          const reached = record >= m;
          return (
            <g key={m} class={reached ? 'flag reached' : 'flag'}>
              <circle cx={x} cy={y} r="2.6" />
              {[25, 50, 75].includes(m) && (
                <text x={x} y={y - 8} text-anchor="middle">
                  {m}
                </text>
              )}
            </g>
          );
        })}
      <g class="summit">
        <path d="M306 16 V2 l12 4 -12 4" />
        <text x="298" y="12" text-anchor="end">
          100
        </text>
      </g>
      <g class="climber" style={{ transform: `translate(${cx}px, ${cy}px)` }}>
        <circle r="11" class="climber-halo" />
        <circle r="5.5" />
      </g>
    </svg>
  );
}
