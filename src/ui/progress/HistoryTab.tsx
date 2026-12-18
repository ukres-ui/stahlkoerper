/** Everything that was entered, newest first, with editing and deleting (undo included). */
import { useState } from 'preact/hooks';
import { appData, derived } from '../../data/store';
import { remove, updateSession, updateSet, saveBody } from '../../data/repo';
import type { CardioLog, DayKey, SetLog, WorkoutSession, BodyMetric } from '../../domain/types';
import { cardioKind, common, progress as text, food as foodText } from '../../i18n/de';
import { exerciseName } from '../../i18n/exercises.de';
import { clock, duration, km, longDay, num, time } from '../../i18n/format';
import { href } from '../../app/router';
import { Button, Chips, Empty, Field, Stepper, TextInput, NumberInput } from '../components/base';
import { Sheet, toast, undoToast } from '../components/overlay';
import { Icon, type IconName } from '../design/icons';
import { KIND_ICON } from '../pages/Cardio';
import { useSession } from '../remember';

type Filter = 'all' | 'sets' | 'sessions' | 'cardio' | 'body';

type Item =
  | { type: 'sets'; day: DayKey; at: number; row: SetLog }
  | { type: 'sessions'; day: DayKey; at: number; row: WorkoutSession }
  | { type: 'cardio'; day: DayKey; at: number; row: CardioLog }
  | { type: 'body'; day: DayKey; at: number; row: BodyMetric };

const setValue = (s: SetLog) => (s.reps ? num(s.reps) : s.seconds ? duration(s.seconds) : '–');

function BodyEditSheet({ row, onClose }: { row: BodyMetric; onClose: () => void }) {
  const [weight, setWeight] = useState(row.weightKg);
  const [waist, setWaist] = useState(row.waistCm);
  return (
    <Sheet title={foodText.weightTitle} onClose={onClose}>
      <p class="muted small">{longDay(row.day)}</p>
      <div class="grid-2">
        <Field label={foodText.weightLabel}>
          <NumberInput value={weight} onChange={setWeight} unit="kg" min={20} max={350} label={foodText.weightLabel} />
        </Field>
        <Field label={foodText.waistLabel} hint={common.optional}>
          <NumberInput value={waist} onChange={setWaist} unit="cm" min={30} max={250} label={foodText.waistLabel} />
        </Field>
      </div>
      <div class="row">
        <Button
          variant="danger"
          icon="trash"
          onClick={async () => {
            onClose();
            undoToast(common.deleted, await remove('body', row.id));
          }}
        >
          {common.delete}
        </Button>
        <Button
          variant="primary"
          class="grow"
          disabled={!weight && !waist}
          onClick={async () => {
            await saveBody(row.day, { weightKg: weight, waistCm: waist });
            toast(common.saved);
            onClose();
          }}
        >
          {common.save}
        </Button>
      </div>
    </Sheet>
  );
}

function SetSheet({ set, onClose }: { set: SetLog; onClose: () => void }) {
  const seconds = !set.reps && !!set.seconds;
  const [value, setValue_] = useState((seconds ? set.seconds : set.reps) ?? 0);
  return (
    <Sheet title={text.editSet} onClose={onClose}>
      <p class="lead">{exerciseName(set.exerciseId)}</p>
      <p class="muted small">
        {longDay(set.day)}, {time(set.at)}, {text.source[set.source]}
      </p>
      <Stepper value={value} onChange={setValue_} min={0} max={3600} label={seconds ? common.seconds : common.reps} />
      {set.quality !== undefined && (
        <p class="muted small">
          {text.quality}: {num(set.quality)}
        </p>
      )}
      <div class="row">
        <Button
          variant="danger"
          icon="trash"
          onClick={async () => {
            onClose();
            undoToast(common.deleted, await remove('sets', set.id));
          }}
        >
          {common.delete}
        </Button>
        <Button
          variant="primary"
          class="grow"
          onClick={async () => {
            await updateSet(set.id, seconds ? { seconds: value } : { reps: value });
            toast(common.saved);
            onClose();
          }}
        >
          {common.save}
        </Button>
      </div>
    </Sheet>
  );
}

function SessionSheet({ session, onClose }: { session: WorkoutSession; onClose: () => void }) {
  const [note, setNote] = useState(session.note ?? '');
  const sets = appData.value.sets.filter((s) => s.sessionId === session.id);
  return (
    <Sheet title={session.title} onClose={onClose}>
      <p class="muted small">
        {longDay(session.day)}, {time(session.startedAt)}, {duration(session.activeSeconds)}, {num(session.kcal)} kcal
      </p>
      <ul class="list">
        {sets.map((s) => (
          <li key={s.id} class="item">
            <span class="grow">{exerciseName(s.exerciseId)}</span>
            <span class="item-value">{setValue(s)}</span>
          </li>
        ))}
      </ul>
      <Field label={text.note} hint={common.optional}>
        <TextInput value={note} onCommit={setNote} label={text.note} />
      </Field>
      <div class="row">
        <Button
          variant="danger"
          icon="trash"
          onClick={async () => {
            onClose();
            undoToast(common.deleted, await remove('sessions', session.id));
          }}
        >
          {common.delete}
        </Button>
        <Button
          variant="primary"
          class="grow"
          onClick={async () => {
            await updateSession(session.id, { note: note.trim() || undefined });
            toast(common.saved);
            onClose();
          }}
        >
          {common.save}
        </Button>
      </div>
    </Sheet>
  );
}

export function HistoryTab() {
  const [filter, setFilter] = useSession<Filter>('history-filter', 'all');
  const [limit, setLimit] = useState(40);
  const [open, setOpen] = useState<Item>();
  const data = appData.value;
  const implausible = derived.value.stats.implausibleSets;

  const items: Item[] = [];
  const want = (t: Filter) => filter === 'all' || filter === t;
  if (want('sessions')) for (const row of data.sessions) items.push({ type: 'sessions', day: row.day, at: row.startedAt, row });
  if (want('sets')) {
    // Inside "all", sets of a workout are shown with their workout.
    for (const row of data.sets) if (filter === 'sets' || !row.sessionId) items.push({ type: 'sets', day: row.day, at: row.at, row });
  }
  if (want('cardio')) for (const row of data.cardio) items.push({ type: 'cardio', day: row.day, at: row.startedAt, row });
  if (want('body')) for (const row of data.body) items.push({ type: 'body', day: row.day, at: row.createdAt, row });
  items.sort((a, b) => (a.day === b.day ? b.at - a.at : a.day < b.day ? 1 : -1));
  const shown = items.slice(0, limit);

  const line = (item: Item): { icon: IconName; area: 'kraft' | 'ausdauer' | 'body'; title: string; sub: string; value: string; link?: string } => {
    switch (item.type) {
      case 'sets':
        return {
          icon: item.row.source === 'camera' ? 'camera' : 'dumbbell',
          area: 'kraft',
          title: exerciseName(item.row.exerciseId),
          sub: `${time(item.row.at)}, ${text.source[item.row.source]}${implausible.has(item.row.id) ? `, ${text.typo}` : ''}`,
          value: setValue(item.row),
        };
      case 'sessions':
        return { icon: 'medal', area: 'kraft', title: item.row.title, sub: time(item.row.startedAt), value: duration(item.row.activeSeconds) };
      case 'cardio':
        return {
          icon: KIND_ICON[item.row.kind],
          area: 'ausdauer',
          title: item.row.title ?? cardioKind[item.row.kind],
          sub: time(item.row.startedAt),
          value: item.row.distanceM ? km(item.row.distanceM) : clock(item.row.movingSeconds),
          link: href('ausdauer', { id: item.row.id }),
        };
      case 'body':
        return {
          icon: 'scale',
          area: 'body',
          title: text.weight,
          sub: item.row.waistCm ? `${num(item.row.waistCm)} cm` : '',
          value: item.row.weightKg ? `${num(item.row.weightKg, 1)} kg` : '–',
        };
    }
  };

  let previous = '';
  return (
    <div class="stack">
      <Chips
        label={text.history}
        scroll
        options={(Object.keys(text.historyFilter) as Filter[]).map((f) => ({ value: f, label: text.historyFilter[f] }))}
        selected={[filter]}
        onToggle={(f) => {
          setFilter(f);
          setLimit(40);
        }}
      />
      {!shown.length && <Empty icon="history" title={text.historyEmpty} />}
      <ol class="list timeline">
        {shown.map((item) => {
          const { icon, area, title, sub, value, link } = line(item);
          const header = item.day !== previous;
          previous = item.day;
          const content = (
            <>
              <span class={`item-icon ar-${area}`}>
                <Icon name={icon} size={20} />
              </span>
              <span class="grow">
                <span class="item-title">{title}</span>
                <span class="item-sub">{sub}</span>
              </span>
              <span class="item-value">{value}</span>
            </>
          );
          return (
            <li key={item.row.id}>
              {header && <h3 class="timeline-day">{longDay(item.day)}</h3>}
              {link ? (
                <a class="item" href={link}>
                  {content}
                </a>
              ) : (
                <button
                  type="button"
                  class="item"
                  onClick={() => setOpen(item)}
                >
                  {content}
                </button>
              )}
            </li>
          );
        })}
      </ol>
      {items.length > limit && (
        <Button variant="quiet" block onClick={() => setLimit(limit + 60)}>
          {text.showMore}
        </Button>
      )}
      {open?.type === 'sets' && <SetSheet set={open.row} onClose={() => setOpen(undefined)} />}
      {open?.type === 'body' && <BodyEditSheet row={open.row} onClose={() => setOpen(undefined)} />}
      {open?.type === 'sessions' && <SessionSheet session={open.row} onClose={() => setOpen(undefined)} />}
    </div>
  );
}
