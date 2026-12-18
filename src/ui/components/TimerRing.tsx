/** Remaining time as a thin ring in steps of white; the ring of a rest breathes slowly. */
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
  return (
    <div class={`timer-ring tone-${tone}${breathe ? ' breathing' : ''}`} role="timer" aria-label={label}>
      <svg viewBox="0 0 200 200" aria-hidden="true">
        {breathe && <circle class="breath-halo" cx="100" cy="100" r="80" />}
        <circle class="ring-track" cx="100" cy="100" r={r} />
        <circle
          class="ring-fill"
          cx="100"
          cy="100"
          r={r}
          stroke-dasharray={`${length} ${length}`}
          stroke-dashoffset={length * (1 - Math.max(0, Math.min(1, ratio)))}
          transform="rotate(-90 100 100)"
        />
      </svg>
      <div class="timer-ring-content">{children}</div>
    </div>
  );
}
