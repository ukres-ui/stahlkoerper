/** GPS recording of runs, walks and rides (chapter 7.2 and 7.3). */
import { useEffect, useRef, useState } from 'preact/hooks';
import { profile } from '../../data/store';
import { clearDraft, getDraft, saveCardio, saveDraft, setFlag } from '../../data/repo';
import { toDayKey } from '../../domain/dates';
import { cardioKcal, DEFAULT_WEIGHT_KG, paceSecPerKm, speedKmh } from '../../domain/energy';
import { bestKilometre, GPS, simplify, Tracker, type GpsKind } from '../../domain/geo';
import { parseGpx } from '../../domain/gpx';
import type { RoutePoint } from '../../domain/types';
import { cardio as cardioText, cardioKind, common, rpe as rpeText, run as text } from '../../i18n/de';
import { clock, fixed, num, paceShort } from '../../i18n/format';
import { back, navigate, route, setLeaveGuard } from '../../app/router';
import { busy } from '../../app/state';
import { phoneGps, replayGps, type GeoError, type Position, type PositionSource } from '../../services/geo';
import { sounds, unlockAudio } from '../../services/audio';
import { speak, unlockSpeech } from '../../services/speech';
import { keepScreenOn } from '../../services/wakelock';
import { Banner, Button, IconButton, Segmented, Stat } from '../components/base';
import { confirmDialog, toast } from '../components/overlay';
import { Countdown } from '../components/Countdown';
import { HoldButton } from '../components/HoldButton';
import { MapView } from '../components/MapView';
import { NearbyMap } from '../components/NearbyMap';
import { Icon } from '../design/icons';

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
    void saveDraft('run', data);
  };

  useEffect(() => {
    void getDraft<RunDraft>('run').then((d) => {
      if (!d?.raw.length) return;
      // Coming from "Fortsetzen" on the start page: continue right away.
      if (params.get('resume') === '1') resumeDraft(d);
      else setDraft(d);
    });
  }, []);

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
        for (const event of tracker.current.add(p)) {
          if (event.type === 'split') {
            sounds.success();
            speak(text.announceKm(event.km!, paceShort(event.splitSec)));
          }
          if (event.type === 'autoPause') speak(text.autoPaused);
          if (event.type === 'autoResume') speak(text.announceResume);
          if (event.type === 'gap') toast(text.gap);
        }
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
    if (total < 30 && state.distanceM < 50) {
      toast(text.tooShort);
    } else {
      const movingSeconds = moving || Math.round(total);
      const log = await saveCardio(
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
        <div class="fs-body stack enter">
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
          <h2>{text.choose}</h2>
          <Segmented
            label={text.choose}
            value={kind}
            onChange={setKind}
            options={[
              { value: 'run', label: cardioKind.run },
              { value: 'walk', label: cardioKind.walk },
              { value: 'bike', label: cardioKind.bike },
            ]}
          />
          <div class={`gps-signal${ready ? ' ready' : ''}`}>
            <div class="radar" aria-hidden="true">
              <i />
              <i />
              <Icon name="map" size={30} />
            </div>
            <p class="lead" aria-live="polite">
              {error ? text.error[error] : accuracy === undefined ? text.signalWait : ready ? text.signalGood : text.signal(accuracy)}
            </p>
            {accuracy !== undefined && !error && <p class="muted small">{text.signal(accuracy)}</p>}
          </div>
          <NearbyMap height={230} />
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
    return (
      <main class="page enter">
        <h1>{text.summary}</h1>
        <div class="panel">
          <MapView points={simplify(state.points)} track={state.points} />
        </div>
        <div class="grid-2">
          <Stat value={fixed(state.distanceM / 1000, 2)} label={`${text.distance} (km)`} />
          <Stat value={clock(total)} label={text.time} />
          {kind === 'bike' ? (
            <Stat value={num(speedKmh(moving, state.distanceM) ?? 0, 1)} label={text.speed} />
          ) : (
            <Stat value={paceShort(averagePace)} label={`${text.avg} (min/km)`} />
          )}
          <Stat value={`${num(state.elevationGainM)} m`} label={cardioText.elevation} />
        </div>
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

  return (
    <main class="fullscreen run">
      <header class="page-head">
        <h1 class="grow">{paused ? text.paused : state.autoPaused ? text.autoPaused : cardioKind[kind]}</h1>
        <span class={`signal-chip${accuracy !== undefined && accuracy <= GPS.maxAccuracyM && !error ? ' good' : ' bad'}`}>
          {error ? '!' : accuracy !== undefined ? `±${accuracy} m` : '…'}
        </span>
      </header>
      <div class="fs-body stack">
        {error && <Banner tone="warn">{text.error[error]}</Banner>}
        <div class="run-main">
          <b class="mega">{fixed(state.distanceM / 1000, 2)}</b>
          <span class="muted">km</span>
        </div>
        <div class="grid-3">
          <Stat value={clock(total)} label={text.time} />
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
        <div class="panel">
          {points.length ? <MapView points={points} height={200} live /> : <NearbyMap height={200} />}
        </div>
        {state.lapTimesSec.length > 0 && (
          <p class="center muted">{text.lapSaved(state.lapTimesSec.length, clock(state.lapTimesSec[state.lapTimesSec.length - 1]!))}</p>
        )}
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
    </main>
  );
}
