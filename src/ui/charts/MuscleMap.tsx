/** Front and back of a stylised body; muscles glow with the number of sets this week. */
import { useState } from 'preact/hooks';
import { MUSCLES, type Muscle } from '../../domain/exercises';
import { progress as text } from '../../i18n/de';
import { muscleName } from '../../i18n/exercises.de';

/** Outline of a person, 100 wide and 220 high. */
const BODY =
  'M50 4c8 0 13 6 13 14s-3 12-6 15v5c8 2 18 4 21 9 4 6 6 20 8 34 1 9 6 24 8 36-2 3-6 4-8 2-4-12-9-22-11-31-1-6-3-13-5-18-1 10-4 22-3 33 5 8 5 24 3 40-2 14-3 20-3 30 1 14-1 26-3 38 2 3 3 6-1 7h-8c-2-1-1-5 0-8-1-14-3-28-3-40-1-12-1-25-2-34-1 9-1 22-2 34 0 12-2 26-3 40 1 3 2 7 0 8h-8c-4-1-3-4-1-7-2-12-4-24-3-38 0-10-1-16-3-30-2-16-2-32 3-40 1-11-2-23-3-33-2 5-4 12-5 18-2 9-7 19-11 31-2 2-6 1-8-2 2-12 7-27 8-36 2-14 4-28 8-34 3-5 13-7 21-9v-5c-3-3-6-7-6-15s5-14 13-14z';

type Shape = [muscle: Muscle, d: string];

const FRONT: Shape[] = [
  ['shoulders', 'M26 44c5-5 11-5 14-3-3 4-8 9-12 13-3-2-4-6-2-10zM74 44c-5-5-11-5-14-3 3 4 8 9 12 13 3-2 4-6 2-10z'],
  ['chest', 'M33 52c3-8 12-10 16-8v18c-6 5-16 3-17-3zM67 52c-3-8-12-10-16-8v18c6 5 16 3 17-3z'],
  ['biceps', 'M25 56c4-3 7-1 7 3l-4 16c-3 3-7 1-7-3zM75 56c-4-3-7-1-7 3l4 16c3 3 7 1 7-3z'],
  ['abs', 'M42 66h7v12h-7zM51 66h7v12h-7zM42 80h7v12h-7zM51 80h7v12h-7zM43 94h6v12c-4-1-6-4-6-7zM51 94h6v5c0 3-2 6-6 7z'],
  ['obliques', 'M34 66l6 3v30l-5-8zM66 66l-6 3v30l5-8z'],
  ['hipflexors', 'M37 102l11 11-4 6-8-12zM63 102l-11 11 4 6 8-12z'],
  ['quads', 'M35 112c7 0 12 8 13 18l-3 32c-4 4-8 2-9-2-3-14-4-36-1-48zM65 112c-7 0-12 8-13 18l3 32c4 4 8 2 9-2 3-14 4-36 1-48z'],
  ['calves', 'M37 174c4-2 7 3 7 10l-3 18c-2 1-4 0-4-2zM63 174c-4-2-7 3-7 10l3 18c2 1 4 0 4-2z'],
];

const BACK: Shape[] = [
  ['shoulders', 'M26 44c5-5 11-5 14-3-3 4-8 9-12 13-3-2-4-6-2-10zM74 44c-5-5-11-5-14-3 3 4 8 9 12 13 3-2 4-6 2-10z'],
  ['back', 'M50 36l14 10-6 18-8 14-8-14-6-18zM33 54c6 6 10 16 15 28l-9 7c-3-10-7-24-6-35zM67 54c-6 6-10 16-15 28l9 7c3-10 7-24 6-35z'],
  ['triceps', 'M25 56c4-3 7-1 7 3l-4 18c-3 3-7 1-7-3zM75 56c-4-3-7-1-7 3l4 18c3 3 7 1 7-3z'],
  ['lowerback', 'M42 84l7-2v22l-9-5zM58 84l-7-2v22l9-5z'],
  ['glutes', 'M36 106c6-4 12-2 13 4v12c-6 5-13 3-14-3zM64 106c-6-4-12-2-13 4v12c6 5 13 3 14-3z'],
  ['hamstrings', 'M36 126c5 3 10 3 12 0l-3 36c-3 3-7 2-8-2zM64 126c-5 3-10 3-12 0l3 36c3 3 7 2 8-2z'],
  ['calves', 'M36 172c5-5 10 0 9 10l-3 16c-3 2-6 0-6-4zM64 172c-5-5-10 0-9 10l3 16c3 2 6 0 6-4z'],
];

export function MuscleMap({ sets }: { sets: Partial<Record<Muscle, number>> }) {
  const [active, setActive] = useState<Muscle>();
  const max = Math.max(1, ...Object.values(sets));
  const level = (m: Muscle) => (sets[m] ? Math.max(1, Math.ceil((sets[m] / max) * 4)) : 0);
  const trained = MUSCLES.filter((m) => m !== 'cardio' && sets[m]).sort((a, b) => sets[b]! - sets[a]!);

  const side = (shapes: Shape[], x: number) => (
    <g transform={`translate(${x} 0)`}>
      <path class="body-outline" d={BODY} />
      {shapes.map(([muscle, d]) => (
        <path
          key={muscle}
          class={`muscle heat-${level(muscle)}${active === muscle ? ' on' : ''}${level(muscle) === 4 ? ' pulse' : ''}`}
          d={d}
          onPointerDown={() => setActive(muscle)}
        >
          <title>{`${muscleName[muscle]}: ${text.muscleSets(sets[muscle] ?? 0)}`}</title>
        </path>
      ))}
    </g>
  );

  return (
    <figure class="panel muscle-map">
      <figcaption>
        <h3>{text.muscles}</h3>
        <span class="chart-readout" aria-live="polite">
          {active ? `${muscleName[active]}: ${text.muscleSets(sets[active] ?? 0)}` : ''}
        </span>
      </figcaption>
      <svg viewBox="0 0 220 224" role="img" aria-label={text.muscles}>
        {side(FRONT, 0)}
        {side(BACK, 120)}
      </svg>
      {trained.length ? (
        <p class="small muted">{trained.map((m) => `${muscleName[m]} ${sets[m]}`).join(', ')}</p>
      ) : (
        <p class="small muted">{text.musclesEmpty}</p>
      )}
    </figure>
  );
}
