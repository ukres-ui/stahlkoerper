/**
 * A thin ring that fills towards the goal (100 by default): a hairline track, a white arc, small ticks for the
 * milestones. The number and its caption sit inside. In "Tinte" it has no face, no glow and no colour.
 */
import type { ComponentChildren } from 'preact';
import { GAME } from '../../domain/gamification.config';

const R = 92;
const CIRC = 2 * Math.PI * R;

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
  /** Changing this value replays the small pulse of the number. */
  pulseKey?: number | string;
  /** Second, faint marker (the ghost of the record set). */
  ghost?: number;
}) {
  const ratio = Math.max(0, Math.min(1, goal ? value / goal : 0));
  return (
    <div class="plate" style={{ width: `min(100%, ${size}px)` }} role="img" aria-label={label}>
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <circle class="plate-track" cx="100" cy="100" r={R} />
        <circle
          class="plate-fill"
          cx="100"
          cy="100"
          r={R}
          stroke-dasharray={`${CIRC} ${CIRC}`}
          stroke-dashoffset={CIRC * (1 - ratio)}
          transform="rotate(-90 100 100)"
          style={{ opacity: ratio > 0 ? 1 : 0 }}
        />
        {marks &&
          GAME.milestones.map((m) => {
            const [x1, y1] = point(m / goal, R - 6);
            const [x2, y2] = point(m / goal, R + 6);
            return <line key={m} class={`plate-tick${value >= m ? ' reached' : ''}`} x1={x1} y1={y1} x2={x2} y2={y2} />;
          })}
        {ghost !== undefined && ghost > 0 && (
          <circle class="plate-ghost" cx={point(Math.min(1, ghost / goal), R)[0]} cy={point(Math.min(1, ghost / goal), R)[1]} r="5" />
        )}
      </svg>
      <div class="plate-center" key={pulseKey}>
        {children}
      </div>
    </div>
  );
}
