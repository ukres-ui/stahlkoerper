/** The page itself: next alarm, the list, and the honest part about when it can ring. */
import { useState } from 'preact/hooks';
import { alarmCalendar, MIN_REPS, morningStreak, nextAlarm, nextRing, type Alarm } from '../../domain/alarm';
import { newId } from '../../data/db';
import { derived, today } from '../../data/store';
import { alarmText as text, daysText, dayWord, untilText } from '../../i18n/alarm.de';
import { common } from '../../i18n/de';
import { time } from '../../i18n/format';
import { textFile } from '../../services/share';
import { Banner, Button, Page } from '../components/base';
import { toast, undoToast } from '../components/overlay';
import { Art } from '../design/icons';
import { saveFiles } from '../share/save';
import { useNow } from './device';
import { Editor } from './Editor';
import { Suns } from './Sky';
import { alarms, mornings, saveAlarms } from './store';

export const draftAlarm = (): Alarm => ({ id: newId(), time: '06:45', days: [0, 1, 2, 3, 4], enabled: true, challenge: 'pushups', reps: 10, snoozes: 1, since: Date.now() });

/** Dawn picture under a veil in the page colour, with a plain grey step underneath in case it is missing. */
const scene = `linear-gradient(180deg, color-mix(in srgb, var(--bg) 15%, transparent) 30%, color-mix(in srgb, var(--bg) 86%, transparent)), url(${import.meta.env.BASE_URL}art/scene/alarm.webp), linear-gradient(var(--raised), var(--raised))`;

export function Hub({ notice, onDismiss, onArm, onTest }: { notice?: string; onDismiss: () => void; onArm: () => void; onTest: () => void }) {
  const now = useNow(10_000);
  const [editing, setEditing] = useState<{ alarm: Alarm; isNew: boolean }>();
  const list = alarms.value;
  const next = nextAlarm(list, now);
  const streak = morningStreak(mornings.value, today.value);

  /** The first alarm fits the strength; a further one takes over the last choices and the days still free. */
  const create = () => {
    const alarm = draftAlarm();
    const last = [...list].sort((a, b) => b.since - a.since)[0];
    if (!last) {
      const max = derived.value.max;
      alarm.reps = max > 0 ? Math.min(10, Math.max(MIN_REPS, Math.round(max / 2))) : 5;
    } else {
      alarm.challenge = last.challenge;
      alarm.reps = last.reps;
      alarm.snoozes = last.snoozes;
      const covered = new Set(list.flatMap((a) => a.days));
      const free = ([0, 1, 2, 3, 4, 5, 6] as const).filter((d) => !covered.has(d));
      if (free.length && free.length < 7) {
        alarm.days = free;
        alarm.time = free.every((d) => d >= 5) ? '08:30' : last.time;
      }
    }
    setEditing({ alarm, isNew: true });
  };

  const save = (alarm: Alarm) => {
    const fresh = { ...alarm, enabled: true, since: Date.now() };
    // Two alarms at the same time on the same days would be one alarm twice.
    const twin = (a: Alarm) => a.time === fresh.time && [...a.days].sort().join() === [...fresh.days].sort().join();
    void saveAlarms([...list.filter((a) => a.id !== fresh.id && !twin(a)), fresh]);
    setEditing(undefined);
    toast(text.saved(untilText(nextRing(fresh, Date.now())! - Date.now())));
  };

  const toggle = (alarm: Alarm, enabled: boolean) => {
    const fresh = { ...alarm, enabled, since: Date.now() };
    void saveAlarms(list.map((a) => (a.id === alarm.id ? fresh : a)));
    if (enabled) toast(text.saved(untilText(nextRing(fresh, Date.now())! - Date.now())));
  };

  const calendar = () => {
    const ics = alarmCalendar(list, Date.now(), text.calendarTitle, text.calendarBody);
    if (!ics.includes('BEGIN:VEVENT')) return toast(text.calendarNone);
    void saveFiles([textFile('stahlkoerper-wecker.ics', ics, 'text/calendar')]);
  };

  return (
    <Page title={text.title} backTo="heute" actions={<Art name="alarm" size={40} />}>
      {notice && (
        <Banner tone="warn" action={<Button small onClick={onDismiss}>{text.gotIt}</Button>}>
          {notice}
        </Banner>
      )}

      <section class="al-hero" style={{ backgroundImage: scene }}>
        {next ? (
          <>
            <p class="al-hero-day">
              {dayWord(next.at, now)}, {untilText(next.at - now)}
            </p>
            <p class="al-hero-time">{time(next.at)}</p>
            <p>{text.untilQuiet(text.task(next.alarm.reps, next.alarm.challenge))}</p>
          </>
        ) : (
          <>
            <h2>{list.length ? text.heroOff : text.heroEmptyTitle}</h2>
            <p>{text.heroEmpty}</p>
          </>
        )}
      </section>

      {next ? (
        <div class="stack-s">
          <Button variant="primary" big block icon="moon" onClick={onArm}>
            {text.arm}
          </Button>
          <p class="muted small center">{text.armHint}</p>
        </div>
      ) : (
        !list.length && (
          <Button variant="primary" big block onClick={create}>
            {text.create}
          </Button>
        )
      )}

      {list.length > 0 && (
        <div class="stack-s">
          <ul class="al-list">
            {list.map((a) => (
              <li key={a.id} class={a.enabled ? undefined : 'off'}>
                <button type="button" onClick={() => setEditing({ alarm: a, isNew: false })}>
                  <b>{a.time}</b>
                  <span>
                    {daysText(a.days)}
                    <br />
                    {text.task(a.reps, a.challenge)}
                  </span>
                </button>
                <label class="switch">
                  <input type="checkbox" role="switch" aria-label={text.switchLabel(a.time)} checked={a.enabled} onChange={(e) => toggle(a, e.currentTarget.checked)} />
                  <i />
                </label>
              </li>
            ))}
          </ul>
          <Button block icon="plus" onClick={create}>
            {text.add}
          </Button>
        </div>
      )}

      {streak > 0 && (
        <div class="al-streak">
          <Suns log={mornings.value} today={today.value} />
          <p>
            <b>{text.streak(streak)}</b>
            <span>{text.streakHint}</span>
          </p>
        </div>
      )}

      <section class="al-honest">
        <h2>{text.honestTitle}</h2>
        {text.honest.map((line) => (
          <p key={line}>{line}</p>
        ))}
        <div class="grid-2">
          <Button variant="ghost" icon="volume" onClick={onTest}>
            {text.test}
          </Button>
          <Button variant="ghost" icon="calendar" onClick={calendar}>
            {text.calendar}
          </Button>
        </div>
        <p class="muted small">{text.calendarHint}</p>
      </section>

      {editing && (
        <Editor
          key={editing.alarm.id}
          alarm={editing.alarm}
          isNew={editing.isNew}
          onSave={save}
          onDelete={() => {
            const gone = editing.alarm;
            void saveAlarms(list.filter((a) => a.id !== gone.id));
            setEditing(undefined);
            undoToast(common.deleted, () => saveAlarms([...alarms.value, gone]));
          }}
          onClose={() => setEditing(undefined)}
        />
      )}
    </Page>
  );
}
