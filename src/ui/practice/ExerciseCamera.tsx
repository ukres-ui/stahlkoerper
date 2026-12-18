/**
 * Camera set of any exercise: scans the body, counts repetitions or runs a hold clock that only
 * advances in good form. Made to be read from two to three metres away: a coloured frame for the
 * form, one huge number, one short hint. All processing stays on the device.
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { getMeta, setMeta } from '../../data/repo';
import { JOINT_INDEX } from '../../domain/exercise-track/body';
import type { CameraView, HintKey, TrackProfile } from '../../domain/exercise-track/spec';
import { trackSetup } from '../../domain/exercise-track/setup';
import { ExerciseTracker, type Light } from '../../domain/exercise-track/tracker';
import type { Landmark } from '../../domain/pose-geometry';
import { coach, hintText } from '../../i18n/coach.de';
import { common, counter as counterText } from '../../i18n/de';
import { exerciseName } from '../../i18n/exercises.de';
import { clock, plural } from '../../i18n/format';
import { practice as text } from '../../i18n/practice.de';
import { sounds, unlockAudio } from '../../services/audio';
import { attach, CameraFailure, closeCamera, frameLoop, openCamera, type CameraError, type Facing } from '../../services/camera';
import { haptics } from '../../services/haptics';
import { loadPoseDetector, type PoseDetector } from '../../services/pose';
import { speak, unlockSpeech } from '../../services/speech';
import { keepScreenOn } from '../../services/wakelock';
import { Button, IconButton } from '../components/base';
import { confirmDialog, dialogOpen } from '../components/overlay';
import { Countdown } from '../components/Countdown';
import { SpeechChip } from '../components/SpeechChip';
import { PoseSmoother } from '../counter/draw';
import { trackProfile } from '../counter/track-profile';
import { Icon } from '../design/icons';
import { burstAt } from '../fx/sparks';
import { confetti } from '../fx/confetti';
import { drawSkeleton } from './overlay';
import { PoseSketch } from './PoseSketch';
import '../design/practice.css';

export interface CameraOutcome {
  /** A held position (the hold clock) instead of counted movements. */
  held: boolean;
  reps: number;
  manual: number;
  holdSeconds: number;
  /** Time from "go" to the end of the set. */
  elapsedSeconds: number;
  quality: number;
  formScore: number;
  repTimes: number[];
  bestStreakSeconds: number;
  hints: { hint: HintKey; count: number }[];
}

export interface CameraGoal {
  /** Target repetitions of the set (both sides together). */
  reps?: number;
  /** Target seconds: hold time in good form, or length of an interval. */
  seconds?: number;
}

interface Props {
  exerciseId: string;
  goal: CameraGoal;
  /** Second line under the name, for example "Satz 2 von 3". */
  sub?: ComponentChildren;
  /** Plan line and controls shown while setting up. */
  plan?: ComponentChildren;
  /** A sheet is open: do not start by itself. */
  locked?: boolean;
  /** Inside a workout the set ends by itself when the goal is reached. */
  workout?: boolean;
  onDone: (outcome: CameraOutcome) => void;
  onCancel: () => void;
  onFallback: () => void;
}

export function ExerciseCamera(props: Props) {
  const profile = trackProfile(props.exerciseId);
  useEffect(() => {
    if (!profile) props.onFallback();
  }, []);
  return profile ? <Scanner {...props} profile={profile} /> : null;
}

type Stage = 'checking' | 'intro' | 'loading' | 'setup' | 'countdown' | 'active' | 'error';

interface Hud {
  count: number;
  /** Whole tenths of the hold time. */
  held: number;
  light: Light;
  holding: boolean;
  visible: boolean;
  inPosture: boolean;
  ready: boolean;
  hint?: HintKey;
  wrongView: boolean;
}

const EMPTY: Hud = { count: 0, held: 0, light: 'off', holding: false, visible: false, inPosture: false, ready: false, wrongView: false };

/** Which way an arrow beside a hint points. */
const ARROW: Partial<Record<HintKey, 'up' | 'down'>> = {
  hipUp: 'up',
  hipDown: 'down',
  deeper: 'down',
  higher: 'up',
  chestUp: 'up',
  armsUp: 'up',
  legsUp: 'up',
  kneeHigher: 'up',
  pressUp: 'up',
  allDown: 'down',
  lower: 'down',
  notSoDeep: 'up',
  liftMore: 'up',
};

/** Shoulders far apart in a side view (or close together in a front view) mean the phone sees the wrong side. */
function seesWrongSide(lm: Landmark[] | undefined, width: number, height: number, view: CameraView): boolean {
  const ls = lm?.[JOINT_INDEX.shoulderL];
  const rs = lm?.[JOINT_INDEX.shoulderR];
  const lh = lm?.[JOINT_INDEX.hipL];
  const rh = lm?.[JOINT_INDEX.hipR];
  if (!ls || !rs || !lh || !rh || [ls, rs, lh, rh].some((p) => (p.visibility ?? 0) < 0.6)) return false;
  const torso = Math.hypot(((ls.x + rs.x - lh.x - rh.x) / 2) * width, ((ls.y + rs.y - lh.y - rh.y) / 2) * height) || 1;
  const ratio = Math.hypot((ls.x - rs.x) * width, (ls.y - rs.y) * height) / torso;
  return view === 'side' ? ratio > 0.6 : ratio < 0.3;
}

function Scanner({ exerciseId, goal, sub, plan, locked, workout, onDone, onCancel, onFallback, profile }: Props & { profile: TrackProfile }) {
  const setup = trackSetup(exerciseId);
  const hold = profile.kind === 'hold';
  /** An interval: the clock runs down and the camera counts along. */
  const interval = !hold && !!goal.seconds;

  const [stage, setStage] = useState<Stage>('checking');
  const [error, setError] = useState<CameraError | 'model'>('failed');
  const [facing, setFacing] = useState<Facing>('user');
  const [restart, setRestart] = useState(0);
  const [hud, setHud] = useState<Hud>(EMPTY);
  const [flash, setFlash] = useState<{ text: string; tone: 'warn' | 'bad' | 'good'; hint?: HintKey; id: number }>();
  const [left, setLeft] = useState(goal.seconds ?? 0);
  const [portrait, setPortrait] = useState(false);

  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const gauge = useRef<HTMLDivElement>(null);
  const stream = useRef<MediaStream>();
  const stageRef = useRef(stage);
  stageRef.current = stage;
  const begunAt = useRef(0);
  const finished = useRef(false);
  const goalSaid = useRef(false);
  const spokenSeconds = useRef(0);
  const rebuilds = useRef(0);
  const tracker = useRef<ExerciseTracker>();
  tracker.current ??= new ExerciseTracker(profile, { idleEndMs: interval ? 0 : 7000 });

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
    if (finished.current) return;
    finished.current = true;
    const t = tracker.current!;
    t.stop();
    const s = t.summary();
    const elapsed = begunAt.current ? (performance.now() - begunAt.current) / 1000 : 0;
    onDone({
      held: hold,
      reps: s.reps,
      manual: s.manual,
      holdSeconds: s.holdMs / 1000,
      elapsedSeconds: Math.min(interval ? goal.seconds! : 600, elapsed),
      quality: s.quality,
      formScore: s.formScore,
      repTimes: s.repTimes,
      bestStreakSeconds: s.bestStreakMs / 1000,
      hints: s.hints,
    });
  };
  const finishRef = useRef(finish);
  finishRef.current = finish;

  const begin = () => {
    const t = tracker.current!;
    if (t.phase !== 'arming') return;
    t.begin(performance.now());
    begunAt.current = performance.now();
    if (hold) sounds.go();
    setStage('active');
  };

  /** Starts the set: holds go straight on (the clock waits for good form), movements count down first. */
  const start = () => {
    unlockAudio();
    unlockSpeech();
    if (hold) begin();
    else setStage('countdown');
  };

  const reached = () => {
    if (goalSaid.current) return;
    goalSaid.current = true;
    sounds.success();
    haptics.success();
    confetti({ count: 70, origin: 'center', durationMs: 1500 });
    speak(text.goalDone, { interrupt: true });
    // From here on a short rest ends the set; in a workout a held position is done at once.
    tracker.current!.config.idleEndMs = interval ? 0 : 3500;
    if (workout && hold) setTimeout(() => finishRef.current(), 900);
  };

  const say = (hintKey: HintKey) => speak(hintText[hintKey], { interrupt: false, priority: 'count' });

  const live = stage === 'loading' || stage === 'setup' || stage === 'countdown' || stage === 'active';
  useEffect(() => {
    if (!live) return;
    let cancelled = false;
    let stop: (() => void) | undefined;
    let detector: PoseDetector | undefined;
    const smoother = new PoseSmoother();
    let flashAt = -1000;
    let failures = 0;
    let wrong = 0;
    let lastHud = 0;
    let lastKey = '';

    const giveUp = (reason: CameraError | 'model') => {
      // In the middle of a set, keep what was counted so far.
      if (stageRef.current === 'active') return finishRef.current();
      setError(reason);
      setStage('error');
    };

    const frame = (time: number) => {
      const el = video.current;
      const tr = tracker.current!;
      if (!el || !detector) return;
      let landmarks;
      try {
        landmarks = detector.detect(el, time);
        failures = 0;
      } catch {
        // Many failures in a row: the detector lost its graphics context, build a new one.
        if (++failures === 45) {
          detector.close();
          detector = undefined;
          if (rebuilds.current++ < 2) setRestart((n) => n + 1);
          else giveUp('model');
        }
        return;
      }
      const events = tr.update(time, landmarks, el.videoWidth, el.videoHeight);
      for (const event of events) {
        if (event.type === 'rep') {
          flashAt = time;
          sounds.rep(event.count);
          haptics.rep();
          speak(String(event.count), { interrupt: true, rate: 1.35, priority: 'count' });
          if (goal.reps && event.count === goal.reps) reached();
        } else if (event.type === 'shallow') {
          if (stageRef.current !== 'active') continue;
          sounds.invalid();
          setFlash({ text: event.hint ? hintText[event.hint] : coach.shallow, tone: 'bad', hint: event.hint, id: time });
          if (event.hint) say(event.hint);
        } else if (event.type === 'hint') {
          if (stageRef.current !== 'active') continue;
          if (event.level === 'bad') haptics.warning();
          setFlash({ text: hintText[event.hint], tone: event.level, hint: event.hint, id: time });
          say(event.hint);
        } else if (event.type === 'holdOn') {
          sounds.tap();
          setFlash(undefined);
          speak(coach.clockRuns, { interrupt: true, priority: 'count' });
        } else if (event.type === 'holdOff') {
          sounds.warning();
          speak(event.hint ? hintText[event.hint] : coach.clockStops, { interrupt: true });
        } else if (event.type === 'lost') {
          if (stageRef.current === 'active') {
            setFlash({ text: coach.lost, tone: 'bad', id: time });
            speak(coach.lost);
          }
        } else if (event.type === 'found') setFlash(undefined);
        else if (event.type === 'setEnd') finishRef.current();
      }

      if (hold && tr.phase === 'active') {
        const held = tr.holdMs / 1000;
        if (goal.seconds) {
          const rest = Math.ceil(goal.seconds - held);
          if (rest <= 3 && rest > 0 && spokenSeconds.current !== -rest) {
            spokenSeconds.current = -rest;
            sounds.tick();
          }
          if (held >= goal.seconds) reached();
        }
        const ten = Math.floor(held / 10) * 10;
        if (tr.holding && ten > 0 && ten > spokenSeconds.current && spokenSeconds.current >= 0) {
          spokenSeconds.current = ten;
          speak(String(ten), { interrupt: true, priority: 'count' });
        }
      }

      const active = stageRef.current === 'active';
      if (canvas.current) {
        drawSkeleton(canvas.current, el, smoother.smooth(landmarks, el.videoWidth, el.videoHeight, time), tr.light, tr.near, Math.max(0, 1 - (time - flashAt) / 450));
      }
      if (gauge.current) {
        const share = Math.min(1, tr.progress);
        gauge.current.style.setProperty('--fill', String(share));
        gauge.current.classList.toggle('full', share >= profile.depth);
      }
      wrong = !active && seesWrongSide(landmarks, el.videoWidth, el.videoHeight, profile.view) ? wrong + 1 : 0;
      if (time - lastHud < 90) return;
      lastHud = time;
      setPortrait(el.videoHeight > el.videoWidth);
      const next: Hud = {
        count: tr.count,
        held: Math.floor(tr.holdMs / 100),
        light: tr.light,
        holding: tr.holding,
        visible: tr.visible,
        inPosture: tr.inPosture,
        ready: tr.ready,
        hint: tr.hint,
        wrongView: wrong > 20,
      };
      const key = Object.values(next).join();
      if (key !== lastKey) {
        lastKey = key;
        setHud(next);
      }
    };

    void (async () => {
      try {
        closeCamera(stream.current);
        stream.current = await openCamera(facing, 640, 480);
        if (cancelled || !video.current) {
          closeCamera(stream.current);
          return;
        }
        await attach(video.current, stream.current);
        detector = await loadPoseDetector().catch(() => {
          throw new Error('model');
        });
        if (cancelled || !video.current) return;
        if (stageRef.current === 'loading') {
          setStage('setup');
          speak(`${exerciseName(exerciseId)}. ${coach.view[profile.view]}.`);
        }
        stop = frameLoop(video.current, frame);
      } catch (e) {
        if (cancelled) return;
        giveUp(e instanceof CameraFailure ? e.reason : 'model');
      }
    })();

    // After a call or app switch iOS may have ended the camera.
    const back = () => {
      if (document.visibilityState !== 'visible') return;
      const ended = stream.current?.getVideoTracks().some((track) => track.readyState === 'ended');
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

  // Seen and in the start position: off it goes, without touching the phone.
  useEffect(() => {
    if (stage === 'setup' && hud.ready && !locked) start();
  }, [stage, hud.ready, locked]);

  // The interval clock runs on its own, so it also ends when the camera loses the person.
  useEffect(() => {
    if (stage !== 'active' || !interval) return;
    let rest = goal.seconds! * 1000;
    let previous = performance.now();
    let said = Math.ceil(goal.seconds!);
    setLeft(said);
    const timer = setInterval(() => {
      const now = performance.now();
      if (!dialogOpen()) rest -= now - previous;
      previous = now;
      const whole = Math.max(0, Math.ceil(rest / 1000));
      if (whole !== said) {
        said = whole;
        setLeft(whole);
        if (whole <= 3 && whole > 0) sounds.tick();
      }
      if (rest <= 0) {
        clearInterval(timer);
        sounds.success();
        finishRef.current();
      }
    }, 100);
    return () => clearInterval(timer);
  }, [stage]);

  useEffect(() => {
    if (!flash) return;
    const timer = setTimeout(() => setFlash((f) => (f?.id === flash.id ? undefined : f)), 2600);
    return () => clearTimeout(timer);
  }, [flash]);

  const chooseFacing = (next: Facing) => {
    setFacing(next);
    void setMeta('cameraFacing', next);
  };

  const close = async () => {
    const t = tracker.current!;
    const worked = t.count > 0 || t.holdMs >= 3000;
    if (stage === 'active' && worked && !(await confirmDialog({ title: coach.quit, text: coach.quitText, danger: true }))) return;
    finished.current = true;
    onCancel();
  };

  const manual = (delta: 1 | -1, event: MouseEvent) => {
    const t = tracker.current!;
    const count = delta === 1 ? t.addManual(performance.now()) : t.removeLast();
    haptics.rep();
    if (delta === 1) {
      sounds.rep(count);
      burstAt(event.clientX, event.clientY, 8);
      if (goal.reps && count === goal.reps) reached();
    } else sounds.tap();
    setHud((h) => ({ ...h, count }));
  };

  if (stage === 'checking') return <main class="fullscreen xcam" />;

  if (stage === 'intro') {
    return (
      <main class="fullscreen px-screen">
        <header class="page-head">
          <IconButton icon="close" label={common.close} onClick={onCancel} />
          <h1>{coach.privacyTitle}</h1>
        </header>
        <div class="fs-body px-scroll">
          <figure class="px-sketch-card">
            <PoseSketch id={exerciseId} view={profile.view} />
            <figcaption>{coach.view[profile.view]}</figcaption>
          </figure>
          <p>{setup ? coach.placementAt[setup.spot][setup.view] : coach.placement[profile.view]}</p>
          {setup?.note && <p class="muted small">{coach.placementNote[setup.note]}</p>}
          <p class="muted small">{coach.placementLight}</p>
          <ul class="cues px-left">
            {counterText.privacy.map((p) => (
              <li key={p}>
                <Icon name="shield" size={20} class="good" />
                {p}
              </li>
            ))}
          </ul>
          <p class="muted small">{coach.onlySimulated}</p>
        </div>
        <div class="fs-actions">
          <Button
            variant="primary"
            block
            icon="camera"
            onClick={() => {
              unlockSpeech();
              void setMeta('cameraIntroSeen', true);
              setStage('loading');
            }}
          >
            {coach.allow}
          </Button>
          <Button variant="quiet" block onClick={onFallback}>
            {text.noCamera}
          </Button>
        </div>
      </main>
    );
  }

  if (stage === 'error') {
    return (
      <main class="fullscreen px-screen">
        <header class="page-head">
          <IconButton icon="close" label={common.close} onClick={onCancel} />
          <h1>{exerciseName(exerciseId)}</h1>
        </header>
        <div class="fs-body">
          <Icon name="camera" size={64} class="muted" />
          <h2>{error === 'model' ? counterText.modelFailed : counterText.cameraError[error]}</h2>
        </div>
        <div class="fs-actions">
          <Button variant="primary" block onClick={onFallback}>
            {text.noCamera}
          </Button>
          <Button variant="ghost" block icon="repeat" onClick={() => setStage('loading')}>
            {common.retry}
          </Button>
        </div>
      </main>
    );
  }

  const mirrored = facing === 'user';
  const active = stage === 'active';
  const light: Light = stage === 'loading' ? 'off' : hud.light;
  const held = hud.held / 10;
  const target = goal.reps ?? 0;
  const bad = active && light === 'bad';
  // While the form is bad the reason stays up; short messages come and go.
  const banner = !active ? undefined : (bad || light === 'off') && hud.hint ? { text: hintText[hud.hint], tone: 'bad' as const, hint: hud.hint as HintKey | undefined, id: 0 } : flash;
  const lightText =
    light === 'off'
      ? coach.lightOff
      : hold
        ? hud.holding
          ? light === 'warn'
            ? coach.lightWarn
            : coach.clockRuns
          : coach.clockStops
        : light === 'good'
          ? coach.lightGood
          : light === 'warn'
            ? coach.lightWarn
            : coach.lightBadReps;
  const arrow = banner?.hint ? ARROW[banner.hint] : undefined;

  return (
    <main class={`fullscreen xcam light-${light}${hold ? ' hold' : ''}`} data-stage={stage}>
      <div class={`xcam-view${mirrored ? ' mirrored' : ''}`}>
        <video ref={video} muted playsInline autoPlay />
        <canvas ref={canvas} aria-hidden="true" />
      </div>
      <div class="xcam-frame" aria-hidden="true" />

      <header class="xcam-top">
        <IconButton icon="left" label={common.close} onClick={() => void close()} />
        <div class="grow center">
          <p class="xcam-name">{exerciseName(exerciseId)}</p>
          {sub && <div class="xcam-sub">{sub}</div>}
        </div>
        <IconButton icon="switchCamera" label={counterText.switchCamera} onClick={() => chooseFacing(mirrored ? 'environment' : 'user')} />
      </header>

      {stage === 'loading' && (
        <div class="xcam-center">
          <div class="spinner" />
          <p>{coach.loading}</p>
        </div>
      )}

      {stage === 'setup' && (
        <>
          {(hud.wrongView || (portrait && profile.posture[1] < 55)) && <p class="xcam-advice">{hud.wrongView ? coach.wrongView[profile.view] : text.turnPhone}</p>}
          <div class="xcam-setup">
            <div class="xcam-guide">
              <figure class="px-sketch-card">
                <PoseSketch id={exerciseId} view={profile.view} />
                <figcaption>{coach.view[profile.view]}</figcaption>
              </figure>
              <ul class="px-checks">
                <Check ok={hud.visible} label={coach.checkVisible} tip={coach.checkVisibleTip} />
                {hold ? (
                  <li class="px-note">{coach.holdGetIn}</li>
                ) : (
                  <>
                    <Check ok={hud.visible && hud.inPosture} label={coach.checkPosture} tip={coach.checkPostureTip} />
                    <Check ok={hud.ready} label={coach.checkStill} tip={coach.checkStillTip} />
                  </>
                )}
              </ul>
            </div>
            {plan}
            <div class="xcam-setup-actions">
              <Button variant="primary" block onClick={start}>
                {text.jumpIn}
              </Button>
              <div class="row-s px-between">
                <SpeechChip />
                <Button variant="quiet" small onClick={onFallback}>
                  {text.noCamera}
                </Button>
              </div>
            </div>
          </div>
        </>
      )}

      {stage === 'countdown' && (
        <div class="xcam-center">
          <Countdown onDone={begin} paused={locked || dialogOpen()} label={coach.view[profile.view]} />
        </div>
      )}

      {active && (
        <>
          <p class="xcam-status" role="status">
            <Icon name={hold ? (hud.holding ? 'play' : 'pause') : light === 'bad' || light === 'off' ? 'warning' : 'check'} size={22} />
            {lightText}
          </p>

          {!hold && (
            <div class="xcam-gauge" ref={gauge} style={{ '--depth': String(profile.depth) }} aria-hidden="true">
              <i />
              <b />
              <span>{text.gauge}</span>
            </div>
          )}

          {banner && (
            <div key={banner.id || banner.text} class={`xcam-banner ${banner.tone}`} role="alert">
              {arrow && <Icon name={arrow} size={56} class={`xcam-arrow ${arrow}`} />}
              <span>{banner.text}</span>
            </div>
          )}

          <div class="xcam-hud">
            <div class="xcam-read">
              {hold ? (
                <>
                  <p class="xcam-number clock" aria-label={coach.timeLeft}>
                    {clock(Math.floor(held))}
                  </p>
                  {goal.seconds ? (
                    <>
                      <div class="xcam-bar" aria-hidden="true">
                        <i style={{ transform: `scaleX(${Math.min(1, held / goal.seconds)})` }} />
                      </div>
                      <p class="xcam-small">{held >= goal.seconds ? (workout ? text.goalDone : coach.goalReached) : coach.goal(clock(goal.seconds))}</p>
                    </>
                  ) : null}
                </>
              ) : interval ? (
                <>
                  <p class="xcam-number clock">{clock(left)}</p>
                  <div class="xcam-bar" aria-hidden="true">
                    <i style={{ transform: `scaleX(${left / goal.seconds!})` }} />
                  </div>
                  <p class="xcam-small strong" aria-live="polite">
                    {plural(hud.count, 'Wiederholung', common.reps)}
                  </p>
                </>
              ) : (
                <>
                  <p class="xcam-line" aria-live="assertive">
                    <b key={hud.count} class="xcam-number pop">
                      {hud.count}
                    </b>
                    {target > 0 && <span class="xcam-of">{text.of(String(target))}</span>}
                  </p>
                  <Segments value={hud.count} total={target} />
                </>
              )}
            </div>
            <div class="xcam-actions">
              {!hold && (
                <>
                  <button type="button" class="xcam-adjust" aria-label={text.removeRepLabel} disabled={hud.count === 0} onClick={(e) => manual(-1, e)}>
                    <Icon name="minus" size={22} />
                  </button>
                  <button type="button" class="xcam-adjust plus" aria-label={text.addRepLabel} onClick={(e) => manual(1, e)}>
                    {text.addRep}
                  </button>
                </>
              )}
              <Button variant="primary" class="xcam-finish" onClick={finish}>
                {coach.finish}
              </Button>
            </div>
          </div>
        </>
      )}
    </main>
  );
}

/** One notch per repetition: the progress can be read without reading the number. */
function Segments({ value, total }: { value: number; total: number }) {
  if (!total) return null;
  if (total > 30) {
    return (
      <div class="xcam-bar" aria-hidden="true">
        <i style={{ transform: `scaleX(${Math.min(1, value / total)})` }} />
      </div>
    );
  }
  return (
    <div class="xcam-notches" aria-hidden="true">
      {Array.from({ length: total }, (_, i) => (
        <i key={i} class={i < value ? 'on' : undefined} />
      ))}
    </div>
  );
}

function Check({ ok, label, tip }: { ok: boolean; label: string; tip: string }) {
  return (
    <li class={ok ? 'ok' : undefined}>
      <span class="px-check-dot">
        <Icon name={ok ? 'check' : 'more'} size={16} />
      </span>
      <span>
        {label}
        {!ok && <small>{tip}</small>}
      </span>
    </li>
  );
}
