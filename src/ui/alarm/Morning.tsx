/** Full daylight after the task: the sun is up. */
import { morningStreak, type Challenge, type Morning as Entry } from '../../domain/alarm';
import { toDayKey } from '../../domain/dates';
import { alarmText as text } from '../../i18n/alarm.de';
import { time } from '../../i18n/format';
import { Button } from '../components/base';
import { Sky, Suns } from './Sky';

export interface Result {
  at: number;
  /** Counted repetitions saved as a set. */
  reps: number;
  kind: Challenge;
  xp: number;
  /** Solved arithmetic tasks. */
  sums: number;
  test: boolean;
}

export function Morning({ result, log, later, onKeep, onDone }: { result: Result; log: readonly Entry[]; later?: number; onKeep: () => void; onDone: () => void }) {
  const today = toDayKey(result.at);
  const streak = morningStreak(log, today);
  return (
    <main class="fullscreen al-morning">
      <Sky rise={1}>
        <svg class="al-birds" viewBox="0 0 120 40">
          <path d="M4 16 q8 -9 14 0 q6 -9 14 0" />
          <path d="M52 30 q6 -7 11 0 q5 -7 11 0" />
          <path d="M88 12 q5 -6 9 0 q4 -6 9 0" />
        </svg>
      </Sky>
      <div class="al-morning-head">
        <h1>{result.test ? text.testDone : text.morning}</h1>
        {!result.test && <p>{text.upAt(time(result.at))}</p>}
      </div>
      <div class="al-morning-card">
        {result.reps > 0 && <p>{text.savedReps(text.task(result.reps, result.kind), result.xp)}</p>}
        {result.sums > 0 && <p>{text.solved(text.task(result.sums, 'math'))}</p>}
        {!result.test && (
          <>
            <Suns log={log} today={today} />
            <p class="al-morning-streak">{text.streak(streak)}</p>
          </>
        )}
        <Button variant="primary" big block onClick={onDone}>
          {text.done}
        </Button>
        {later !== undefined && !result.test && (
          <Button variant="quiet" block onClick={onKeep}>
            {text.keepArmed(time(later))}
          </Button>
        )}
      </div>
    </main>
  );
}
