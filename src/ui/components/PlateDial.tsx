/**
 * The signature element: a weight plate whose rim fills towards the goal of 100.
 * The closer the record gets, the hotter the metal glows.
 */
import type { ComponentChildren } from 'preact';
import { GAME } from '../../domain/gamification.config';

const R = 88;
const CIRC = 2 * Math.PI * R;

const heat = (ratio: number) => {
  // Steel blue-grey over deep orange to white hot.
  const stops: [number, number, number, number][] = [
    [0, 196, 78, 46],
    [0.5, 255, 107, 61],
    [0.85, 255, 160, 70],
    [1, 255, 222, 150],
  ];
  const upper = stops.findIndex((s) => s[0] >= ratio);
  const b = stops[upper <= 0 ? 1 : upper]!;
  const a = stops[upper <= 0 ? 0 : upper - 1]!;
  const t = Math.min(1, Math.max(0, (ratio - a[0]) / (b[0] - a[0] || 1)));
  const mix = (i: 1 | 2 | 3) => Math.round(a[i] + (b[i] - a[i]) * t);
  return `rgb(${mix(1)},${mix(2)},${mix(3)})`;
};

const point = (ratio: number, radius: number): [number, number] => {
  const angle = ratio * Math.PI * 2 - Math.PI / 2;
  return [100 + Math.cos(angle) * radius, 100 + Math.sin(angle) * radius];
};

export function PlateDial({
  value,
  goal = 100,
  size = 220,
  label,
  children,
  marks = true,
  pulseKey,
  ghost,
}: {
  value: number;
  goal?: number;
  size?: number;
  label: string;
  children?: ComponentChildren;
  marks?: boolean;
  /** Changing this value replays the impact animation. */
  pulseKey?: number | string;
  /** Second, faint marker (the ghost of the record set). */
  ghost?: number;
}) {
  const ratio = Math.max(0, Math.min(1, goal ? value / goal : 0));
  const color = heat(ratio);
  const glow = 2 + ratio * 12;
  return (
    <div class="plate" style={{ width: `min(100%, ${size}px)`, '--heat': color }} role="img" aria-label={label}>
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <defs>
          <radialGradient id="plate-face" cx="38%" cy="30%" r="80%">
            <stop offset="0" stop-color="var(--plate-hi)" />
            <stop offset="1" stop-color="var(--plate-lo)" />
          </radialGradient>
        </defs>
        <circle cx="100" cy="100" r="98" fill="url(#plate-face)" stroke="var(--line-strong)" stroke-width="1.5" />
        <circle cx="100" cy="100" r={R} fill="none" stroke="var(--bg-deep)" stroke-width="11" />
        <circle
          class="plate-fill"
          cx="100"
          cy="100"
          r={R}
          fill="none"
          stroke={color}
          stroke-width="9"
          stroke-linecap="round"
          stroke-dasharray={`${CIRC} ${CIRC}`}
          stroke-dashoffset={CIRC * (1 - ratio)}
          transform="rotate(-90 100 100)"
          style={{ filter: ratio > 0 ? `drop-shadow(0 0 ${glow}px ${color})` : 'none', opacity: ratio > 0 ? 1 : 0 }}
        />
        {marks &&
          GAME.milestones.map((m) => {
            const [x1, y1] = point(m / goal, R - 5.5);
            const [x2, y2] = point(m / goal, R + 5.5);
            return <line key={m} x1={x1} y1={y1} x2={x2} y2={y2} stroke={value >= m ? 'var(--bg-deep)' : 'var(--line-strong)'} stroke-width="1.6" />;
          })}
        {ghost !== undefined && ghost > 0 && (
          <circle class="plate-ghost" cx={point(Math.min(1, ghost / goal), R)[0]} cy={point(Math.min(1, ghost / goal), R)[1]} r="6.5" />
        )}
        <circle cx="100" cy="100" r="76" fill="none" stroke="var(--line)" stroke-width="1" />
        <circle cx="100" cy="100" r="68" fill="var(--surface)" stroke="var(--line-strong)" stroke-width="2" />
        {/* Grip holes of the plate. */}
        {[45, 135, 225, 315].map((deg) => {
          const [x, y] = point(deg / 360, 76);
          return <circle key={deg} cx={x} cy={y} r="3.4" fill="var(--bg-deep)" />;
        })}
      </svg>
      <div class="plate-center" key={pulseKey}>
        {children}
      </div>
    </div>
  );
}
