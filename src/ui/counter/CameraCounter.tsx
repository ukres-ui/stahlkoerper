/**
 * Camera counting (chapter 6): privacy note, setup help, countdown, counting with posture
 * feedback and the review. All processing happens on the device. The fight screen uses the same
 * counter with the `arena` prop (fixed strict thresholds, no manual counting, its own overlay).
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { profile } from '../../data/store';
import { getMeta, saveProfile, setMeta } from '../../data/repo';
import { calibrate, DEFAULT_COUNTER, RepCounter, summarize, type Rep, type SetSummary } from '../../domain/rep-counter';
import { RANKED_COUNTER } from '../../domain/arena/fairness';
import { checkSetup, type SetupCheck, type Source, type View } from '../../domain/pose-geometry';
import { PoseTracker } from '../../domain/pose-track';
import { common, counter as text, formWarning, invalidReason } from '../../i18n/de';
import { attach, CameraFailure, closeCamera, frameLoop, openCamera, type CameraError, type Facing } from '../../services/camera';
import { createRecorder, loadPoseDetector, type PoseDetector } from '../../services/pose';
import { sounds, unlockAudio } from '../../services/audio';
import { haptics } from '../../services/haptics';
import { speak, unlockSpeech } from '../../services/speech';
import { keepScreenOn } from '../../services/wakelock';
import { textFile } from '../../services/share';
import { exerciseName } from '../../i18n/exercises.de';
import { Button, IconButton } from '../components/base';
import { confirmDialog, toast } from '../components/overlay';
import { Countdown } from '../components/Countdown';
import { SpeechChip } from '../components/SpeechChip';
import { PlateDial } from '../components/PlateDial';
import { Icon } from '../design/icons';
import { confetti } from '../fx/confetti';
import { drawPose, PoseSmoother } from './draw';
import { SetReview } from './SetReview';
import type { CountResult } from './types';
import { saveFiles } from '../share/save';

/** `armed`: only in a fight, in position and waiting for the start signal. */
type Stage = 'checking' | 'intro' | 'loading' | 'setup' | 'armed' | 'countdown' | 'counting' | 'review' | 'calibrated' | 'error';

const CALIBRATION_REPS = 5;

/** What a fight needs from the counter. The fight screen runs its own countdown, result and exit question. */
export interface ArenaCamera {
  /** performance.now() of the start signal; counting begins then. */
  startAt?: number;
  /** In position (detected, or said by button). */
  onReady: () => void;
  /** One counted repetition; `atMs` is measured from the start signal. */
  onRep: (rep: Rep) => void;
  onExit: () => void;
  /** Everything drawn over the picture. */
  overlay: ComponentChildren;
  readyLabel: string;
  /** Why this fight cannot do without the camera. */
  failureNote: string;
  /** Said when nothing was counted for a while (there is no +1 to mention). */
  stalledText: string;
}

export function CameraCounter({
  exerciseId,
  target,
  record,
  ghost,
  calibration,
  workout,
  onDone,
  onCancel,
  onFallback,
  arena,
}: {
  exerciseId: string;
  target?: number;
  record?: boolean;
  /** Repetition times of the record set to race against. */
  ghost?: number[];
  calibration?: boolean;
  /** Inside a workout the player counts by hand, so there is no separate beat mode. */
  workout?: boolean;
  onDone: (result: CountResult) => void;
  onCancel: () => void;
  onFallback: (mode: 'tempo' | 'tap') => void;
  /** Fight mode. Without it the counter behaves as always. */
  arena?: ArenaCamera;
}) {
  // 'checking' keeps the camera closed until we know whether the privacy note was read.
  const [stage, setStage] = useState<Stage>('checking');
  const [error, setError] = useState<CameraError | 'model'>('failed');
  const [facing, setFacing] = useState<Facing>('user');
  /** Raised to open the camera again. */
  const [restart, setRestart] = useState(0);
  const rebuilds = useRef(0);
  const [check, setCheck] = useState<SetupCheck>({ visible: false, distance: 'tooFar', horizontal: false, ready: false, view: 'unknown', source: 'arm' });
  /** What the count follows right now, shown while counting. */
  const [info, setInfo] = useState<{ view: View; source: Source }>({ view: 'unknown', source: 'arm' });
  const [count, setCount] = useState(0);
  const [invalid, setInvalid] = useState(0);
  const [hint, setHint] = useState<{ text: string; tone: 'warn' | 'bad'; id: number }>();
  const [angles, setAngles] = useState('');
  const [ghostCount, setGhostCount] = useState(0);
  const [useGhost, setUseGhost] = useState(!!ghost?.length);
  const [recording, setRecording] = useState(false);
  const [summary, setSummary] = useState<SetSummary>();
  const [suggestion, setSuggestion] = useState<{ upAngle: number; depthAngle: number }>();

  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stream = useRef<MediaStream>();
  const stageRef = useRef<Stage>(stage);
  stageRef.current = stage;
  const startedAt = useRef(0);
  const recorder = useRef<ReturnType<typeof createRecorder>>();
  const recordingRef = useRef(recording);
  recordingRef.current = recording;

  const arenaRef = useRef(arena);
  arenaRef.current = arena;

  const counter = useRef<RepCounter>();
  counter.current ??= new RepCounter(
    // A fight counts the same for everybody, whatever the person has set for training.
    arena
      ? { ...DEFAULT_COUNTER, ...RANKED_COUNTER }
      : {
          ...DEFAULT_COUNTER,
          upAngle: profile.value.upAngle,
          depthAngle: calibration ? 125 : profile.value.depthAngle,
          autoEnd: calibration ? false : profile.value.autoEndSet,
        },
  );

  useEffect(() => {
    void Promise.all([getMeta<boolean>('cameraIntroSeen'), getMeta<Facing>('cameraFacing')])
      .then(([seen, stored]) => {
        if (stored === 'user' || stored === 'environment') setFacing(stored);
        setStage(seen ? 'loading' : 'intro');
      })
      .catch(() => setStage('intro'));
    return keepScreenOn();
  }, []);

  const finish = () => {
    const c = counter.current!;
    c.stop();
    if (calibration) {
      setSuggestion(calibrate(c.reps));
      setStage('calibrated');
      return;
    }
    const result = summarize(c.reps);
    setSummary(result);
    setStage('review');
  };
  const finishRef = useRef(finish);
  finishRef.current = finish;

  // Camera, model and frame loop. Restarts when the camera is switched.
  const live = stage !== 'checking' && stage !== 'intro' && stage !== 'review' && stage !== 'calibrated' && stage !== 'error';
  useEffect(() => {
    if (!live) return;
    let cancelled = false;
    let stop: (() => void) | undefined;
    let detector: PoseDetector | undefined;
    const tracker = new PoseTracker();
    const smoother = new PoseSmoother();
    let lastCheck = 0;
    let lastCheckKey = '';
    let slow = 0;
    let reduced = false;
    let badUntil = 0;
    let flashAt = -1000;
    let failures = 0;

    const giveUp = (reason: CameraError | 'model') => {
      // In the middle of a set, keep what was counted so far. A fight keeps its own count and just says what is wrong.
      if (stageRef.current === 'counting' && !arenaRef.current) return finishRef.current();
      setError(reason);
      setStage('error');
    };

    const open = async (width: number, height: number) => {
      closeCamera(stream.current);
      stream.current = await openCamera(facing, width, height);
      if (cancelled) {
        closeCamera(stream.current);
        return;
      }
      await attach(video.current!, stream.current);
    };

    void (async () => {
      try {
        await open(640, 480);
        detector = await loadPoseDetector().catch(() => {
          throw new Error('model');
        });
        if (cancelled || !video.current) return;
        if (stageRef.current === 'loading') setStage('setup');
        // Arena only: highest elbow angle since the last repetition (see below).
        let lockout = 0;
        stop = frameLoop(video.current, (t) => {
          const el = video.current;
          const c = counter.current!;
          if (!el || !detector) return;
          const before = performance.now();
          let landmarks;
          try {
            landmarks = detector.detect(el, t);
            failures = 0;
          } catch {
            // Many failures in a row: the detector lost its graphics context, build a new one.
            if (++failures === 45) {
              detector.close();
              detector = undefined;
              if (rebuilds.current++ < 2) setRestart((n) => n + 1);
              else {
                rebuilds.current = 0;
                giveUp('model');
              }
            }
            return;
          }
          const cost = performance.now() - before;
          slow = slow * 0.95 + (cost > 75 ? 0.05 : 0);
          if (slow > 0.6 && !reduced) {
            reduced = true;
            toast(text.lowFps);
            void open(480, 360).catch(() => {});
          }
          if (recordingRef.current) {
            recorder.current ??= createRecorder(el.videoWidth, el.videoHeight);
            recorder.current.add(t, landmarks);
          }
          const m = tracker.process(landmarks, el.videoWidth, el.videoHeight, t);
          const current = stageRef.current;

          if (current === 'setup' || current === 'counting') {
            const events = c.update(t, m);
            if (current === 'counting' && arenaRef.current && c.current) lockout = Math.max(lockout, c.current.elbow);
            for (const event of events) {
              if (event.type === 'ready' && current === 'setup') {
                setStage(arenaRef.current ? 'armed' : 'countdown');
                arenaRef.current?.onReady();
              }
              if (current !== 'counting') continue;
              if (event.type === 'repCompleted') {
                // The counter reads the top angle while the arm is already bending again, so a full lockout
                // arrives some 20 degrees short and "very clean" would never happen in a fight.
                const rep = arenaRef.current ? { ...event.rep, topElbow: Math.max(event.rep.topElbow, Math.round(lockout)) } : event.rep;
                lockout = 0;
                if (event.rep.valid) {
                  flashAt = t;
                  setCount(event.validCount);
                  sounds.rep(event.validCount);
                  haptics.rep();
                  speak(String(event.validCount), { interrupt: true, rate: 1.35, priority: 'count' });
                  arenaRef.current?.onRep(rep);
                  if (calibration && event.validCount >= CALIBRATION_REPS) finishRef.current();
                  if (!calibration && target && event.validCount === target) {
                    sounds.success();
                    confetti({ count: 70, origin: 'center', durationMs: 1500 });
                  }
                } else {
                  setInvalid(c.invalidCount);
                  sounds.invalid();
                  const reason = invalidReason[event.rep.reason!];
                  setHint({ text: `${text.invalid}: ${reason}`, tone: 'bad', id: t });
                  speak(reason, { interrupt: true, priority: 'count' });
                }
              } else if (event.type === 'warning') {
                badUntil = t + 1500;
                haptics.warning();
                setHint({ text: formWarning[event.warning], tone: 'warn', id: t });
                speak(formWarning[event.warning], { interrupt: false, priority: 'count' });
              } else if (event.type === 'lost') {
                setHint({ text: text.lost, tone: 'bad', id: t });
                speak(text.lost);
              } else if (event.type === 'found') {
                setHint(undefined);
              } else if (event.type === 'setEnd') {
                finishRef.current();
              }
            }
          }

          if (canvas.current) {
            drawPose(canvas.current, el, smoother.smooth(landmarks, el.videoWidth, el.videoHeight, t), m, {
              depthAngle: c.config.depthAngle,
              badBody: t < badUntil,
              flash: Math.max(0, 1 - (t - flashAt) / 500),
              bar: current === 'counting',
            });
          }

          if (t - lastCheck > 200) {
            lastCheck = t;
            if (stageRef.current === 'setup') {
              const next = checkSetup(m);
              const key = `${next.visible}${next.distance}${next.horizontal}${next.view}${next.source}${next.seen ? Object.values(next.seen).join('') : ''}`;
              if (key !== lastCheckKey) {
                lastCheckKey = key;
                setCheck(next);
              }
            }
            if (m) setInfo((old) => (old.view === m.view && old.source === m.source ? old : { view: m.view, source: m.source }));
            if (c.current) setAngles(m?.source === 'height' ? text.heightInfo(m.dropCm) : text.angles(Math.round(c.current.elbow), Math.round(c.current.body)));
          }
        });
      } catch (e) {
        if (cancelled) return;
        giveUp(e instanceof CameraFailure ? e.reason : 'model');
      }
    })();

    // After a call or app switch iOS may have ended the camera.
    const back = () => {
      const ended = stream.current?.getVideoTracks().some((track) => track.readyState === 'ended');
      if (document.visibilityState !== 'visible') return;
      if (ended) setRestart((n) => n + 1);
      else void video.current?.play().catch(() => {});
    };
    document.addEventListener('visibilitychange', back);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', back);
      stop?.();
      closeCamera(stream.current);
      stream.current = undefined;
    };
  }, [live, facing, restart]);

  // Nothing counted for a while: say what usually helps.
  useEffect(() => {
    if (stage !== 'counting' || calibration) return;
    const timers = [10_000, 28_000].map((ms) =>
      setTimeout(() => {
        if (counter.current && counter.current.reps.length === 0) setHint({ text: arenaRef.current?.stalledText ?? text.stalled, tone: 'warn', id: performance.now() });
      }, ms),
    );
    return () => timers.forEach(clearTimeout);
  }, [stage, calibration]);

  useEffect(() => {
    if (!hint) return;
    const timer = setTimeout(() => setHint((h) => (h?.id === hint.id ? undefined : h)), 2600);
    return () => clearTimeout(timer);
  }, [hint]);

  useEffect(() => {
    if (stage !== 'counting' || !useGhost || !ghost?.length) return;
    const timer = setInterval(() => {
      const elapsed = performance.now() - startedAt.current;
      setGhostCount(ghost.filter((t) => t <= elapsed).length);
    }, 200);
    return () => clearInterval(timer);
  }, [stage, useGhost, ghost]);

  const begin = () => {
    counter.current!.begin(performance.now());
    startedAt.current = performance.now();
    setStage('counting');
  };

  // Fight: the start signal comes from outside, the same for both sides. Also picks up after a camera retry.
  useEffect(() => {
    const at = arena?.startAt;
    if (at === undefined || (stage !== 'armed' && stage !== 'setup')) return;
    const timer = setTimeout(
      () => {
        counter.current!.begin(at);
        startedAt.current = at;
        setStage('counting');
      },
      Math.max(0, at - performance.now()),
    );
    return () => clearTimeout(timer);
  }, [arena?.startAt, stage]);

  /** +1 and -1 by hand: the camera sometimes misses a repetition, and the person always knows best. */
  const adjust = (delta: 1 | -1) => {
    const c = counter.current!;
    const n = delta === 1 ? c.addManual(performance.now()) : c.removeLast();
    setCount(n);
    haptics.rep();
    if (delta === 1) {
      sounds.rep(n);
      speak(String(n), { interrupt: true, rate: 1.35, priority: 'count' });
      if (target && n === target) {
        sounds.success();
        confetti({ count: 70, origin: 'center', durationMs: 1500 });
      }
    } else sounds.tap();
  };

  const saveRecording = () => {
    const data = recorder.current?.result();
    if (data) void saveFiles([textFile('stahlkoerper-gelenkpunkte.json', JSON.stringify(data), 'application/json')]);
  };

  // Closing in the middle of a set would silently lose the counted repetitions.
  const close = async () => {
    if (arena) return arena.onExit();
    if (stageRef.current === 'counting' && count > 0 && !(await confirmDialog({ title: text.quit, text: text.quitText, danger: true }))) return;
    onCancel();
  };

  const chooseFacing = (next: Facing) => {
    setFacing(next);
    void setMeta('cameraFacing', next);
  };

  if (stage === 'checking') return <main class="fullscreen camera" />;

  if (stage === 'intro') {
    return (
      <CameraIntro
        facing={facing}
        onChoose={chooseFacing}
        onCancel={arena ? arena.onExit : onCancel}
        onAllow={() => setStage('loading')}
      />
    );
  }

  if (stage === 'error' && arena) {
    return (
      <main class="fullscreen camera arena-cam arena-cam-failed">
        <Icon name="camera" size={56} class="muted" />
        <h2>{error === 'model' ? text.modelFailed : text.cameraError[error]}</h2>
        <p class="muted">{arena.failureNote}</p>
        <Button variant="primary" block onClick={() => setStage('loading')}>
          {common.retry}
        </Button>
        <Button variant="quiet" block onClick={arena.onExit}>
          {common.back}
        </Button>
      </main>
    );
  }

  if (stage === 'error') {
    return (
      <main class="page enter center">
        <Icon name="camera" size={56} class="muted" />
        <h2>{error === 'model' ? text.modelFailed : text.cameraError[error]}</h2>
        <Button variant="primary" block onClick={() => setStage('loading')}>
          {common.retry}
        </Button>
        {!workout && (
          <Button block icon="metronome" onClick={() => onFallback('tempo')}>
            {text.fallbackTempo}
          </Button>
        )}
        <Button block icon="tap" onClick={() => onFallback('tap')}>
          {text.fallbackTap}
        </Button>
        <Button variant="quiet" block onClick={onCancel}>
          {common.back}
        </Button>
      </main>
    );
  }

  if (stage === 'calibrated') {
    return (
      <main class="page enter center">
        <Icon name="target" size={56} class="accent impact" />
        <h2>{text.calibrateTitle}</h2>
        {suggestion ? (
          <>
            <p class="lead">{text.calibrateResult(suggestion.upAngle, suggestion.depthAngle)}</p>
            <Button
              variant="primary"
              block
              onClick={async () => {
                await saveProfile(suggestion);
                toast(common.saved);
                onCancel();
              }}
            >
              {text.calibrateApply}
            </Button>
          </>
        ) : (
          <p>{text.praise.none}</p>
        )}
        <Button variant="quiet" block onClick={onCancel}>
          {common.back}
        </Button>
      </main>
    );
  }

  if (stage === 'review' && summary) {
    const result: CountResult = {
      source: 'camera',
      reps: summary.valid,
      validReps: summary.valid,
      invalidReps: summary.invalid,
      quality: summary.quality,
      minElbowAngle: summary.minElbow,
      bodyLineScore: summary.bodyScore,
      repTimes: summary.repTimes,
      // What the camera counted by itself, before the person added or removed anything.
      cameraCount: summary.valid - summary.manual,
    };
    return (
      <SetReview
        result={result}
        summary={summary}
        onSave={onDone}
        onDiscard={onCancel}
        extra={
          recorder.current && (
            <Button variant="quiet" icon="download" onClick={saveRecording}>
              {text.downloadRecording}
            </Button>
          )
        }
      />
    );
  }

  const goal = calibration ? CALIBRATION_REPS : (target ?? 100);
  /** An upright phone sees only a narrow slice, so the whole body rarely fits. */
  const portrait = (video.current?.videoHeight ?? 0) > (video.current?.videoWidth ?? 0);
  const diff = count - ghostCount;
  const mirrored = facing === 'user';

  if (arena) {
    return (
      <main class="fullscreen camera arena-cam">
        <div class={`camera-view${mirrored ? ' mirrored' : ''}`}>
          <video ref={video} muted playsInline autoPlay />
          <canvas ref={canvas} aria-hidden="true" />
        </div>
        {stage === 'loading' && (
          <div class="camera-center">
            <div class="spinner" />
            <p>{text.loadingModel}</p>
          </div>
        )}
        {arena.overlay}
        <header class="camera-top arena-cam-top">
          <IconButton icon="close" label={common.close} onClick={() => void close()} filled />
          <span class="grow" />
          <IconButton icon="switchCamera" label={text.switchCamera} onClick={() => chooseFacing(mirrored ? 'environment' : 'user')} filled />
        </header>
        {hint && stage === 'counting' && (
          <div key={hint.id} class={`camera-hint ${hint.tone} shake`} role="alert">
            {hint.text}
          </div>
        )}
        {stage === 'setup' && (
          <div class="camera-bottom stack-s arena-setup">
            <ul class="checklist">
              <Check ok={check.visible} label={text.checkVisible} tip={text.checkVisibleTip} />
              <Check
                ok={check.visible && check.distance === 'ok'}
                label={check.view === 'front' || check.view === 'back' ? text.checkDistanceFaced : text.checkDistance}
                tip={check.distance === 'tooFar' ? text.checkTooFar : portrait ? text.checkTurn : text.checkTooClose}
              />
              <Check ok={check.horizontal} label={text.checkHorizontal} tip={text.checkHorizontalTip} />
            </ul>
            <FacingChoice facing={facing} onChoose={chooseFacing} compact />
            <Button
              variant="primary"
              block
              onClick={() => {
                setStage('armed');
                arena.onReady();
              }}
            >
              {arena.readyLabel}
            </Button>
          </div>
        )}
      </main>
    );
  }

  return (
    <main class="fullscreen camera">
      <div class={`camera-view${mirrored ? ' mirrored' : ''}`}>
        <video ref={video} muted playsInline autoPlay />
        <canvas ref={canvas} aria-hidden="true" />
      </div>

      <header class="camera-top">
        <IconButton icon="close" label={common.close} onClick={() => void close()} filled />
        <p class="grow center item-title">
          {calibration ? text.calibrateTitle : record ? text.recordTitle : stage === 'setup' ? text.checkTitle : exerciseName(exerciseId)}
        </p>
        <IconButton icon="switchCamera" label={text.switchCamera} onClick={() => chooseFacing(mirrored ? 'environment' : 'user')} filled />
      </header>

      {stage === 'loading' && (
        <div class="camera-center">
          <div class="spinner" />
          <p>{text.loadingModel}</p>
        </div>
      )}

      {stage === 'setup' && (
        <div class="camera-bottom stack-s">
          <ul class="checklist">
            <Check ok={check.visible} label={text.checkVisible} tip={text.checkVisibleTip} />
            <Check
              ok={check.visible && check.distance === 'ok'}
              label={check.view === 'front' || check.view === 'back' ? text.checkDistanceFaced : text.checkDistance}
              tip={check.distance === 'tooFar' ? text.checkTooFar : portrait ? text.checkTurn : text.checkTooClose}
            />
            <Check ok={check.horizontal} label={text.checkHorizontal} tip={text.checkHorizontalTip} />
          </ul>
          <p class="small center">
            {text.viewLabel}: <b>{text.views[check.view]}</b>. {text.viewTips[check.view]}
          </p>
          <FacingChoice facing={facing} onChoose={chooseFacing} compact />
          <div class="row-s center-row">
            <SpeechChip />
          </div>
          {check.seen && check.view !== 'front' && check.view !== 'back' && (
            <p class="small center muted num">
              {(Object.keys(text.joints) as (keyof typeof text.joints)[])
                .map((j) => `${check.seen![j] ? '✓' : '✗'} ${text.joints[j]}`)
                .join('   ')}
            </p>
          )}
          <p class="small center">{calibration ? text.calibrateText : check.ready ? text.readyText : text.position}</p>
          <div class="row-s wrap center-row">
            <Button small variant="primary" onClick={() => setStage('countdown')}>
              {text.startAnyway}
            </Button>
            <Button small onClick={() => onFallback('tap')}>
              {text.manual}
            </Button>
            {!!ghost?.length && (
              <button type="button" class="chip" aria-pressed={useGhost} onClick={() => setUseGhost(!useGhost)}>
                <Icon name="ghost" size={16} />
                {useGhost ? text.ghostOn : text.ghostOff}
              </button>
            )}
            <button type="button" class="chip" aria-pressed={recording} onClick={() => setRecording(!recording)}>
              {text.record}
            </button>
          </div>
        </div>
      )}

      {stage === 'countdown' && (
        <div class="camera-center">
          <Countdown onDone={begin} label={text.holdPlank} />
        </div>
      )}

      {stage === 'counting' && (
        <>
          <div class="camera-count">
            <PlateDial
              value={count}
              goal={goal}
              size={190}
              marks={!target && !calibration}
              ghost={useGhost && ghost?.length ? ghostCount : undefined}
              label={`${count} ${common.reps}`}
              pulseKey={count}
            >
              <b class="camera-number" aria-live="assertive">
                {count}
              </b>
              {(target || calibration) && <span class="plate-caption">/ {goal}</span>}
            </PlateDial>
          </div>
          {hint && (
            <div key={hint.id} class={`camera-hint ${hint.tone} shake`} role="alert">
              {hint.text}
            </div>
          )}
          <div class="camera-bottom stack-s">
            {useGhost && ghost?.length ? (
              <p class={`center lead ${diff >= 0 ? 'good' : 'warn'}`}>
                <Icon name="ghost" size={20} /> {text.ghostAhead(diff)}
              </p>
            ) : null}
            <p class="tiny center muted">
              {text.views[info.view]}, {info.source === 'height' ? text.sourceHeight : text.sourceArm}. {angles}
              {invalid ? `  ${invalid} ${text.invalid}` : ''}
            </p>
            {!calibration && (
              <div class="adjust-row">
                <button type="button" class="adjust-btn minus" aria-label={text.removeRepLabel} disabled={count === 0} onClick={() => adjust(-1)}>
                  {text.removeRep}
                </button>
                <button type="button" class="adjust-btn plus" aria-label={text.addRepLabel} onClick={() => adjust(1)}>
                  {text.addRep}
                </button>
              </div>
            )}
            <Button variant="primary" big block icon="stop" onClick={finish}>
              {text.finishSet}
            </Button>
          </div>
        </>
      )}
    </main>
  );
}

/** Privacy note and where to put the phone, shown before the camera opens for the first time. */
export function CameraIntro({ facing, onChoose, onCancel, onAllow }: { facing: Facing; onChoose: (next: Facing) => void; onCancel: () => void; onAllow: () => void }) {
  return (
    <main class="page enter">
      <header class="page-head">
        <IconButton icon="close" label={common.close} onClick={onCancel} />
        <h1>{text.privacyTitle}</h1>
      </header>
      <ul class="cues">
        {text.privacy.map((p) => (
          <li key={p}>
            <Icon name="shield" size={20} class="good" />
            {p}
          </li>
        ))}
      </ul>
      <div class="panel">
        <h3>{text.placeTitle}</h3>
        <p>{text.placeText}</p>
        <h4>{text.placeSide.title}</h4>
        <PlacementArt kind="side" />
        <p class="small">{text.placeSide.text}</p>
        <h4>{text.placeFront.title}</h4>
        <PlacementArt kind="front" />
        <p class="small">{text.placeFront.text}</p>
        <FacingChoice facing={facing} onChoose={onChoose} />
        <ul class="bullets muted small">
          {text.placeTips.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      </div>
      <Button
        variant="primary"
        big
        block
        icon="camera"
        onClick={() => {
          unlockAudio();
          unlockSpeech();
          void setMeta('cameraIntroSeen', true);
          onAllow();
        }}
      >
        {text.allow}
      </Button>
    </main>
  );
}

/** Front camera or back camera, with a short reason for each. */
function FacingChoice({ facing, onChoose, compact }: { facing: Facing; onChoose: (next: Facing) => void; compact?: boolean }) {
  return (
    <div class="stack-s">
      {!compact && <h4>{text.cameraLabel}</h4>}
      <div class="row-s wrap center-row" role="group" aria-label={text.cameraLabel}>
        <button type="button" class="chip" aria-pressed={facing === 'user'} onClick={() => onChoose('user')}>
          <Icon name="camera" size={16} />
          {text.front}
        </button>
        <button type="button" class="chip" aria-pressed={facing === 'environment'} onClick={() => onChoose('environment')}>
          <Icon name="camera" size={16} />
          {text.backCam}
        </button>
      </div>
      <p class="tiny center muted">{facing === 'user' ? text.cameraHintUser : text.cameraHintEnv}</p>
    </div>
  );
}

function Check({ ok, label, tip }: { ok: boolean; label: string; tip: string }) {
  return (
    <li class={ok ? 'ok' : ''}>
      <span class="check-dot">
        <Icon name={ok ? 'check' : 'close'} size={16} />
      </span>
      <span>
        {label}
        {!ok && <small>{tip}</small>}
      </span>
    </li>
  );
}

/** Where to put the phone: beside the body, whole body in the picture. */
function PlacementArt({ kind }: { kind: 'side' | 'front' }) {
  if (kind === 'front') {
    return (
      <svg class="placement" viewBox="0 0 320 130" aria-hidden="true">
        <path class="placement-cone" d="M258 100 L196 18 L12 18 L12 112 Z" />
        <line x1="8" y1="112" x2="312" y2="112" class="placement-floor" />
        <g class="placement-phone">
          <rect x="258" y="90" width="44" height="22" rx="5" />
          <circle cx="294" cy="96" r="2.5" />
        </g>
        <g class="placement-body">
          <circle cx="150" cy="55" r="11" />
          <path d="M136 66 L84 80 L26 104" />
          <path d="M138 68 L132 90 L136 110" />
        </g>
        <text x="160" y="127" text-anchor="middle">
          {text.placeDistance}
        </text>
      </svg>
    );
  }
  return (
    <svg class="placement" viewBox="0 0 320 130" aria-hidden="true">
      <path class="placement-cone" d="M62 100 L124 18 L308 18 L308 112 Z" />
      <line x1="8" y1="112" x2="312" y2="112" class="placement-floor" />
      <g class="placement-phone">
        <rect x="18" y="90" width="44" height="22" rx="5" />
        <circle cx="26" cy="96" r="2.5" />
      </g>
      <g class="placement-body">
        <circle cx="272" cy="55" r="11" />
        <path d="M258 66 L196 80 L130 104" />
        <path d="M256 68 L250 90 L254 110" />
      </g>
      <text x="150" y="127" text-anchor="middle">
        {text.placeDistance}
      </text>
    </svg>
  );
}
