/** The alarm goes off: dawn breaks while the sound rises. Only the task (or a short snooze) quiets it. */
import { useState } from 'preact/hooks';
import type { Challenge } from '../../domain/alarm';
import { alarmText as text } from '../../i18n/alarm.de';
import { time } from '../../i18n/format';
import { Button } from '../components/base';
import { useNow, useWakeLock } from './device';
import { Sky } from './Sky';
import { soundRuns, unlockAlarmSound } from './sound';

export function Ringing({
  since,
  task,
  left,
  started,
  snoozesLeft,
  offerMath,
  test,
  onStart,
  onSnooze,
  onMath,
  onEndTest,
}: {
  since: number;
  task: Challenge;
  /** Still open: repetitions or arithmetic tasks. */
  left: number;
  /** Something was already counted this morning. */
  started: boolean;
  snoozesLeft: number;
  offerMath: boolean;
  test: boolean;
  onStart: () => void;
  onSnooze: () => void;
  onMath: (sick: boolean) => void;
  onEndTest: () => void;
}) {
  const now = useNow();
  useWakeLock(true);
  const [, setTapped] = useState(0);
  const amount = text.task(left, task);
  return (
    <main
      class="fullscreen al-ring"
      onClick={() => {
        unlockAlarmSound();
        setTapped((n) => n + 1);
      }}
    >
      <Sky rise={0.06 + 0.34 * Math.min(1, (now - since) / 40_000)} />
      <div class="al-ring-head">
        <p class="al-ring-time">{time(now)}</p>
        <h1>{test ? text.testRing : text.up}</h1>
        <p class="al-ring-task">{started ? text.stillNeeded(amount) : text.untilQuiet(amount)}</p>
        {!soundRuns() && <p class="al-ring-mute">{text.tapForSound}</p>}
      </div>
      <div class="al-ring-actions">
        <Button variant="primary" big block onClick={onStart}>
          {text.start[task]}
        </Button>
        {snoozesLeft > 0 && !test && (
          <Button variant="ghost" block onClick={onSnooze}>
            {text.snoozeButton(snoozesLeft)}
          </Button>
        )}
        {task !== 'math' && (
          <button type="button" class="al-link" onClick={() => onMath(!offerMath)}>
            {offerMath ? text.mathBecauseCamera : text.sick}
          </button>
        )}
        {test && (
          <Button variant="ghost" block icon="stop" onClick={onEndTest}>
            {text.endTest}
          </Button>
        )}
      </div>
    </main>
  );
}
