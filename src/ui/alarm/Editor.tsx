/** Sheet for one alarm: time, weekdays, what switches it off, snooze. */
import { useState } from 'preact/hooks';
import { MAX_REPS, MIN_REPS, type Alarm, type Challenge } from '../../domain/alarm';
import type { Weekday } from '../../domain/types';
import { alarmText as text, weekdayName } from '../../i18n/alarm.de';
import { WEEKDAYS_SHORT } from '../../i18n/format';
import { haptics } from '../../services/haptics';
import { Button, Segmented } from '../components/base';
import { Sheet } from '../components/overlay';

const MATH_MAX = 10;
const maxFor = (c: Challenge) => (c === 'math' ? MATH_MAX : MAX_REPS);

export function Editor({
  alarm,
  isNew,
  onSave,
  onDelete,
  onClose,
}: {
  alarm: Alarm;
  isNew: boolean;
  onSave: (alarm: Alarm) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(alarm);
  const set = (patch: Partial<Alarm>) => setDraft((d) => ({ ...d, ...patch }));
  const toggleDay = (day: Weekday) => {
    haptics.tap();
    set({ days: draft.days.includes(day) ? draft.days.filter((d) => d !== day) : [...draft.days, day].sort() });
  };
  const max = maxFor(draft.challenge);

  return (
    <Sheet title={isNew ? text.editNew : text.editOld} onClose={onClose}>
      <div class="al-edit">
        <input class="al-time-input" type="time" required aria-label={text.time} value={draft.time} onInput={(e) => e.currentTarget.value && set({ time: e.currentTarget.value })} />

        <div class="al-edit-block">
          <h3>{text.repeat}</h3>
          <div class="al-days" role="group" aria-label={text.repeat}>
            {WEEKDAYS_SHORT.map((label, day) => (
              <button key={label} type="button" aria-label={weekdayName(day as Weekday)} aria-pressed={draft.days.includes(day as Weekday)} onClick={() => toggleDay(day as Weekday)}>
                {label}
              </button>
            ))}
          </div>
          {!draft.days.length && <p class="muted small">{text.repeatNone}</p>}
        </div>

        <div class="al-edit-block">
          <h3>{text.challenge}</h3>
          <Segmented
            label={text.challenge}
            value={draft.challenge}
            options={(['pushups', 'squats', 'math'] as const).map((value) => ({ value, label: text.challenges[value] }))}
            onChange={(challenge) => set({ challenge, reps: challenge === 'math' ? Math.min(draft.reps, 5) : draft.reps })}
          />
          <label class="al-amount">
            <span>{text.amount[draft.challenge]}</span>
            <output>{draft.reps}</output>
            <input
              type="range"
              min={MIN_REPS}
              max={max}
              value={draft.reps}
              style={{ '--fill': `${((draft.reps - MIN_REPS) / (max - MIN_REPS)) * 100}%` }}
              onInput={(e) => set({ reps: Number(e.currentTarget.value) })}
            />
          </label>
        </div>

        <div class="al-edit-block">
          <h3>{text.snooze}</h3>
          <Segmented
            label={text.snooze}
            value={String(draft.snoozes)}
            options={[0, 1, 2, 3].map((n) => ({ value: String(n), label: n ? `${n}×` : text.snoozeOff }))}
            onChange={(v) => set({ snoozes: Number(v) })}
          />
        </div>

        <Button variant="primary" big block onClick={() => onSave(draft)}>
          {text.save}
        </Button>
        {!isNew && (
          <Button variant="danger" block icon="trash" onClick={onDelete}>
            {text.remove}
          </Button>
        )}
      </div>
    </Sheet>
  );
}
