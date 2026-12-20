/** GPS recording of runs, walks and rides (chapter 7.2 and 7.3). */
import { FEATURES } from '../../features';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { appData, derived, profile } from '../../data/store';
import { clearDraft, getDraft, saveCardio, saveDraft, setFlag } from '../../data/repo';
import { toDayKey, weekStart } from '../../domain/dates';
import { cardioKcal, DEFAULT_WEIGHT_KG, paceSecPerKm, speedKmh } from '../../domain/energy';
import { bestKilometre, GPS, simplify, Tracker, type GpsKind } from '../../domain/geo';
import { parseGpx } from '../../domain/gpx';
import { journeyAt, stopsPassed, totalKm, tripProgress, type TripGroup } from '../../domain/journey';
import type { RoutePoint } from '../../domain/types';
import { cardio as cardioText, cardioKind, common, rpe as rpeText, run as text } from '../../i18n/de';
import { cardioUi, journeyStops, tripText } from '../../i18n/cardio.de';
import { clock, fixed, num, paceShort } from '../../i18n/format';
import { back, navigate, route, setLeaveGuard } from '../../app/router';
import { busy } from '../../app/state';
import { phoneGps, replayGps, type GeoError, type Position, type PositionSource } from '../../services/geo';
import { sounds, unlockAudio } from '../../services/audio';
import { speak, unlockSpeech } from '../../services/speech';
import { keepScreenOn } from '../../services/wakelock';
import { haptics } from '../../services/haptics';
import { AreaHead } from '../components/Area';
import { Banner, Button, CountUp, IconButton, Stat } from '../components/base';
import { confirmDialog, toast } from '../components/overlay';
import { Countdown } from '../components/Countdown';
import { HoldButton } from '../components/HoldButton';
import { MapView } from '../components/MapView';
import { NearbyMap } from '../components/NearbyMap';
import { Icon } from '../design/icons';
import { confetti } from '../fx/confetti';
import { Cheer, type CheerData } from '../cardio/Cheer';
import { weekGoalKm, weekSums } from '../cardio/goal';
import { GoalRoad } from '../cardio/GoalRoad';
import { LegBar } from '../cardio/Journey';
import { KindChoice } from '../cardio/KindCards';
import { newRecords } from '../cardio/records';
import { Splits } from '../cardio/Splits';
import { TripGain } from '../cardio/TripGain';
import { tripStops } from '../cardio/trip-stops';
import { trips } from '../cardio/trip-store';

interface RunDraft {
  kind: GpsKind;
  startedAt: number;
  /** Time already recorded in milliseconds (without pauses). */
  elapsedMs: number;
  raw: (Position & { afterPause?: boolean })[];
  laps: number[];
  lapTimesSec?: number[];
}

type Stage = 'choose' | 'countdown' | 'running' | 'summary';

export function RunPage() {
  const params = route.value.params;
  const [kind, setKind] = useState<GpsKind>((params.get('kind') as GpsKind) || 'run');
  const [stage, setStage] = useState<Stage>('choose');
  const [accuracy, setAccuracy] = useState<number>();
  const [error, setError] = useState<GeoError>();
  const [paused, setPaused] = useState(false);
  const [, setTick] = useState(0);
  const [rating, setRating] = useState<number>();
  const [draft, setDraft] = useState<RunDraft>();
  const [source, setSource] = useState<PositionSource>(() => phoneGps);

  const tracker = useRef<Tracker>(new Tracker(kind));
  const raw = useRef<RunDraft['raw']>([]);
  const pauseBreak = useRef(false);
  const startedAt = useRef(0);
  const elapsed = useRef(0);
  const since = useRef(0);
  const stageRef = useRef(stage);
  stageRef.current = stage;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const lastAnnounce = useRef(0);
  const saving = useRef(false);
  const [cheer, setCheer] = useState<CheerData>();

  // "Meine Reise" of this kind, in a ref: the position watch keeps the function of its first render.
  const tripGroup: TripGroup = kind === 'bike' ? 'bike' : 'foot';
  const trip = trips.value?.[tripGroup];
  const logs = appData.value.cardio;
  const way = useMemo(() => trip && { trip, done: tripProgress(logs, trip, tripGroup).done, stops: tripStops(trip) }, [trip, logs]);
  const wayRef = useRef(way);
  wayRef.current = way;

  const seconds = () => (elapsed.current + (stageRef.current === 'running' && !pausedRef.current ? Date.now() - since.current : 0)) / 1000;

  const persist = () => {
    const data: RunDraft = {
      kind,
      startedAt: startedAt.current,
      elapsedMs: seconds() * 1000,
      raw: raw.current,
      laps: tracker.current.state.lapMarks,
      lapTimesSec: tracker.current.state.lapTimesSec,
    };
    // A full phone must not break the run: the next save in ten seconds tries again.
    void saveDraft('run', data).catch(() => {});
  };

  useEffect(() => {
    void getDraft<RunDraft>('run').then((d) => {
      if (!d?.raw.length) return;
      // Coming from "Fortsetzen" on the start page: continue right away.
      if (params.get('resume') === '1') resumeDraft(d);
      else setDraft(d);
    });
  }, []);

  /** Shouts for what the last stretch has reached. Display and voice only, nothing is counted here. */
  const celebrate = (fromM: number, toM: number, doneKm?: number, splitSec?: number) => {
    const before = totalKm(appData.value.cardio);
    const city = stopsPassed(before + fromM / 1000, before + toM / 1000).pop();
    const week = weekSums(weekStart(derived.value.today)).km;
    const goal = weekGoalKm.value;
    const goalReached = week + fromM / 1000 < goal && week + toM / 1000 >= goal;
    // His own trip: the destination, or a town on the way there.
    const own = wayRef.current;
    const was = own ? own.done + fromM : 0;
    const is = own ? own.done + toM : 0;
    const arrived = own && was < own.trip.metres && is >= own.trip.metres ? own.trip.to.name : undefined;
    const passed = own && !arrived ? own.stops.filter((s) => s.at > was && s.at <= is).pop()?.name : undefined;
    const ownTitle = arrived ? tripText.arrivedIn(arrived) : passed === tripText.halfwayName ? tripText.halfwayDone : passed && tripText.reached(passed);
    if (!city && !ownTitle && !goalReached && doneKm === undefined) return;
    const name = city && journeyStops[city.id].name;
    const kmLine = doneKm === undefined ? undefined : `${cardioUi.cheerKm(doneKm)} ${cardioUi.cheerSplit(clock(splitSec!))}`;
    const big = !!ownTitle || !!name || goalReached;
    setCheer({
      id: Date.now(),
      title: ownTitle || (name ? cardioUi.cheerCity(name) : goalReached ? cardioUi.cheerGoal : cardioUi.cheerKm(doneKm!)),
      sub: big ? kmLine : cardioUi.cheerSplit(clock(splitSec!)),
      word: cardioUi.cheers[(doneKm ?? 0) % cardioUi.cheers.length]!,
    });
    // Queued behind the kilometre announcement.
    if (arrived) speak(tripText.arrivedSay(arrived), { interrupt: false });
    else if (ownTitle) speak(passed === tripText.halfwayName ? ownTitle : cardioUi.cheerCitySay(passed!), { interrupt: false });
    if (name) speak(cardioUi.cheerCitySay(name), { interrupt: false });
    if (goalReached) speak(cardioUi.cheerGoal, { interrupt: false });
    if (big) haptics.record();
    else haptics.success();
    confetti({ count: big ? 110 : 45, style: 'sparks', origin: 'center' });
  };

  useEffect(() => {
    if (!cheer) return;
    const timer = setTimeout(() => setCheer(undefined), 4200);
    return () => clearTimeout(timer);
  }, [cheer]);

  // One position watch for the whole page: it shows signal quality and records while running.
  useEffect(() => {
    if (stage === 'summary') return;
    return source.watch(
      (p) => {
        setError(undefined);
        setAccuracy(Math.round(p.acc));
        if (stageRef.current !== 'running' || pausedRef.current) return;
        raw.current.push(pauseBreak.current ? { ...p, afterPause: true } : p);
        pauseBreak.current = false;
        const before = tracker.current.state.distanceM;
        let doneKm: number | undefined;
        let splitSec: number | undefined;
        for (const event of tracker.current.add(p)) {
          if (event.type === 'split') {
            sounds.success();
            speak(text.announceKm(event.km!, paceShort(event.splitSec)));
            doneKm = event.km;
            splitSec = event.splitSec;
          }
          if (event.type === 'autoPause') speak(text.autoPaused);
          if (event.type === 'autoResume') speak(text.announceResume);
          if (event.type === 'gap') toast(text.gap);
        }
        celebrate(before, tracker.current.state.distanceM, doneKm, splitSec);
        setTick((t) => t + 1);
      },
      (e) => setError(e),
    );
  }, [stage === 'summary', source]);

  useEffect(() => {
    if (stage !== 'running') return;
    const release = keepScreenOn();
    const timer = setInterval(() => {
      setTick((t) => t + 1);
      // A spoken status every five minutes when no kilometre was announced.
      const s = seconds();
      if (s - lastAnnounce.current >= 300) {
        lastAnnounce.current = s;
        speak(text.announceTime(Math.round(s / 60), fixed(tracker.current.state.distanceM / 1000, 1)));
      }
    }, 1000);
    const saver = setInterval(persist, 10_000);
    const hidden = () => document.visibilityState === 'hidden' && persist();
    document.addEventListener('visibilitychange', hidden);
    return () => {
      release();
      clearInterval(timer);
      clearInterval(saver);
      document.removeEventListener('visibilitychange', hidden);
    };
  }, [stage]);

  useEffect(() => {
    if (stage === 'choose') return;
    busy.value = true;
    setLeaveGuard(async () => {
      const ok = await confirmDialog({ title: text.quit, text: text.quitText, confirm: text.discard, danger: true });
      if (ok) await clearDraft('run');
      return ok;
    });
    return () => {
      busy.value = false;
      setLeaveGuard(undefined);
    };
  }, [stage === 'choose']);

  const begin = () => {
    tracker.current = new Tracker(kind);
    raw.current = [];
    pauseBreak.current = false;
    startedAt.current = Date.now();
    elapsed.current = 0;
    since.current = Date.now();
    lastAnnounce.current = 0;
    setPaused(false);
    setStage('running');
    speak(text.announceStart);
  };

  const resumeDraft = (d: RunDraft) => {
    setKind(d.kind);
    tracker.current = new Tracker(d.kind);
    for (const p of d.raw) {
      // The same break as during recording, so paused distance is not counted again.
      if (p.afterPause) tracker.current.resume();
      tracker.current.add(p);
    }
    tracker.current.restoreLaps(d.laps, d.lapTimesSec ?? []);
    pauseBreak.current = true;
    raw.current = d.raw;
    startedAt.current = d.startedAt;
    elapsed.current = d.elapsedMs;
    since.current = Date.now();
    lastAnnounce.current = d.elapsedMs / 1000;
    tracker.current.resume();
    setDraft(undefined);
    setStage('running');
  };

  const togglePause = () => {
    if (paused) {
      since.current = Date.now();
      tracker.current.resume();
      pauseBreak.current = true;
      speak(text.announceResume);
    } else {
      elapsed.current += Date.now() - since.current;
      tracker.current.pause();
      speak(text.announcePause);
    }
    setPaused(!paused);
  };

  const stop = () => {
    if (!paused) elapsed.current += Date.now() - since.current;
    // Before persist(), otherwise the last stretch would be added a second time.
    pausedRef.current = true;
    setPaused(true);
    tracker.current.pause();
    persist();
    setStage('summary');
    sounds.success();
  };

  const state = tracker.current.state;
  const total = seconds();
  const moving = Math.round(state.movingMs / 1000);
  const points: [number, number][] = state.points.map((p: RoutePoint) => [p.lat, p.lon]);

  const save = async () => {
    // A second tap while saving would store the run twice.
    if (saving.current) return;
    saving.current = true;
    if (!worthSaving) {
      toast(text.tooShort);
    } else {
      const movingSeconds = moving || Math.round(total);
      let log;
      try {
        log = await saveCardio(
          {
            day: toDayKey(startedAt.current),
            startedAt: startedAt.current,
            endedAt: Date.now(),
            kind,
            distanceM: Math.round(state.distanceM),
            movingSeconds,
            kcal: cardioKcal(kind, movingSeconds, state.distanceM, profile.value.weightKg ?? DEFAULT_WEIGHT_KG),
            rpe: rating,
            elevationGainM: Math.round(state.elevationGainM),
            bestKmSec: bestKilometre(state.points),
            source: 'gps',
          },
          { points: state.points, simplified: simplify(state.points), splitsSec: state.splitsSec, laps: state.lapTimesSec },
        );
      } catch {
        // Nothing was stored and the draft is still there: the button must work again, the run is not lost.
        saving.current = false;
        toast(common.shareFailed);
        return;
      }
      await setFlag('usedGps');
      await clearDraft('run');
      setLeaveGuard(undefined);
      busy.value = false;
      navigate('ausdauer', { id: log.id }, { replace: true });
      return;
    }
    await discard(false);
  };

  const discard = async (ask = true) => {
    if (ask && !(await confirmDialog({ title: text.quit, text: text.quitText, confirm: text.discard, danger: true }))) return;
    await clearDraft('run');
    setLeaveGuard(undefined);
    busy.value = false;
    back('ausdauer');
  };

  const worthSaving = total >= 30 || state.distanceM >= 50;
  const records =
    stage === 'summary' && worthSaving
      ? newRecords(appData.value.cardio, {
          kind,
          distanceM: Math.round(state.distanceM),
          movingSeconds: moving || Math.round(total),
          bestKmSec: bestKilometre(state.points),
        })
      : [];

  useEffect(() => {
    if (stage !== 'summary') return;
    setCheer(undefined);
    if (!records.length) return;
    const timer = setTimeout(() => confetti({ count: 120 }), 500);
    return () => clearTimeout(timer);
  }, [stage]);

  const ready = accuracy !== undefined && accuracy <= GPS.readyAccuracyM;
  const averagePace = paceSecPerKm(moving, state.distanceM);
  const currentPace = tracker.current.currentPace(Date.now());

  if (stage === 'choose') {
    return (
      <main class="fullscreen">
        <header class="page-head">
          <IconButton icon="close" label={common.close} onClick={() => back('ausdauer')} />
          <h1>{text.title}</h1>
        </header>
        <div class="fs-body run-ready stack enter">
          {draft && (
            <Banner
              action={
                <div class="row-s">
                  <Button
                    small
                    variant="primary"
                    onClick={() => {
                      unlockAudio();
                      unlockSpeech();
                      resumeDraft(draft);
                    }}
                  >
                    {common.resume}
                  </Button>
                  <Button
                    small
                    variant="quiet"
                    onClick={() => {
                      void clearDraft('run');
                      setDraft(undefined);
                    }}
                  >
                    {text.discard}
                  </Button>
                </div>
              }
            >
              {text.resumeDraft}
            </Banner>
          )}
          <KindChoice value={kind} onChange={setKind} label={text.choose} />
          <div class={`gps-signal${ready ? ' ready' : ''}`}>
            <div class="radar" aria-hidden="true">
              <i />
              <i />
              <Icon name="target" size={22} />
            </div>
            <div>
              <p aria-live="polite">{error ? text.error[error] : accuracy === undefined ? text.signalWait : ready ? text.signalGood : text.signal(accuracy)}</p>
              {ready && !error && <p class="muted small">{text.signal(accuracy)}</p>}
            </div>
          </div>
          {FEATURES.nearbyMap && <NearbyMap height={270} />}
          <Banner>{text.honest}</Banner>
          <details class="small muted">
            <summary>{text.simulateTitle}</summary>
            <label class="btn quiet file-button">
              <span>{text.simulate}</span>
              <input
                type="file"
                accept=".gpx,text/xml"
                class="sr-only"
                onChange={(e) => {
                  const file = e.currentTarget.files?.[0];
                  void file
                    ?.text()
                    .then((xml) => {
                      setSource(replayGps(parseGpx(xml), 20));
                      toast(text.simulate);
                    })
                    .catch(() => toast(text.error.unavailable));
                }}
              />
            </label>
          </details>
        </div>
        <footer class="fs-actions">
          <Button
            variant="primary"
            big
            block
            icon="play"
            onClick={async () => {
              unlockAudio();
              unlockSpeech();
              if (draft) {
                const ok = await confirmDialog({ title: text.replaceTitle, text: text.replaceText, confirm: text.discard, danger: true });
                if (!ok) return;
                await clearDraft('run');
                setDraft(undefined);
              }
              setStage('countdown');
            }}
            disabled={error === 'denied' || error === 'unsupported'}
          >
            {ready ? common.start : text.startAnyway}
          </Button>
        </footer>
      </main>
    );
  }

  if (stage === 'countdown') {
    return (
      <main class="fullscreen">
        <div class="fs-body center-body">
          <Countdown onDone={begin} label={cardioKind[kind]} />
        </div>
      </main>
    );
  }

  if (stage === 'summary') {
    const route = simplify(state.points);
    const doneKm = state.distanceM / 1000;
    const weekBefore = weekSums(weekStart(derived.value.today)).km;
    const tourBefore = totalKm(appData.value.cardio);
    const tour = journeyAt(tourBefore + doneKm);
    const goal = weekGoalKm.value;
    return (
      <main class="page enter run-summary">
        {/* The painting of the kind stands free above; the kilometres stand below it as the big thin figure. */}
        <div class="done-art" style={{ backgroundImage: `url(${import.meta.env.BASE_URL}art/scene/kind-${kind}.webp)` }} aria-hidden="true" />
        <div class="done-hero">
          <h1 class="voice">{text.summary}</h1>
          <p>
            <b>
              <CountUp value={doneKm} digits={2} duration={1400} />
            </b>
            <span>km</span>
          </p>
        </div>
        {records.length > 0 && (
          <ul class="records">
            {records.map((r, i) => (
              <li key={r.id} style={{ animationDelay: `${500 + i * 140}ms` }}>
                <Icon name="trophy" size={28} />
                <span>
                  <small>{cardioUi.newRecord}</small>
                  {cardioUi.records[r.id]}
                </span>
                <b class="num">{r.value}</b>
              </li>
            ))}
          </ul>
        )}
        {worthSaving && !appData.value.cardio.some((c) => c.source === 'gps') && <Banner tone="good">{cardioUi.firstRecording}</Banner>}
        {route.length > 1 && <MapView points={route} track={state.points} height={340} replay />}
        <div class="grid-3 run-stats">
          <Stat value={clock(total)} label={text.time} />
          {kind === 'bike' ? (
            <Stat value={num(speedKmh(moving, state.distanceM) ?? 0, 1)} label={text.speed} />
          ) : (
            <Stat value={paceShort(averagePace)} label={`${text.avg} (min/km)`} />
          )}
          <Stat value={`${num(state.elevationGainM)} m`} label={cardioText.elevation} />
        </div>
        {state.splitsSec.length > 0 && (
          <section class="section area-sec tone-ausdauer">
            <AreaHead tone="ausdauer">{cardioText.splits}</AreaHead>
            <Splits splits={state.splitsSec} />
          </section>
        )}
        {worthSaving && (
          <section class="section area-sec tone-ausdauer">
            <div class="section-head">
              <AreaHead tone="ausdauer">{cardioUi.progress}</AreaHead>
              <span class="run-gain num">{cardioUi.plusKm(doneKm)}</span>
            </div>
            <div class="panel goal-card">
              <p class="goal-figure">
                <b class="num">{fixed(weekBefore + doneKm, 1)}</b>
                <span>{cardioUi.goalOf(goal)}</span>
              </p>
              <GoalRoad km={weekBefore + doneKm} goal={goal} from={weekBefore} />
            </div>
            <TripGain kind={kind} added={state.distanceM} />
            <div class="panel">
              <p class="small muted">{cardioUi.journey}</p>
              <p class="journey-next">{tour.next ? cardioUi.journeyNext(tour.toNext, journeyStops[tour.next.id].name) : cardioUi.journeyDone}</p>
              <LegBar km={tourBefore + doneKm} from={tourBefore} />
            </div>
          </section>
        )}
        <h3>{rpeText[rating ?? 0] || text.effortQuestion}</h3>
        <div class="rpe" role="group">
          {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
            <button key={n} type="button" aria-pressed={rating === n} aria-label={`${n}: ${rpeText[n]}`} style={{ '--h': `${130 - n * 13}` }} onClick={() => setRating(n)}>
              {n}
            </button>
          ))}
        </div>
        <Button variant="primary" big block onClick={() => void save()}>
          {common.save}
        </Button>
        <Button variant="quiet" block onClick={() => void discard()}>
          {text.discard}
        </Button>
      </main>
    );
  }

  const nextKm = Math.floor(state.distanceM / 1000) + 1;
  return (
    <main class="fullscreen run">
      <header class="page-head">
        <h1 class="grow">{paused ? text.paused : state.autoPaused ? text.autoPaused : cardioKind[kind]}</h1>
        <span class={`signal-chip${accuracy !== undefined && accuracy <= GPS.maxAccuracyM && !error ? ' good' : ' bad'}`}>
          {error ? '!' : accuracy !== undefined ? `±${accuracy} m` : '…'}
        </span>
      </header>
      <div class={`fs-body run-live${paused || state.autoPaused ? ' halted' : ''}`}>
        {error && <Banner tone="warn">{text.error[error]}</Banner>}
        <div class="run-main">
          <b class="mega">{fixed(state.distanceM / 1000, 2)}</b>
          <span class="muted">km</span>
        </div>
        <div class="next-km">
          <div class="next-km-line">
            <i style={{ transform: `scaleX(${(state.distanceM % 1000) / 1000})` }} />
          </div>
          <span class="small muted num">{cardioUi.nextKm(Math.ceil(nextKm * 1000 - state.distanceM), nextKm)}</span>
        </div>
        <div class="run-numbers">
          <div class="stat time">
            <b>{clock(total)}</b>
            <span>{text.time}</span>
          </div>
          {kind === 'bike' ? (
            <>
              <Stat value={currentPace ? num(3600 / currentPace, 1) : '–'} label={text.speed} />
              <Stat value={num(speedKmh(moving, state.distanceM) ?? 0, 1)} label={text.avg} />
            </>
          ) : (
            <>
              <Stat value={paceShort(currentPace)} label={text.pace} />
              <Stat value={paceShort(averagePace)} label={text.avg} />
            </>
          )}
        </div>
        {state.lapTimesSec.length > 0 && (
          <p class="center muted small">{text.lapSaved(state.lapTimesSec.length, clock(state.lapTimesSec[state.lapTimesSec.length - 1]!))}</p>
        )}
        <div class="run-map">{points.length ? <MapView points={points} height="100%" live /> : <NearbyMap height={190} />}</div>
      </div>
      <footer class="fs-actions row run-controls">
        <button
          type="button"
          class="round-button"
          onClick={() => {
            tracker.current.lap();
            sounds.tick();
            setTick((t) => t + 1);
          }}
          disabled={paused}
        >
          <Icon name="flag" />
          <span>{text.lap}</span>
        </button>
        <button type="button" class="round-button big" onClick={togglePause} aria-label={paused ? text.resume : text.pause}>
          <Icon name={paused ? 'play' : 'pause'} size={34} filled />
        </button>
        <div class="hold-wrap">
          <HoldButton icon="stop" label={text.holdStop} onHold={stop} />
          <span class="tiny muted">{text.holdStop}</span>
        </div>
      </footer>
      {cheer && <Cheer data={cheer} kind={kind} />}
    </main>
  );
}
