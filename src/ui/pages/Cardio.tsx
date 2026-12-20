/** Endurance (Version 2 "Tinte"): start cards, "Meine Reise", weekly goal, learn to run, the map, timers and manual entries (chapter 7). */
import { TrainingSwitch } from '../components/TrainingSwitch';
import { FEATURES } from '../../features';
import { useEffect, useState, useRef } from 'preact/hooks';
import { appData, derived, profile } from '../../data/store';
import { getRoute, remove, saveCardio, savePlan } from '../../data/repo';
import { toDayKey } from '../../domain/dates';
import { cardioKcal, DEFAULT_WEIGHT_KG, paceSecPerKm, speedKmh } from '../../domain/energy';
import { bestKilometre, replay, simplify } from '../../domain/geo';
import { parseGpx, toGpx } from '../../domain/gpx';
import { LEARN_RUN_SESSIONS, LEARN_RUN_WEEKS } from '../../domain/intervals';
import type { CardioKind, CardioLog, Route } from '../../domain/types';
import { cardio as text, cardioKind, common } from '../../i18n/de';
import { cardioUi } from '../../i18n/cardio.de';
import { ausdauerV2 as v2 } from '../../i18n/ausdauer.v2.de';
import { farbe } from '../../i18n/farbe.v3.de';
import { clock, date, duration, fixed, kcal, km, longDay, num, pace, time } from '../../i18n/format';
import { href, navigate, route } from '../../app/router';
import { textFile } from '../../services/share';
import { AreaSection } from '../components/Area';
import { Banner, Button, Chips, Empty, Field, NumberInput, Page, Stat } from '../components/base';
import { Row } from '../components/Row';
import { Sheet, toast, undoToast } from '../components/overlay';
import { Icon, type IconName } from '../design/icons';
import { MapView } from '../components/MapView';
import { NearbyMap } from '../components/NearbyMap';
import { saveFiles } from '../share/save';
import { Journey } from '../cardio/Journey';
import { StartCards } from '../cardio/KindCards';
import { MiniRoute } from '../cardio/MiniRoute';
import { MyTrip, TripEntry } from '../cardio/MyTrip';
import { useRecentRoutes } from '../cardio/routes';
import { RunPath } from '../cardio/RunPath';
import { Splits } from '../cardio/Splits';
import { WeekGoal } from '../cardio/WeekGoal';

export const KIND_ICON: Record<CardioKind, IconName> = {
  run: 'run',
  walk: 'walk',
  bike: 'bike',
  rope: 'bolt',
  swim: 'water',
  other: 'heart',
  interval: 'timer',
};

const MANUAL_KINDS: CardioKind[] = ['run', 'walk', 'bike', 'rope', 'swim', 'other'];

function LearnRun() {
  const plan = appData.value.plan;
  const [choose, setChoose] = useState(false);
  const done = plan.runWeek > LEARN_RUN_WEEKS;
  const week = Math.min(LEARN_RUN_WEEKS, plan.runWeek);
  const session = Math.min(LEARN_RUN_SESSIONS, plan.runSessionsDone + 1);
  return (
    <section class="section">
      <div class="panel learn-card">
        <div class="learn-head">
          <span class="item-icon toned tone-ausdauer">
            <Icon name="run" />
          </span>
          <span class="grow">
            <span class="item-title">{text.learn}</span>
            <span class="item-sub">{done ? text.learnDone : v2.learnWhere(week, session)}</span>
          </span>
          <Button small variant="primary" icon="play" href={href('timer', { learn: 1 })}>
            {v2.learnGo}
          </Button>
        </div>
        {/* The nine weeks stay one tap away, so the card itself stays small. */}
        <details class="ad-fold">
          <summary>
            {v2.learnPath}
            <Icon name="down" size={18} />
          </summary>
          <div class="learn-body">
            <RunPath week={plan.runWeek} sessionsDone={plan.runSessionsDone} />
            <p class="small muted">{cardioUi.pathLongest}</p>
            <p class="small">{text.learnAbout}</p>
            <div class="row between">
              <Button small variant="quiet" icon="repeat" onClick={() => void savePlan({ runSessionsDone: 0, runWeek: week })}>
                {text.repeatWeek}
              </Button>
              <Button small variant="quiet" onClick={() => setChoose(true)}>
                {text.chooseWeek}
              </Button>
            </div>
          </div>
        </details>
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
    </section>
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
    try {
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
    } catch {
      // Nothing was stored: the button must work again.
      saving.current = false;
      return setError(common.shareFailed);
    }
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
  useEffect(() => {
    // Another entry (back and forward in the history) must not show the map and the GPX file of the one before.
    setTrack(undefined);
    if (!log.routeId) return;
    let stale = false;
    void getRoute(log.routeId).then((found) => !stale && setTrack(found));
    return () => {
      stale = true;
    };
  }, [log.routeId]);
  const p = paceSecPerKm(log.movingSeconds, log.distanceM);
  const speed = speedKmh(log.movingSeconds, log.distanceM);
  const gaps = track?.points.filter((x) => x.gap).length ?? 0;
  const splits = track?.splitsSec ?? [];

  const exportGpx = () => {
    if (!track) return;
    void saveFiles([textFile(`stahlkoerper-${log.day}.gpx`, toGpx(log.title ?? cardioKind[log.kind], track.points), 'application/gpx+xml')]);
  };

  return (
    <Page title={log.title ?? cardioKind[log.kind]} backTo="ausdauer">
      <p class="muted">
        {longDay(log.day)}, {time(log.startedAt)}
      </p>
      {track && track.simplified.length > 1 && <MapView points={track.simplified} track={track.points} height={340} replay />}
      <div class="ad-stats enter">
        {log.distanceM ? (
          <Stat
            value={
              <>
                {fixed(log.distanceM / 1000, 2)}
                <small>km</small>
              </>
            }
            label={text.distance}
          />
        ) : null}
        <Stat value={clock(log.movingSeconds)} label={text.moving} />
        {p && log.kind !== 'bike' ? <Stat value={pace(p).replace(' min/km', '')} label={v2.stats.pace} /> : null}
        {speed && log.kind === 'bike' ? <Stat value={num(speed, 1)} label={v2.stats.speed} /> : null}
        <Stat value={num(log.kcal)} label={text.kcalEstimated} />
        {log.elevationGainM ? <Stat value={`${num(log.elevationGainM)} m`} label={text.elevation} /> : null}
        {log.avgHr ? <Stat value={num(log.avgHr)} label={text.heart} /> : null}
      </div>
      {splits.length > 0 && (
        <AreaSection title={text.splits} tone="ausdauer">
          <Splits splits={splits} />
        </AreaSection>
      )}
      {track && track.laps.length > 0 && (
        <AreaSection title={text.laps} tone="ausdauer">
          <ol class="list panel">
            {track.laps.map((s, i) => (
              <li key={i} class="item">
                <span class="grow">{i + 1}</span>
                <span class="num">{clock(s)}</span>
              </li>
            ))}
          </ol>
        </AreaSection>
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
  // "Meine Reise" has a page of its own, reached with ?reise=1 so the router needs no new path.
  if (route.value.params.get('reise')) return <MyTrip />;
  return <Overview manual={manual} setManual={setManual} limit={limit} setLimit={setLimit} />;
}

function Overview({ manual, setManual, limit, setLimit }: { manual: boolean; setManual: (v: boolean) => void; limit: number; setLimit: (v: number) => void }) {
  const recent = [...appData.value.cardio].reverse();
  const routes = useRecentRoutes(limit);

  return (
    <Page title={text.title}>
      <TrainingSwitch />
      <AreaSection title={farbe.ausdauer.start} tone="ausdauer">
        <StartCards />
      </AreaSection>
      <TripEntry />
      <WeekGoal />
      <LearnRun />
      <Journey />
      {FEATURES.nearbyMap && <NearbyMap height={320} />}
      <AreaSection title={v2.tools} tone="ausdauer">
        <div class="list panel">
          <Row icon="timer" tone="ausdauer" title={text.timers} sub={cardioUi.timersSub} to={href('timer')} />
          <Row icon="plus" tone="ausdauer" title={text.manual} sub={cardioUi.manualSub} onClick={() => setManual(true)} />
        </div>
      </AreaSection>
      <AreaSection title={text.recent} tone="ausdauer">
        {recent.length === 0 ? (
          <Empty icon="run" title={text.empty}>
            {text.emptyText}
          </Empty>
        ) : (
          <div class="list panel">
            {recent.slice(0, limit).map((c) => {
              const drawn = routes.find((r) => r.log.id === c.id);
              return (
                <a key={c.id} class="item" href={href('ausdauer', { id: c.id })}>
                  <span class="item-icon toned tone-ausdauer">{drawn ? <MiniRoute points={drawn.points} /> : <Icon name={KIND_ICON[c.kind]} />}</span>
                  <span class="grow">
                    <span class="item-title">{c.title ?? cardioKind[c.kind]}</span>
                    <span class="item-sub">{v2.recentSub(date(c.day), duration(c.movingSeconds))}</span>
                  </span>
                  <span class="item-value ad-value num">{c.distanceM ? km(c.distanceM) : kcal(c.kcal)}</span>
                </a>
              );
            })}
          </div>
        )}
        {recent.length > limit && (
          <Button variant="quiet" block onClick={() => setLimit(limit + 20)}>
            {text.showMore}
          </Button>
        )}
      </AreaSection>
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
