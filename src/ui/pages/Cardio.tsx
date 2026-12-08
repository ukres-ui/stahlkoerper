/** Endurance: week overview, recording, learn to run, timers, manual entries (chapter 7). */
import { useEffect, useState, useRef } from 'preact/hooks';
import { appData, derived, profile } from '../../data/store';
import { getRoute, remove, saveCardio, savePlan } from '../../data/repo';
import { addDays, toDayKey, weekStart } from '../../domain/dates';
import { cardioKcal, DEFAULT_WEIGHT_KG, paceSecPerKm, speedKmh } from '../../domain/energy';
import { bestKilometre, replay, simplify } from '../../domain/geo';
import { parseGpx, toGpx } from '../../domain/gpx';
import { LEARN_RUN_SESSIONS, LEARN_RUN_WEEKS } from '../../domain/intervals';
import type { CardioKind, CardioLog, Route } from '../../domain/types';
import { sum } from '../../domain/util';
import { cardio as text, cardioKind, common } from '../../i18n/de';
import { clock, date, duration, fixed, kcal, km, longDay, num, pace, time } from '../../i18n/format';
import { href, navigate, route } from '../../app/router';
import { textFile } from '../../services/share';
import { Banner, Button, Chips, Empty, Field, NumberInput, Page, Section, Stat } from '../components/base';
import { Sheet, toast, undoToast } from '../components/overlay';
import { Icon, type IconName } from '../design/icons';
import { RouteView } from '../components/RouteView';
import { MapView } from '../components/MapView';
import { saveFiles } from '../share/save';

export const KIND_ICON: Record<CardioKind, IconName> = {
  run: 'run',
  walk: 'mountain',
  bike: 'repeat',
  rope: 'bolt',
  swim: 'water',
  other: 'heart',
  interval: 'timer',
};

const MANUAL_KINDS: CardioKind[] = ['run', 'walk', 'bike', 'rope', 'swim', 'other'];

function weekSums(from: string) {
  const to = addDays(from, 6);
  const list = appData.value.cardio.filter((c) => c.day >= from && c.day <= to);
  return {
    km: sum(list.map((c) => (c.distanceM ?? 0) / 1000)),
    minutes: sum(list.map((c) => c.movingSeconds)) / 60,
    list,
  };
}

function WeekOverview() {
  const today = derived.value.today;
  const monday = weekStart(today);
  const current = weekSums(monday);
  const previous = weekSums(addDays(monday, -7));
  const high = previous.minutes >= 40 && current.minutes > previous.minutes * 1.1;
  const days = Array.from({ length: 7 }, (_, i) => {
    const day = addDays(monday, i);
    return sum(current.list.filter((c) => c.day === day).map((c) => c.movingSeconds)) / 60;
  });
  const max = Math.max(30, ...days);
  return (
    <Section title={text.week}>
      <div class="panel stack">
        <div class="row between">
          <Stat value={fixed(current.km, 1)} label={text.weekKm} />
          <Stat value={num(current.minutes)} label={text.weekMin} />
          <div class="mini-bars" aria-hidden="true">
            {days.map((m, i) => (
              <i key={i} style={{ height: `${Math.max(6, (m / max) * 100)}%`, animationDelay: `${i * 50}ms` }} class={m ? 'on' : ''} />
            ))}
          </div>
        </div>
        {previous.minutes > 0 && <Banner tone={high ? 'warn' : 'good'}>{high ? text.loadHigh : text.loadOk}</Banner>}
      </div>
    </Section>
  );
}

function LearnRun() {
  const plan = appData.value.plan;
  const [choose, setChoose] = useState(false);
  const done = plan.runWeek > LEARN_RUN_WEEKS;
  const week = Math.min(LEARN_RUN_WEEKS, plan.runWeek);
  const session = Math.min(LEARN_RUN_SESSIONS, plan.runSessionsDone + 1);
  return (
    <div class="panel stack-s">
      <div class="row between">
        <h3>{text.learn}</h3>
        <Icon name="run" class="accent" />
      </div>
      <p class="muted small">{done ? text.learnDone : text.learnSub(week, session)}</p>
      <ol class="weeks" aria-label={text.learnSub(week, session)}>
        {Array.from({ length: LEARN_RUN_WEEKS }, (_, i) => (
          <li key={i} class={i + 1 < plan.runWeek ? 'past' : i + 1 === week && !done ? 'on' : ''}>
            {i + 1}
          </li>
        ))}
      </ol>
      <p class="small">{text.learnAbout}</p>
      <Button variant="primary" block icon="play" href={href('timer', { learn: 1 })}>
        {text.learnStart}
      </Button>
      <div class="row between">
        <Button small variant="quiet" icon="repeat" onClick={() => void savePlan({ runSessionsDone: 0, runWeek: week })}>
          {text.repeatWeek}
        </Button>
        <Button small variant="quiet" onClick={() => setChoose(true)}>
          {text.chooseWeek}
        </Button>
      </div>
      {choose && (
        <Sheet title={text.chooseWeek} onClose={() => setChoose(false)}>
          <div class="grid-3">
            {Array.from({ length: LEARN_RUN_WEEKS }, (_, i) => i + 1).map((w) => (
              <Button
                key={w}
                variant={w === week ? 'primary' : 'default'}
                onClick={() => {
                  void savePlan({ runWeek: w, runSessionsDone: 0 });
                  setChoose(false);
                }}
              >
                {w}
              </Button>
            ))}
          </div>
        </Sheet>
      )}
    </div>
  );
}

function ManualSheet({ onClose }: { onClose: () => void }) {
  const [kind, setKind] = useState<CardioKind>('run');
  const [day, setDay] = useState(derived.value.today);
  const [clockTime, setClockTime] = useState(() => time(Date.now()));
  const [minutes, setMinutes] = useState<number>();
  const [distance, setDistance] = useState<number>();
  const [hr, setHr] = useState<number>();
  const [rpe, setRpe] = useState<number>();
  const [error, setError] = useState('');
  const saving = useRef(false);

  const save = async () => {
    if (!minutes) return setError(text.needDuration);
    if (minutes > 360) return setError(text.tooLong);
    // A second tap while saving would store the session twice.
    if (saving.current) return;
    saving.current = true;
    const startedAt = new Date(`${day}T${clockTime || '12:00'}`).getTime() || Date.now();
    const distanceM = distance ? distance * 1000 : undefined;
    await saveCardio({
      day,
      startedAt,
      endedAt: startedAt + minutes * 60_000,
      kind,
      distanceM,
      movingSeconds: Math.round(minutes * 60),
      kcal: cardioKcal(kind, minutes * 60, distanceM, profile.value.weightKg ?? DEFAULT_WEIGHT_KG),
      avgHr: hr,
      rpe,
      source: 'manual',
    });
    toast(common.saved);
    onClose();
  };

  return (
    <Sheet title={text.manual} onClose={onClose}>
      <Chips label={text.kind} options={MANUAL_KINDS.map((k) => ({ value: k, label: cardioKind[k] }))} selected={[kind]} onToggle={setKind} />
      <div class="grid-2">
        <Field label={text.date}>
          <input class="input" type="date" value={day} max={derived.value.today} onInput={(e) => setDay(e.currentTarget.value || derived.value.today)} />
        </Field>
        <Field label={text.time}>
          <input class="input" type="time" value={clockTime} onInput={(e) => setClockTime(e.currentTarget.value)} />
        </Field>
        <Field label={text.duration}>
          <NumberInput value={minutes} onChange={setMinutes} unit="min" label={text.duration} clearOnError />
        </Field>
        <Field label={text.distance} hint={common.optional}>
          <NumberInput value={distance} onChange={setDistance} unit="km" max={500} label={text.distance} />
        </Field>
        <Field label={text.heart} hint={common.optional}>
          <NumberInput value={hr} onChange={setHr} unit="bpm" max={230} integer label={text.heart} />
        </Field>
        <Field label={text.effort} hint={common.optional}>
          <NumberInput value={rpe} onChange={setRpe} min={1} max={10} integer label={text.effort} />
        </Field>
      </div>
      {error && (
        <p class="bad" role="alert">
          {error}
        </p>
      )}
      <Button variant="primary" block onClick={() => void save()}>
        {common.save}
      </Button>
    </Sheet>
  );
}

async function importGpx(file: File) {
  try {
    const points = parseGpx(await file.text());
    const state = replay(points, 'run');
    const first = points[0]!;
    const last = points[points.length - 1]!;
    const moving = Math.round(state.movingMs / 1000) || Math.round((last.t - first.t) / 1000);
    const log = await saveCardio(
      {
        day: toDayKey(first.t),
        startedAt: first.t,
        endedAt: last.t,
        kind: 'run',
        title: file.name.replace(/\.gpx$/i, ''),
        distanceM: Math.round(state.distanceM),
        movingSeconds: moving,
        kcal: cardioKcal('run', moving, state.distanceM, profile.value.weightKg ?? DEFAULT_WEIGHT_KG),
        elevationGainM: Math.round(state.elevationGainM),
        bestKmSec: bestKilometre(state.points),
        source: 'import',
      },
      { points: state.points, simplified: simplify(state.points), splitsSec: state.splitsSec, laps: [] },
    );
    toast(text.imported);
    navigate('ausdauer', { id: log.id });
  } catch {
    toast(text.importFailed, { duration: 5000 });
  }
}

function Detail({ log }: { log: CardioLog }) {
  const [track, setTrack] = useState<Route>();
  const [map, setMap] = useState(profile.value.mapTiles);
  useEffect(() => {
    if (log.routeId) void getRoute(log.routeId).then(setTrack);
  }, [log.routeId]);
  const p = paceSecPerKm(log.movingSeconds, log.distanceM);
  const speed = speedKmh(log.movingSeconds, log.distanceM);
  const gaps = track?.points.filter((x) => x.gap).length ?? 0;
  const splits = track?.splitsSec ?? [];
  const fastest = Math.min(...splits);
  const slowest = Math.max(...splits);

  const exportGpx = () => {
    if (!track) return;
    void saveFiles([textFile(`stahlkoerper-${log.day}.gpx`, toGpx(log.title ?? cardioKind[log.kind], track.points), 'application/gpx+xml')]);
  };

  return (
    <Page title={log.title ?? cardioKind[log.kind]} backTo="ausdauer">
      <p class="muted">
        {longDay(log.day)}, {time(log.startedAt)}
      </p>
      {track && track.simplified.length > 1 && (
        <div class="panel stack-s">
          {map ? <MapView points={track.simplified} /> : <RouteView points={track.simplified} />}
          {!map && (
            <Button small variant="quiet" icon="map" onClick={() => setMap(true)}>
              {text.showMap}
            </Button>
          )}
        </div>
      )}
      <div class="grid-2 enter">
        {log.distanceM ? <Stat value={km(log.distanceM)} label={text.distance} /> : null}
        <Stat value={clock(log.movingSeconds)} label={text.moving} />
        {p && log.kind !== 'bike' ? <Stat value={pace(p).replace(' min/km', '')} label={`${text.pace} (min/km)`} /> : null}
        {speed && log.kind === 'bike' ? <Stat value={num(speed, 1)} label={`${text.speed} (km/h)`} /> : null}
        <Stat value={num(log.kcal)} label={text.kcalEstimated} />
        {log.elevationGainM ? <Stat value={`${num(log.elevationGainM)} m`} label={text.elevation} /> : null}
        {log.avgHr ? <Stat value={num(log.avgHr)} label={text.heart} /> : null}
      </div>
      {splits.length > 0 && (
        <Section title={text.splits}>
          <ol class="splits">
            {splits.map((s, i) => (
              <li key={i}>
                <span>{i + 1} km</span>
                <span class="split-bar">
                  <i
                    class={s === fastest ? 'best' : ''}
                    style={{ transform: `scaleX(${slowest === fastest ? 1 : 0.4 + (0.6 * (slowest - s)) / (slowest - fastest)})`, animationDelay: `${i * 60}ms` }}
                  />
                </span>
                <span class="num">{clock(s)}</span>
              </li>
            ))}
          </ol>
        </Section>
      )}
      {track && track.laps.length > 0 && (
        <Section title={text.laps}>
          <ol class="list panel">
            {track.laps.map((s, i) => (
              <li key={i} class="item">
                <span class="grow">{i + 1}</span>
                <span class="num">{clock(s)}</span>
              </li>
            ))}
          </ol>
        </Section>
      )}
      {gaps > 0 && <Banner tone="warn">{text.gaps(gaps)}</Banner>}
      {track && (
        <Button block icon="share" onClick={exportGpx}>
          {text.exportGpx}
        </Button>
      )}
      <Button
        variant="danger"
        block
        icon="trash"
        onClick={async () => {
          const undo = await remove('cardio', log.id);
          undoToast(common.deleted, undo);
          navigate('ausdauer', undefined, { replace: true });
        }}
      >
        {common.delete}
      </Button>
    </Page>
  );
}

export function CardioPage() {
  const id = route.value.params.get('id');
  const [manual, setManual] = useState(route.value.params.get('manual') === '1');
  const [limit, setLimit] = useState(8);
  const log = id ? appData.value.cardio.find((c) => c.id === id) : undefined;
  if (log) return <Detail log={log} />;
  const recent = [...appData.value.cardio].reverse();

  return (
    <Page title={text.title}>
      <a class="hero forged slim" href={href('lauf')}>
        <span class="record-dot" aria-hidden="true" />
        <span class="grow">
          <span class="hero-title small-title">{text.record}</span>
          <span class="muted small">{text.recordSub}</span>
        </span>
        <Icon name="play" size={28} class="accent" />
      </a>
      <WeekOverview />
      <LearnRun />
      <div class="grid-2">
        <Button href={href('timer')} icon="timer" class="tall">
          {text.timers}
        </Button>
        <Button icon="plus" class="tall" onClick={() => setManual(true)}>
          {text.manual}
        </Button>
      </div>
      <Section title={text.recent}>
        {recent.length === 0 ? (
          <Empty icon="run" title={text.empty}>
            {text.emptyText}
          </Empty>
        ) : (
          <div class="list panel">
            {recent.slice(0, limit).map((c) => (
              <a key={c.id} class="item" href={href('ausdauer', { id: c.id })}>
                <span class="item-icon">
                  <Icon name={KIND_ICON[c.kind]} />
                </span>
                <span class="grow">
                  <span class="item-title">{c.title ?? cardioKind[c.kind]}</span>
                  <span class="item-sub">
                    {date(c.day)}, {duration(c.movingSeconds)}
                  </span>
                </span>
                <span class="item-value">{c.distanceM ? km(c.distanceM) : kcal(c.kcal)}</span>
              </a>
            ))}
          </div>
        )}
        {recent.length > limit && (
          <Button variant="quiet" block onClick={() => setLimit(limit + 20)}>
            {text.showMore}
          </Button>
        )}
      </Section>
      <label class="btn ghost block file-button">
        <Icon name="upload" size={22} />
        <span>{text.importGpx}</span>
        <input
          type="file"
          accept=".gpx,application/gpx+xml,text/xml"
          class="sr-only"
          onChange={(e) => {
            const file = e.currentTarget.files?.[0];
            if (file) void importGpx(file);
            e.currentTarget.value = '';
          }}
        />
      </label>
      {manual && <ManualSheet onClose={() => setManual(false)} />}
    </Page>
  );
}
