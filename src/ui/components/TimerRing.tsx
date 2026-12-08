/** Remaining time as a ring; breathes slowly during rests. */
import type { ComponentChildren } from 'preact';

export function TimerRing({
  ratio,
  children,
  tone = 'accent',
  breathe,
  label,
}: {
  /** Share of the time that is left, 0..1. */
  ratio: number;
  children: ComponentChildren;
  tone?: 'accent' | 'steel' | 'good';
  breathe?: boolean;
  label: string;
}) {
  const r = 92;
  const length = 2 * Math.PI * r;
  const color = tone === 'steel' ? 'var(--steel)' : tone === 'good' ? 'var(--green)' : 'var(--accent)';
  return (
    <div class={`timer-ring${breathe ? ' breathing' : ''}`} role="timer" aria-label={label}>
      <svg viewBox="0 0 200 200" aria-hidden="true">
        {breathe && <circle class="breath-halo" cx="100" cy="100" r="80" fill={color} />}
        <circle cx="100" cy="100" r={r} fill="none" stroke="var(--line)" stroke-width="10" />
        <circle
          cx="100"
          cy="100"
          r={r}
          fill="none"
          stroke={color}
          stroke-width="10"
          stroke-linecap="round"
          stroke-dasharray={`${length} ${length}`}
          stroke-dashoffset={length * (1 - Math.max(0, Math.min(1, ratio)))}
          transform="rotate(-90 100 100)"
          style={{ transition: 'stroke-dashoffset 250ms linear' }}
        />
      </svg>
      <div class="timer-ring-content">{children}</div>
    </div>
  );
}
