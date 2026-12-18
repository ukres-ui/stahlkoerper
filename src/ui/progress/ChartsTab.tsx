/** All curves: push-ups, forecast, activity, muscles, endurance, body and food. One block per area, each in its own colour. */
import type { ComponentChildren } from 'preact';
import { appData, derived, profile } from '../../data/store';
import { addDays, diffDays, lastDays, weekStart } from '../../domain/dates';
import { exercise, type Muscle } from '../../domain/exercises';
import { paceSecPerKm } from '../../domain/energy';
import { sumEntries } from '../../domain/nutrition';
import type { DayKey } from '../../domain/types';
import { mean, sum } from '../../domain/util';
import { progress as text, xpReason } from '../../i18n/de';
import { fortschrittV3 as v3 } from '../../i18n/muskeln.v3.de';
import { clock, date, dayMonth, fixed, kcal, month, num } from '../../i18n/format';
import { Chips, Meter } from '../components/base';
import { BarChart, LineChart, type Band, type Point } from '../charts/Charts';
import { Heatmap } from '../charts/Heatmap';
import { MuscleMap } from '../charts/MuscleMap';
import { useSession } from '../remember';

/** A block of charts that belong together: a short heading with a dot in the colour of the area (set by the `ar-*` class). */
function Group({ area, title, children }: { area?: 'kraft' | 'ausdauer' | 'essen'; title: string; children: ComponentChildren }) {
  return (
    <section class={`pg-group${area ? ` ar-${area}` : ''}`}>
      <h2 class="pg-h">
        <i class="pg-dot" aria-hidden="true" />
        {title}
      </h2>
      {children}
    </section>
  );
}

type Range = '28' | '84' | '365' | 'all';
const RANGES: Range[] = ['28', '84', '365', 'all'];

function firstDay(range: Range, today: DayKey): DayKey {
  return range === 'all' ? '0000-00-00' : addDays(today, -Number(range) + 1);
}

/** Days of a map-like list grouped into calendar weeks, oldest first. */
function weekly(today: DayKey, count: number, value: (from: DayKey, to: DayKey) => number) {
  const monday = weekStart(today);
  return Array.from({ length: count }, (_, i) => {
    const from = addDays(monday, -7 * (count - 1 - i));
    return { from, value: value(from, addDays(from, 6)) };
  });
}

function RecordCurve({ range }: { range: Range }) {
  const d = derived.value;
  const from = firstDay(range, d.today);
  let running = 0;
  const all: { day: DayKey; best: number }[] = [];
  for (const [day, best] of [...d.stats.bestSetByDay].sort(([a], [b]) => (a < b ? -1 : 1))) {
    running = Math.max(running, best);
    all.push({ day, best: running });
  }
  if (all.length && all[all.length - 1]!.day < d.today) all.push({ day: d.today, best: running });
  const points: Point[] = all
    .filter((p) => p.day >= from)
    .map((p) => ({ x: diffDays('2020-01-01', p.day), y: p.best, label: dayMonth(p.day), text: num(p.best) }));

  const forecast = d.forecast;
  const band: Band[] | undefined =
    forecast.status === 'ok'
      ? forecast.band.map((b) => ({ x: diffDays('2020-01-01', b.day), low: b.low, mid: b.mid, high: b.high }))
      : undefined;

  const months = (days: number) => text.months(days / 30.44);
  const message =
    forecast.status === 'ok'
      ? text.forecastRange(
          forecast.earlyDay ? month(forecast.earlyDay) : months(forecast.early ?? 0),
          forecast.lateDay ? month(forecast.lateDay) : months(forecast.late ?? 0),
        )
      : forecast.status === 'reached'
        ? text.forecastReached
        : forecast.status === 'noTrend'
          ? text.forecastNone
          : forecast.status === 'tooFar'
            ? text.forecastFar
            : forecast.status === 'stale'
              ? text.forecastStale
              : text.forecastFew;

  return (
    <>
      <LineChart
        title={text.recordCurve}
        hint={text.chartEmptyHint.record}
        points={points}
        band={range === '28' ? undefined : band}
        goal={100}
        goalLabel={text.goalLine}
      />
      <div class="panel forged-soft stack-s">
        <h3>{text.forecastTitle}</h3>
        <p class="lead">{message}</p>
        <p class="muted tiny">{text.forecastNote}</p>
      </div>
    </>
  );
}

export function ChartsTab() {
  const [range, setRange] = useSession<Range>('chart-range', '84');
  const d = derived.value;
  const data = appData.value;
  const p = profile.value;
  const today = d.today;
  const from = firstDay(range, today);
  const weeks = range === '28' ? 4 : range === '84' ? 12 : range === '365' ? 52 : 52;

  const deloadWeeks = new Set(d.history.filter((h) => h.deload).map((h) => weekStart(h.day)));
  const volume = weekly(today, weeks, (a, b) => sum([...d.stats.pushByDay].filter(([day]) => day >= a && day <= b).map(([, v]) => v)));
  const km = weekly(today, weeks, (a, b) => sum(data.cardio.filter((c) => c.day >= a && c.day <= b).map((c) => (c.distanceM ?? 0) / 1000)));
  const minutes = weekly(today, weeks, (a, b) => sum(data.cardio.filter((c) => c.day >= a && c.day <= b).map((c) => c.movingSeconds / 60)));

  const activity = new Map<DayKey, number>();
  const add = (day: DayKey, value: number) => activity.set(day, (activity.get(day) ?? 0) + value);
  for (const s of data.sessions) add(s.day, s.activeSeconds / 60);
  for (const c of data.cardio) add(c.day, c.movingSeconds / 60);
  const minutesByDay = new Map(activity);
  const looseSets = new Map<DayKey, number>();
  for (const s of data.sets) {
    if (s.sessionId) continue;
    // A single set weighs like a minute for the colour, but is shown as a set.
    add(s.day, 1);
    looseSets.set(s.day, (looseSets.get(s.day) ?? 0) + 1);
  }

  const muscles: Partial<Record<Muscle, number>> = {};
  const monday = weekStart(today);
  for (const s of data.sets) {
    if (s.day < monday) continue;
    for (const m of exercise(s.exerciseId)?.muscles ?? []) muscles[m] = (muscles[m] ?? 0) + 1;
  }

  const pacePoints: Point[] = data.cardio
    .filter((c) => c.kind === 'run' && c.day >= from)
    .map((c) => ({ c, pace: paceSecPerKm(c.movingSeconds, c.distanceM) }))
    .filter((x) => x.pace !== undefined)
    .map(({ c, pace }) => ({ x: diffDays('2020-01-01', c.day), y: pace! / 60, label: dayMonth(c.day), text: `${clock(pace!)} min/km` }));

  const weights = data.body.filter((b) => b.weightKg);
  const weightPoints: Point[] = weights
    .filter((b) => b.day >= from)
    .map((b) => {
      const average = mean(weights.filter((w) => w.day > addDays(b.day, -7) && w.day <= b.day).map((w) => w.weightKg!));
      return { x: diffDays('2020-01-01', b.day), y: average ?? b.weightKg!, label: dayMonth(b.day), text: `${num(average ?? b.weightKg!, 1)} kg` };
    });

  const foodDays = lastDays(today, range === '28' ? 28 : 30).map((day) => ({ day, total: sumEntries(data.food.filter((e) => e.day === day)) }));
  // The same goals as on the home and food screens; no calorie line for minors.
  const calorieGoal = d.goals.energy.minor ? undefined : d.goals.energy.kcal;

  const quality: Point[] = data.sets
    .filter((s) => s.source === 'camera' && s.quality !== undefined && s.day >= from)
    .map((s, i) => ({ x: i, y: s.quality!, label: date(s.day), text: num(s.quality!) }));

  const xpBy = new Map<string, number>();
  for (const e of d.xp.entries) xpBy.set(e.reason, (xpBy.get(e.reason) ?? 0) + e.amount);
  const xpMax = Math.max(1, ...xpBy.values());

  return (
    <div class="stack pg-groups">
      <Chips label={text.title} scroll options={RANGES.map((r) => ({ value: r, label: text.ranges[r] }))} selected={[range]} onToggle={setRange} />
      <Group area="kraft" title={v3.groups.strength}>
        <RecordCurve range={range} />
        <BarChart
          title={text.volume}
          hint={text.chartEmptyHint.volume}
          bars={volume.map((w) => ({
            label: dayMonth(w.from),
            value: w.value,
            text: num(w.value),
            mark: deloadWeeks.has(w.from) ? text.deloadMark : undefined,
          }))}
        />
        <LineChart title={text.quality} hint={text.chartEmptyHint.quality} points={quality} />
      </Group>
      <Group area="kraft" title={v3.groups.days}>
        <Heatmap
          today={today}
          values={activity}
          describe={(day) => text.heatValue(Math.round(minutesByDay.get(day) ?? 0), looseSets.get(day) ?? 0)}
        />
      </Group>
      <Group title={v3.groups.muscles}>
        <MuscleMap sets={muscles} />
        <p class="pg-warm-key" aria-hidden="true">
          <span>{v3.mapKey.less}</span>
          <i />
          <span>{v3.mapKey.more}</span>
        </p>
      </Group>
      <Group area="ausdauer" title={v3.groups.endurance}>
        <BarChart title={text.cardioKm} hint={text.chartEmptyHint.cardio} tone="steel" bars={km.map((w) => ({ label: dayMonth(w.from), value: w.value, text: `${fixed(w.value, 1)} km` }))} />
        <BarChart title={text.cardioMin} hint={text.chartEmptyHint.cardio} tone="steel" bars={minutes.map((w) => ({ label: dayMonth(w.from), value: w.value, text: `${num(w.value)} min` }))} />
        <LineChart title={text.paceTrend} hint={text.chartEmptyHint.pace} tone="steel" fromZero={false} points={pacePoints} format={(v) => clock(v * 60)} />
      </Group>
      <Group title={v3.groups.body}>
        <LineChart title={`${text.weight} (${text.weightTrend})`} hint={text.chartEmptyHint.weight} tone="steel" fromZero={false} points={weightPoints} format={(v) => num(v)} />
      </Group>
      {p.foodEnabled && (
        <Group area="essen" title={v3.groups.food}>
          <BarChart
            title={text.kcal}
            hint={text.chartEmptyHint.food}
            goal={calorieGoal}
            bars={foodDays.map((f) => ({ label: dayMonth(f.day), value: f.total.kcal, text: kcal(f.total.kcal) }))}
          />
          <BarChart
            title={text.proteinDay}
            hint={text.chartEmptyHint.food}
            goal={d.goals.proteinG}
            bars={foodDays.map((f) => ({ label: dayMonth(f.day), value: f.total.protein, text: `${num(f.total.protein)} g` }))}
          />
        </Group>
      )}
      {xpBy.size > 0 && (
        <Group title={v3.groups.xp}>
          <div class="panel stack-s">
            <h3>{text.xpSources}</h3>
            {[...xpBy]
              .sort((a, b) => b[1] - a[1])
              .map(([reason, amount]) => (
                <div key={reason}>
                  <p class="small row between">
                    <span>{xpReason[reason as keyof typeof xpReason]}</span>
                    <span class="num pg-xp">{num(amount)} XP</span>
                  </p>
                  <Meter value={amount} max={xpMax} tone="accent" label={`${xpReason[reason as keyof typeof xpReason]}: ${num(amount)} XP`} />
                </div>
              ))}
          </div>
        </Group>
      )}
    </div>
  );
}
