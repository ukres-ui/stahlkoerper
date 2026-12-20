/** Weekly plan: swap days, change days, vacation and calendar reminders (chapter 10). */
import { useEffect, useRef, useState } from 'preact/hooks';
import { appData, derived, profile } from '../../data/store';
import { savePlan, saveProfile } from '../../data/repo';
import { addDays, weekStart, weekday } from '../../domain/dates';
import { buildCalendar } from '../../domain/ics';
import { planWarnings, planWeek, swapDays, weekTemplate, type PlannedDay } from '../../domain/schedule';
import type { DayKey, DayPlanType, Weekday } from '../../domain/types';
import { common, dayType, plan as text, onboarding } from '../../i18n/de';
import { date, dayMonth, longDay, WEEKDAYS_LONG, WEEKDAYS_SHORT } from '../../i18n/format';
import { textFile } from '../../services/share';
import { haptics } from '../../services/haptics';
import { sounds } from '../../services/audio';
import { Banner, Button, Chips, Field, IconButton, Page, Section, Segmented } from '../components/base';
import { Sheet, toast, confirmDialog, undoToast } from '../components/overlay';
import { Icon, type IconName } from '../design/icons';
import { saveFiles } from '../share/save';
import '../design/train-v2.css';

const TYPE_ICON: Record<DayPlanType, IconName> = {
  push: 'dumbbell',
  core: 'target',
  body: 'bolt',
  hiit: 'timer',
  run: 'run',
  mobility: 'repeat',
  rest: 'moon',
};

const TYPES = Object.keys(TYPE_ICON) as DayPlanType[];

export function PlanPage() {
  const d = derived.value;
  const state = appData.value.plan;
  const [which, setWhich] = useState<'this' | 'next'>('this');
  const [selected, setSelected] = useState<DayKey>();
  const [change, setChange] = useState<PlannedDay>();
  /** The list slides after a week was chosen, not when the page opens; swapped days hop once. */
  const [turned, setTurned] = useState(false);
  const [swapped, setSwapped] = useState<readonly DayKey[]>([]);
  const calmDown = useRef<number>();
  useEffect(() => () => clearTimeout(calmDown.current), []);
  const [from, setFrom] = useState(d.today);
  const [to, setTo] = useState(addDays(d.today, 7));

  const covered = state.vacations.some((v) => v.from <= from && v.to >= to);
  const monday = addDays(weekStart(d.today), which === 'next' ? 7 : 0);
  const week = planWeek(state, monday);
  const warnings = [...new Set(planWarnings(week).map((w) => w.kind))];
  const changed = week.some((day) => day.manual);

  const tap = async (day: PlannedDay) => {
    haptics.tap();
    if (day.vacation) return;
    if (!selected) return setSelected(day.day);
    if (selected === day.day) return setSelected(undefined);
    sounds.tick();
    await savePlan({ overrides: swapDays(state, selected, day.day) });
    setSwapped([selected, day.day]);
    clearTimeout(calmDown.current);
    calmDown.current = window.setTimeout(() => setSwapped([]), 700);
    setSelected(undefined);
    toast(text.swapped);
  };

  const status = (day: PlannedDay): keyof typeof text.status => {
    if (d.stats.activeDays.has(day.day)) return 'done';
    if (day.day === d.today) return 'today';
    if (day.type === 'rest' || day.type === 'mobility') return 'rest';
    if (day.day < d.today) return day.day >= state.programStart ? 'missed' : 'before';
    return 'planned';
  };

  const exportCalendar = () => {
    const template = weekTemplate(profile.value.trainingDays, 0);
    const events = [...profile.value.trainingDays]
      .sort((a, b) => a - b)
      .map((weekdayIndex) => ({
        weekday: weekdayIndex,
        title: text.calendarTitle(template[weekdayIndex] === 'push' ? dayType.push.name : text.calendarGeneric),
        description: text.calendarDesc,
        minutes: 30,
      }));
    const url = `${location.origin}${import.meta.env.BASE_URL}`;
    const ics = buildCalendar(events, profile.value.reminderTime, new Date(), url, text.calendarAlarm);
    void saveFiles([textFile('stahlkoerper-training.ics', ics, 'text/calendar')]);
  };

  const toggleDay = async (day: Weekday) => {
    const current = profile.value.trainingDays;
    const days = current.includes(day) ? current.filter((x) => x !== day) : [...current, day];
    if (days.length < 2) return toast(onboarding.daysTooFew);
    if (days.length > 6) return toast(onboarding.daysTooMany);
    const moved = Object.keys(state.overrides).some((k) => k >= d.today);
    if (moved && !(await confirmDialog({ title: text.daysChange, text: text.daysChangeText }))) return;
    await saveProfile({ trainingDays: days.sort((a, b) => a - b) });
  };

  return (
    <Page title={text.title} backTo="heute">
      <Segmented
        label={text.title}
        value={which}
        onChange={(v) => {
          setWhich(v);
          setTurned(true);
          setSelected(undefined);
        }}
        options={[
          { value: 'this', label: text.thisWeek },
          { value: 'next', label: text.nextWeek },
        ]}
      />
      <p class="voice small muted">{text.swapHint}</p>
      <ol class={`wk-days${turned ? (which === 'next' ? ' slide-next' : ' slide-prev') : ''}`} key={which}>
        {week.map((day) => {
          const s = status(day);
          return (
            <li key={day.day} class={`wk-day ${s}${selected === day.day ? ' selected' : ''}${swapped.includes(day.day) ? ' swapped' : ''}`}>
              <button type="button" class="wk-main" aria-pressed={selected === day.day} onClick={() => void tap(day)}>
                <span class="wk-date">
                  <b>{WEEKDAYS_SHORT[weekday(day.day)]}</b>
                  <small>{dayMonth(day.day)}</small>
                </span>
                <span class="item-icon">
                  <Icon name={TYPE_ICON[day.type]} />
                </span>
                <span class="grow">
                  <span class="item-title">{day.vacation ? text.vacation : dayType[day.type].name}</span>
                  <span class="item-sub">{text.status[s]}</span>
                </span>
                {s === 'done' && <Icon name="check" />}
              </button>
              {!day.vacation && <IconButton icon="edit" label={text.changeTitle(longDay(day.day))} size={18} onClick={() => setChange(day)} />}
            </li>
          );
        })}
      </ol>
      {warnings.map((kind) => (
        <Banner key={kind} tone="warn">
          {text.warnings[kind]}
        </Banner>
      ))}
      {changed && (
        <Button
          variant="quiet"
          icon="repeat"
          onClick={async () => {
            const before = state.overrides;
            const overrides = { ...before };
            for (const day of week) delete overrides[day.day];
            await savePlan({ overrides });
            undoToast(text.resetDone, () => savePlan({ overrides: before }));
          }}
        >
          {text.reset}
        </Button>
      )}

      <Section title={text.days}>
        <Chips
          label={text.days}
          options={WEEKDAYS_SHORT.map((label, i) => ({ value: String(i), label }))}
          selected={profile.value.trainingDays.map(String)}
          onToggle={(v) => void toggleDay(Number(v) as Weekday)}
        />
      </Section>

      <Section title={text.vacation}>
        <div class="panel stack-s">
          <p class="small muted">{text.vacationText}</p>
          <div class="grid-2 wk-dates">
            <Field label={text.from}>
              <input class="input" type="date" value={from} onInput={(e) => setFrom(e.currentTarget.value || d.today)} />
            </Field>
            <Field label={text.to}>
              <input class="input" type="date" value={to} min={from} onInput={(e) => setTo(e.currentTarget.value || from)} />
            </Field>
          </div>
          <Button
            variant="ghost"
            block
            icon={covered ? 'check' : 'sun'}
            disabled={to < from || covered}
            onClick={async () => {
              // Ranges lying inside the new one are replaced, not listed twice.
              const others = state.vacations.filter((v) => !(v.from >= from && v.to <= to));
              await savePlan({ vacations: [...others, { from, to }].sort((a, b) => (a.from < b.from ? -1 : 1)) });
              toast(common.saved);
            }}
          >
            {covered ? text.vacationSet : text.addVacation}
          </Button>
          {state.vacations.map((v) => (
            <div key={v.from + v.to} class="row between">
              <span class="num">{text.range(date(v.from), date(v.to))}</span>
              <Button
                small
                variant="quiet"
                onClick={async () => {
                  const before = state.vacations;
                  await savePlan({ vacations: before.filter((x) => x !== v) });
                  undoToast(common.deleted, () => savePlan({ vacations: before }));
                }}
              >
                {text.removeVacation}
              </Button>
            </div>
          ))}
        </div>
      </Section>

      <Section title={text.reminders}>
        <div class="panel stack-s">
          <p class="small">{text.remindersText}</p>
          <Field label={text.reminderTime}>
            <input
              class="input"
              type="time"
              value={profile.value.reminderTime}
              onChange={(e) => e.currentTarget.value && void saveProfile({ reminderTime: e.currentTarget.value })}
            />
          </Field>
          <Button variant="ghost" block icon="calendar" onClick={exportCalendar}>
            {text.calendarButton}
          </Button>
          <p class="tiny muted">{text.calendarIos}</p>
          <p class="tiny muted">{text.calendarAndroid}</p>
        </div>
      </Section>

      {change && (
        <Sheet title={text.changeTitle(WEEKDAYS_LONG[weekday(change.day)]!)} onClose={() => setChange(undefined)}>
          <div class="list">
            {TYPES.map((type) => (
              <button
                key={type}
                type="button"
                class="item"
                aria-pressed={change.type === type}
                onClick={async () => {
                  await savePlan({ overrides: { ...state.overrides, [change.day]: type } });
                  setChange(undefined);
                }}
              >
                <span class="item-icon">
                  <Icon name={TYPE_ICON[type]} />
                </span>
                <span class="grow">
                  <span class="item-title">{dayType[type].name}</span>
                  <span class="item-sub">{dayType[type].about}</span>
                </span>
                {change.type === type && <Icon name="check" />}
              </button>
            ))}
          </div>
        </Sheet>
      )}
    </Page>
  );
}
