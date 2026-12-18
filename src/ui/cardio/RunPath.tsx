/** The nine weeks of learning to run as a winding hairline path with one station per week. */
import { LEARN_RUN_SESSIONS, LEARN_RUN_WEEKS, learnRun } from '../../domain/intervals';
import { cardioUi as text } from '../../i18n/cardio.de';
import { duration } from '../../i18n/format';

/** Station positions: three per row, the middle row runs backwards. */
const AT: [number, number][] = [
  [58, 46],
  [162, 46],
  [266, 46],
  [266, 128],
  [162, 128],
  [58, 128],
  [58, 210],
  [162, 210],
  [266, 210],
];
const LEGS = [
  'M58 46H162',
  'M162 46H266',
  'M266 46C330 46 330 128 266 128',
  'M266 128H162',
  'M162 128H58',
  'M58 128C-6 128 -6 210 58 210',
  'M58 210H162',
  'M162 210H266',
];

/** The longest piece of running in a week: the number that grows from one minute to thirty. */
const longest = (week: number) => Math.max(...learnRun(week).segments.filter((s) => s.kind === 'work').map((s) => s.seconds));

export function RunPath({ week, sessionsDone }: { week: number; sessionsDone: number }) {
  const done = week > LEARN_RUN_WEEKS;
  return (
    <svg class="run-path" viewBox="0 0 324 254" role="img" aria-label={done ? text.pathLongest : `${text.pathLabel(week)}. ${text.pathSession(sessionsDone)}`}>
      {LEGS.map((d, i) => (
        <path key={d} d={d} class={`path-leg${i + 2 <= week ? ' done' : ''}`} />
      ))}
      {AT.map(([x, y], i) => {
        const n = i + 1;
        const state = n < week ? 'past' : n === week ? 'on' : 'next';
        return (
          <g key={n} class={`station ${state}`} transform={`translate(${x} ${y})`}>
            {state === 'on' && <circle class="station-ring" r="26" />}
            <circle class="station-disc" r={state === 'on' ? 22 : 18} />
            {state === 'past' ? <path class="station-check" d="M-7 0l5 5 9-10" /> : <text y="6">{n}</text>}
            <text class="station-time" y="39">
              {duration(longest(n))}
            </text>
            {state === 'on' &&
              Array.from({ length: LEARN_RUN_SESSIONS }, (_, s) => <circle key={s} class={`pip${s < sessionsDone ? ' done' : ''}`} cx={(s - 1) * 13} cy="-31" r="4.5" />)}
          </g>
        );
      })}
    </svg>
  );
}
