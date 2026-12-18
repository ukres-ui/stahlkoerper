/**
 * The workout player (chapter 8.4). Every finished set is saved at once; a draft lets an
 * interrupted workout continue where it stopped.
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { appData, derived, profile } from '../../data/store';
import { addSet, clearDraft, getDraft, remove, saveDraft, saveProfile, saveSession, updateSession } from '../../data/repo';
import { newId } from '../../data/db';
import { stepsKcal, stretching, warmup, estimateMinutes, type WorkoutStep } from '../../domain/workouts';
import { ALL_PUSHUPS } from '../../domain/exercises';
import { hasCamera } from '../../domain/exercise-track/specs';
import { coreDays, program, sixpackLevel } from '../../domain/programs';
import { toDayKey } from '../../domain/dates';
import { DEFAULT_WEIGHT_KG } from '../../domain/energy';
import { trainingBonus } from '../../domain/nutrition';
import { outlook, pushHistory } from '../../domain/plan';
import type { Feel, SessionPlanSnapshot, SetLog, WristPain } from '../../domain/types';
import { common, player as text, rpe as rpeText } from '../../i18n/de';
import { exerciseName, exerciseText } from '../../i18n/exercises.de';
import { coach } from '../../i18n/coach.de';
import { practice as practiceText } from '../../i18n/practice.de';
import { clock, duration, kcal } from '../../i18n/format';
import { back, href, navigate, route, setLeaveGuard } from '../../app/router';
import { busy } from '../../app/state';
import { sounds, unlockAudio } from '../../services/audio';
import { haptics } from '../../services/haptics';
import { speak, stopSpeaking, unlockSpeech } from '../../services/speech';
import { keepScreenOn } from '../../services/wakelock';
import { Button, CountUp, IconButton, Stat, Stepper, Switch } from '../components/base';
import { confirmDialog, Sheet, dialogOpen } from '../components/overlay';
import { Countdown } from '../components/Countdown';
import { SpeechChip } from '../components/SpeechChip';
import { TimerRing } from '../components/TimerRing';
import { Icon } from '../design/icons';
import { Figure, FigureThumb } from '../figure/Figure';
import { confetti } from '../fx/confetti';
import { burstAt } from '../fx/sparks';
import { stepDetail } from '../workout';
import { buildAny, buildText, loadLabel } from '../adaptive/plan';
import { LevelUp } from '../adaptive/LevelUp';
import { WeightLine } from '../adaptive/WeightLine';
import { NextTime } from '../adaptive/NextTime';
import { dyn, feelText } from '../../i18n/dynamic.de';
import { CameraCounter } from '../counter/CameraCounter';
import { ExerciseCamera, type CameraOutcome } from '../practice/ExerciseCamera';
import { isPerSide, storedReps } from '../practice/plan';
import { keep, recall } from '../remember';
import '../design/player.css';

const FEEL_RPE: Record<Feel, number> = { easy: 3, ok: 6, hard: 9 };

/** With a single dumbbell for a two-arm exercise the camera cannot follow, so it is not offered. */
const withCamera = (step: WorkoutStep) => hasCamera(step.exerciseId) && !step.load?.alternate;

/** What the camera knows about a set beyond its number. */
type CameraData = Pick<SetLog, 'source' | 'validReps' | 'invalidReps' | 'quality' | 'minElbowAngle' | 'bodyLineScore' | 'repTimes' | 'cameraCount'>;

interface StepResult {
  setId?: string;
  reps?: number;
  seconds: number;
}

interface PlayerState {
  key: string;
  title: string;
  templateId: string;
  steps: WorkoutStep[];
  plan?: SessionPlanSnapshot;
  sessionId: string;
  startedAt: number;
  index: number;
  stage: 'ready' | 'work' | 'rest' | 'done';
  results: Record<number, StepResult>;
  startXp: number;
  startRecord: number;
}

/** Stores the workout. It counts as complete when every main step has a result. */
async function saveWorkout(current: PlayerState) {
  const results = Object.entries(current.results);
  await clearDraft('player');
  if (!results.length) return;
  const completed = current.steps.every((s, i) => s.phase !== 'main' || !!current.results[i]);
  const main = results.filter(([i]) => current.steps[Number(i)]?.phase === 'main');
  const weight = profile.value.weightKg ?? DEFAULT_WEIGHT_KG;
  const done = results.map(([i, r]) => ({ exerciseId: current.steps[Number(i)]!.exerciseId, seconds: r.seconds }));
  const activeSeconds = Math.round(done.reduce((a, s) => a + s.seconds, 0));
  if (current.plan?.kind === 'test' && main.length && main.every(([, r]) => !r.reps)) {
    // Not a single standard push-up yet: start with the easiest level instead of testing forever.
    await saveProfile({ startMaxPushups: 1 });
  }
  await saveSession({
    id: current.sessionId,
    day: toDayKey(current.startedAt),
    startedAt: current.startedAt,
    endedAt: Date.now(),
    templateId: current.templateId,
    title: current.title,
    activeSeconds,
    kcal: stepsKcal(done, weight),
    completed,
    plan: current.plan,
  });
}

async function initialState(): Promise<PlayerState | undefined> {
  const params = route.value.params;
  const draft = await getDraft<PlayerState>('player');
  const fresh = draft && draft.key === params.get('w') && toDayKey(draft.startedAt) === toDayKey(Date.now());
  if (draft && (params.get('resume') || fresh)) {
    // A set that already has a result must not be done (and stored) a second time.
    const finished = !!draft.results[draft.index] && draft.index + 1 < draft.steps.length;
    return { ...draft, index: finished ? draft.index + 1 : draft.index, stage: 'ready' };
  }
  // An older or different workout is kept as it is before the new one takes its place.
  if (draft) await saveWorkout(draft);
  const key = params.get('w') ?? 'push';
  const d = derived.value;
  const built = buildAny(key);
  if (!built) return undefined;
  const warm = params.get('warm') !== '0' && key !== 'mobility';
  const stretch = params.get('stretch') !== '0' && key !== 'mobility' && key !== 'test';
  return {
    key,
    title: built.title,
    templateId: built.workout.templateId,
    steps: [...(warm ? warmup() : []), ...built.workout.steps, ...(stretch ? stretching() : [])],
    plan: built.plan,
    sessionId: newId(),
    startedAt: Date.now(),
    index: 0,
    stage: 'ready',
    results: {},
    startXp: d.xp.total,
    startRecord: d.stats.record,
  };
}

/** Seconds that count down, independent of throttled timers in the background. */
function useCountdown(seconds: number, running: boolean, onDone: () => void, onSecond?: (left: number) => void) {
  const [left, setLeft] = useState(seconds);
  const remaining = useRef(seconds * 1000);
  const last = useRef(Math.ceil(seconds));
  const callbacks = useRef({ onDone, onSecond });
  callbacks.current = { onDone, onSecond };
  useEffect(() => {
    if (!running) return;
    let previous = Date.now();
    let finished = false;
    const timer = setInterval(() => {
      const now = Date.now();
      remaining.current -= now - previous;
      previous = now;
      const value = Math.max(0, remaining.current / 1000);
      setLeft(value);
      const whole = Math.ceil(value);
      if (whole !== last.current) {
        last.current = whole;
        callbacks.current.onSecond?.(whole);
      }
      if (value <= 0 && !finished) {
        finished = true;
        clearInterval(timer);
        callbacks.current.onDone();
      }
    }, 200);
    return () => clearInterval(timer);
  }, [running]);
  const add = (extra: number) => {
    remaining.current += extra * 1000;
    setLeft(remaining.current / 1000);
  };
  return { left, add };
}

function TimedStep({ step, paused, onDone, onCamera }: { step: WorkoutStep; paused: boolean; onDone: (seconds: number) => void; onCamera: () => void }) {
  const total = step.seconds ?? 30;
  const { left } = useCountdown(
    total,
    !paused,
    () => {
      sounds.success();
      haptics.success();
      onDone(total);
    },
    (s) => {
      if (s <= 3 && s > 0) {
        sounds.tick();
        speak(String(s), { interrupt: true, rate: 1.2, priority: 'count', context: 'countdown' });
      }
      if (total >= 30 && s === Math.round(total / 2)) speak(text.halfway, { priority: 'count' });
      if (profile.value.coach && total >= 30 && s === 10) {
        speak(text.coach[Math.floor(Math.random() * text.coach.length)]!, { priority: 'count' });
      }
    },
  );
  return (
    <>
      <TimerRing ratio={left / total} label={clock(left)}>
        <b class="timer-number">{Math.ceil(left)}</b>
        <span class="muted">{common.seconds}</span>
      </TimerRing>
      <div class="row-s">
        {hasCamera(step.exerciseId) && (
          <Button variant="ghost" small icon="camera" onClick={onCamera}>
            {coach.withCamera}
          </Button>
        )}
        <Button variant="primary" small onClick={() => onDone(Math.round(total - left))}>
          {common.done}
        </Button>
      </div>
    </>
  );
}

function RepStep({
  step,
  onDone,
  onCamera,
}: {
  step: WorkoutStep;
  onDone: (reps: number) => void;
  onCamera: () => void;
}) {
  const target = step.reps ?? 10;
  const [entry, setEntry] = useState(false);
  const [reps, setReps] = useState(target);
  const [tapped, setTapped] = useState(0);
  const [tapping, setTapping] = useState(false);

  const tap = (event: PointerEvent) => {
    const next = tapped + 1;
    setTapped(next);
    sounds.rep(next);
    haptics.rep();
    burstAt(event.clientX, event.clientY, 8);
    speak(String(next), { interrupt: true, rate: 1.3, priority: 'count' });
  };

  return (
    <>
      {tapping ? (
        <button type="button" class="pl-tap" onPointerDown={tap} aria-label={text.tapCount}>
          <b key={tapped} class="zk-bignum display">
            {tapped}
          </b>
          <span class="zk-caption">{text.target(target)}</span>
        </button>
      ) : (
        <div class="pl-target">
          <b class="zk-bignum display">{target}</b>
          <span class="zk-caption">{step.amrap ? text.amrap(target) : isPerSide(step.exerciseId) || step.load?.alternate ? dyn.repsPerSide : common.reps}</span>
        </div>
      )}
      {step.tempoDown ? <p class="pl-tempo voice">{text.tempoHint(step.tempoDown)}</p> : null}
      <div class="pl-actions">
        <Button
          variant="primary"
          block
          onClick={() => {
            setReps(tapping ? tapped : target);
            setEntry(true);
          }}
        >
          {text.setDone}
        </Button>
        {withCamera(step) && (
          <div class="grid-2">
            <Button variant="ghost" small icon="camera" onClick={onCamera}>
              {text.useCamera}
            </Button>
            <Button variant="ghost" small icon="tap" onClick={() => setTapping(!tapping)}>
              {text.tapCount}
            </Button>
          </div>
        )}
      </div>
      {entry && (
        <Sheet title={text.howMany} onClose={() => setEntry(false)}>
          <div class="pl-entry">
            <Stepper value={reps} onChange={setReps} label={common.reps} />
          </div>
          <Button
            variant="primary"
            block
            onClick={() => {
              setEntry(false);
              onDone(reps);
            }}
          >
            {common.save}
          </Button>
        </Sheet>
      )}
    </>
  );
}

function Rest({
  seconds,
  next,
  paused,
  onDone,
  onRepeat,
  children,
}: {
  seconds: number;
  next: WorkoutStep;
  paused: boolean;
  onDone: () => void;
  onRepeat?: () => void;
  children?: ComponentChildren;
}) {
  const { left, add } = useCountdown(seconds, !paused, onDone, (s) => {
    if (s <= 3 && s > 0) sounds.tick();
    if (s === 10 && seconds > 20) speak(text.announce(exerciseName(next.exerciseId), stepDetail(next)));
  });
  const [total, setTotal] = useState(seconds);
  return (
    <>
      <h2 class="pl-rest-title">{text.rest}</h2>
      <TimerRing ratio={left / total} tone="steel" breathe={!paused} label={`${text.rest} ${clock(left)}`}>
        <b class="timer-number">{Math.ceil(left)}</b>
        <span class="muted">{common.seconds}</span>
      </TimerRing>
      <div class="row-s wrap center-row">
        <Button
          small
          variant="ghost"
          onClick={() => {
            add(15);
            setTotal((t) => t + 15);
          }}
        >
          {text.addTime}
        </Button>
        <Button small variant="primary" onClick={onDone}>
          {common.skip}
        </Button>
        {onRepeat && (
          <Button small variant="quiet" icon="repeat" onClick={onRepeat}>
            {text.repeatSet}
          </Button>
        )}
      </div>
      <div class="pl-next">
        <FigureThumb id={next.exerciseId} size={64} />
        <div class="grow">
          <p class="muted tiny">{text.nextUp}</p>
          <p class="item-title">{exerciseName(next.exerciseId)}</p>
          <p class="item-sub">{stepDetail(next)}</p>
          {/* Time to screw the plates on while resting. */}
          {next.load && <p class="item-sub">{buildText(next.load)}</p>}
        </div>
      </div>
      {children}
    </>
  );
}

function Summary({ state }: { state: PlayerState }) {
  const d = derived.value;
  const [rating, setRating] = useState<number>();
  const [feel, setFeel] = useState<Feel>();
  const [note, setNote] = useState('');
  const [pain, setPain] = useState<WristPain>(profile.value.wristPain);
  const session = appData.value.sessions.find((s) => s.id === state.sessionId);
  const results = Object.values(state.results);
  const reps = results.reduce((a, r) => a + (r.reps ?? 0), 0);
  const record = d.stats.record > state.startRecord ? d.stats.record : undefined;
  const gained = Math.max(0, d.xp.total - state.startXp);
  const p = profile.value;

  // What this result changes: the same rules the planner uses for the next session of this kind.
  const history = pushHistory(appData.value.sessions, appData.value.sets);
  const item = session ? history.find((h) => h.at === session.startedAt) : undefined;
  const next = item ? outlook(history, item) : undefined;
  const planned = state.plan ? state.plan.targets.reduce((a, t) => a + t, 0) : 0;
  const mine = appData.value.sets.filter((s) => s.sessionId === state.sessionId);
  const valid = mine.reduce((a, s) => a + (s.validReps ?? 0), 0);
  const counted = valid + mine.reduce((a, s) => a + (s.invalidReps ?? 0), 0);
  const bonus = session ? trainingBonus(session.kcal, p.trainingCredit) : 0;
  const needRating = next === 'progress' && rating === undefined;
  // Did this core day lift the sixpack level? Compared with the same history without it.
  const levelOfDays = (list: typeof appData.value.sessions) => sixpackLevel(coreDays(list), d.stats.longestPlankSec).level;
  const levelNow = levelOfDays(appData.value.sessions);
  const levelledUp = !!session && state.templateId.startsWith('core') && levelNow > levelOfDays(appData.value.sessions.filter((s) => s.id !== state.sessionId));

  useEffect(() => {
    sounds.success();
    confetti({ count: 110, durationMs: 2400 });
    speak(text.announceDone);
  }, []);

  const done = async () => {
    if (session) await updateSession(session.id, { rpe: rating, note: note.trim() || undefined });
    if (pain !== profile.value.wristPain) await saveProfile({ wristPain: pain });
    navigate('heute', undefined, { replace: true });
  };

  return (
    <main class="page enter summary pl-summary">
      <div class="center pl-hero">
        <Icon name="trophy" size={32} class="muted" />
        <h1>{session?.completed ? text.summary : text.summaryPartly}</h1>
        {record && <p class="pl-record voice">{text.newRecord(record)}</p>}
      </div>
      <div class="grid-2">
        <Stat value={duration(session?.activeSeconds ?? 0)} label={text.duration} />
        <Stat value={<CountUp value={reps} />} label={common.reps} />
        <Stat value={session ? kcal(session.kcal) : '–'} label={text.calories} />
        <Stat
          value={
            <>
              +<CountUp value={gained} />
            </>
          }
          label={text.xp}
        />
      </div>

      {levelledUp && <LevelUp level={levelNow} />}

      {(next || (item && planned > 0)) && (
        <section class="panel stack-s" aria-live="polite">
          <h3>{text.review.title}</h3>
          {item && planned > 0 && <p class="small">{text.review.result(item.done.reduce((a, n) => a + n, 0), planned)}</p>}
          {counted > 0 && <p class="small">{text.review.form(valid, counted)}</p>}
          {next && <p class="small">{needRating ? text.review.askRpe : text.review.outlook[next]}</p>}
          {p.foodEnabled && (
            <p class="small muted">
              {text.review.food(bonus, d.goals.proteinG)} <a href={href('essen')}>{text.review.foodLink}</a>
            </p>
          )}
        </section>
      )}

      {!state.plan && session && (
        <>
          <section class="stack-s">
            <h3>{dyn.feelTitle}</h3>
            <div class="pl-feel" role="group" aria-label={dyn.feelTitle}>
              {(['easy', 'ok', 'hard'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={feel === value}
                  onClick={() => {
                    setFeel(value);
                    // The same answer as an effort rating, for history and reports.
                    const rpe = FEEL_RPE[value];
                    setRating(rpe);
                    sounds.tap();
                    haptics.tap();
                    void updateSession(session.id, { feel: value, rpe });
                  }}
                >
                  {feelText[value].label}
                </button>
              ))}
            </div>
            <p class="muted small" aria-live="polite">
              {feel ? feelText[feel].after : ''}
            </p>
          </section>
          <NextTime ids={state.steps.filter((s) => s.phase === 'main').map((s) => s.exerciseId)} workoutKey={state.key} />
        </>
      )}

      {state.plan && (
        <section class="stack-s">
          <h3>{text.howHard}</h3>
          <div class="pl-rpe" role="group" aria-label={text.howHard}>
            {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={rating === n}
                aria-label={`${n}: ${rpeText[n]}`}
                onClick={() => {
                  setRating(n);
                  sounds.tap();
                  // Saved at once, so the review above shows what this rating changes.
                  if (session) void updateSession(session.id, { rpe: n });
                }}
              >
                {n}
              </button>
            ))}
          </div>
          <p class="muted small" aria-live="polite">
            {rating ? rpeText[rating] : ''}
          </p>
        </section>
      )}

      <section class="stack-s">
        <h3>{text.pain}</h3>
        <div class="chips">
          {(
            [
              ['none', text.painNone],
              ['mild', text.painWrist],
              ['joint', text.painJoint],
            ] as const
          ).map(([value, label]) => (
            <button key={value} type="button" class="chip" aria-pressed={pain === value} onClick={() => setPain(value)}>
              {label}
            </button>
          ))}
        </div>
        {pain !== 'none' && <p class="warn small">{text.painAdvice}</p>}
      </section>

      <input
        class="input"
        placeholder={text.noteLabel}
        aria-label={text.noteLabel}
        maxLength={200}
        value={note}
        onInput={(e) => setNote(e.currentTarget.value)}
      />
      <p class="muted small">{text.recovery}</p>
      <Button variant="primary" block onClick={() => void done()}>
        {text.finish}
      </Button>
    </main>
  );
}

function Runner({ initial }: { initial: PlayerState }) {
  const [state, setState] = useState(initial);
  const [paused, setPaused] = useState(false);
  const [camera, setCamera] = useState(false);
  // Programs use the camera wherever it can help; whoever turned it on or off keeps that choice.
  const [auto, setAuto] = useState(() => recall('player-camera', !!program(initial.key)));
  const chooseAuto = (on: boolean) => {
    setAuto(on);
    keep('player-camera', on);
  };
  const [round, setRound] = useState(0);
  const latest = useRef(state);
  latest.current = state;
  const [guide, setGuide] = useState(false);
  const workStarted = useRef(Date.now());
  const completing = useRef(false);

  const step = state.steps[state.index]!;
  const next = state.steps[state.index + 1];
  const running = state.stage !== 'done';

  useEffect(() => {
    if (!running) return;
    busy.value = true;
    const release = keepScreenOn();
    setLeaveGuard(async () => {
      // No finished step yet: nothing to ask about.
      if (!Object.keys(latest.current.results).length) {
        await clearDraft('player');
        return true;
      }
      const ok = await confirmDialog({ title: text.quit, text: text.quitText, confirm: text.quitConfirm, cancel: text.quitDiscard });
      if (ok) await saveWorkout(latest.current);
      return ok;
    });
    return () => {
      busy.value = false;
      release();
      setLeaveGuard(undefined);
    };
  }, [running]);

  // Only when the player closes: the summary's own announcement must not be cut off.
  useEffect(() => () => stopSpeaking(), []);

  useEffect(() => {
    if (running) void saveDraft('player', state);
  }, [state]);

  useEffect(() => {
    if (state.stage !== 'work') return;
    workStarted.current = Date.now();
    speak(text.announce(exerciseName(step.exerciseId), stepDetail(step)), { interrupt: true });
  }, [state.stage, state.index, round]);

  const goTo = async (index: number, results = state.results) => {
    if (index >= state.steps.length) {
      const done = { ...state, results, stage: 'done' as const };
      await saveWorkout(done);
      if (!Object.keys(results).length) {
        setLeaveGuard(undefined);
        back('training');
        return;
      }
      setState(done);
    } else {
      setState({ ...state, results, index, stage: 'work' });
      setRound((r) => r + 1);
    }
  };

  async function complete(result: { reps?: number; seconds: number }, count?: CameraData) {
    // A double tap on "done" must not store the set twice.
    if (completing.current) return;
    completing.current = true;
    try {
      await record(result, count);
    } finally {
      completing.current = false;
    }
  }

  async function record(result: { reps?: number; seconds: number }, count?: CameraData) {
    unlockAudio();
    let setId: string | undefined;
    if (step.phase === 'main' && (result.reps || result.seconds > 3)) {
      const timed = !!step.seconds;
      const saved = await addSet({
        sessionId: state.sessionId,
        day: toDayKey(Date.now()),
        at: Date.now(),
        exerciseId: step.exerciseId,
        reps: timed ? undefined : result.reps,
        seconds: timed ? result.seconds : undefined,
        source: count?.source ?? 'player',
        planIndex: step.planIndex,
        weightKg: step.load?.kg,
        dumbbells: step.load?.count,
        isRecordAttempt: state.plan?.kind === 'test' ? true : undefined,
        validReps: count?.validReps,
        invalidReps: count?.invalidReps,
        quality: count?.quality,
        minElbowAngle: count?.minElbowAngle,
        bodyLineScore: count?.bodyLineScore,
        repTimes: count?.repTimes,
        cameraCount: count?.cameraCount,
      });
      setId = saved.id;
    }
    // Rep sets measure their own working time; timed steps carry it in the result.
    const seconds = step.seconds ? result.seconds : Math.min(300, Math.round((Date.now() - workStarted.current) / 1000));
    const results = { ...state.results, [state.index]: { setId, reps: result.reps, seconds } };
    if (!next) await goTo(state.index + 1, results);
    else if (step.restAfter > 0) {
      sounds.rest();
      speak(text.announceRest(step.restAfter), { interrupt: true });
      setState({ ...state, results, stage: 'rest' });
    } else await goTo(state.index + 1, results);
  }

  const repeat = async () => {
    const result = state.results[state.index];
    if (result?.setId) await remove('sets', result.setId);
    const results = { ...state.results };
    delete results[state.index];
    setState({ ...state, results, stage: 'work' });
    setRound((r) => r + 1);
  };

  const quit = async () => {
    const started = !!Object.keys(latest.current.results).length;
    if (started && !(await confirmDialog({ title: text.quit, text: text.quitText, confirm: text.quitConfirm, cancel: text.quitDiscard }))) return;
    setLeaveGuard(undefined);
    const current = latest.current;
    if (!Object.keys(current.results).length) {
      await clearDraft('player');
      back('training');
      return;
    }
    await saveWorkout(current);
    setState({ ...current, stage: 'done' });
  };

  const skipPhase = () => {
    const target = state.steps.findIndex((s, i) => i > state.index && s.phase !== step.phase);
    void goTo(target < 0 ? state.steps.length : target);
  };

  if (state.stage === 'done') return <Summary state={state} />;

  // Also true for the question that appears when swiping back.
  const halted = paused || dialogOpen();

  const takeCamera = () => {
    chooseAuto(true);
    setCamera(true);
  };
  const dropCamera = () => {
    chooseAuto(false);
    setCamera(false);
  };
  /** The camera did not work: off for this workout, but not forgotten. */
  const cameraFailed = () => {
    setAuto(false);
    setCamera(false);
  };
  const automatic = auto && state.stage === 'work' && step.phase === 'main' && withCamera(step);

  if (camera || automatic) {
    if (ALL_PUSHUPS.has(step.exerciseId)) {
      // "Satz 2 von 4": the position of this set among the sets of the same exercise.
      const sets = state.steps.filter((s) => s.exerciseId === step.exerciseId && s.phase === step.phase);
      return (
        <CameraCounter
          key={`${state.index}-${round}`}
          exerciseId={step.exerciseId}
          target={step.reps}
          sub={sets.length > 1 ? coach.setOf(sets.indexOf(step) + 1, sets.length) : undefined}
          workout
          onCancel={dropCamera}
          onFallback={cameraFailed}
          onDone={(count) => {
            setCamera(false);
            void complete({ reps: count.reps, seconds: 0 }, count);
          }}
        />
      );
    }
    const sides = !step.seconds && isPerSide(step.exerciseId) ? 2 : 1;
    const finished = (o: CameraOutcome) => {
      setCamera(false);
      const data: CameraData = { source: 'camera', quality: o.quality || undefined, bodyLineScore: o.formScore, repTimes: o.repTimes.length ? o.repTimes : undefined };
      if (step.seconds) return void complete({ seconds: Math.round(o.held ? o.holdSeconds : o.elapsedSeconds) }, data);
      const reps = storedReps(step.exerciseId, o.reps);
      void complete({ reps, seconds: 0 }, { ...data, validReps: reps, cameraCount: storedReps(step.exerciseId, Math.max(0, o.reps - o.manual)) });
    };
    return (
      <ExerciseCamera
        key={`${state.index}-${round}`}
        exerciseId={step.exerciseId}
        goal={step.seconds ? { seconds: step.seconds } : { reps: (step.reps ?? 10) * sides }}
        sub={
          <span>
            {step.side ? `${text.step(state.index + 1, state.steps.length)}, ${coach.sideHint[step.side]}` : text.step(state.index + 1, state.steps.length)}
            {step.load ? `, ${loadLabel(step.load)}` : ''}
          </span>
        }
        workout
        onDone={finished}
        onCancel={dropCamera}
        onFallback={cameraFailed}
      />
    );
  }

  const progress = (state.index + (state.stage === 'rest' ? 1 : 0)) / state.steps.length;
  const shown = state.stage === 'rest' && next ? next : step;

  return (
    <main class="fullscreen pl-main">
      <header class="page-head">
        <IconButton icon="close" label={common.close} onClick={() => void quit()} />
        <div class="grow pl-head">
          <p class="pl-title">{state.title}</p>
          <p class="pl-sub">
            {step.phase === 'warmup' ? text.warmup : step.phase === 'stretch' ? text.stretch : step.round ? text.round(step.round, step.rounds!) : text.step(state.index + 1, state.steps.length)}
          </p>
        </div>
        <IconButton icon={paused ? 'play' : 'pause'} label={paused ? text.resume : text.pause} pressed={paused} onClick={() => setPaused(!paused)} />
      </header>
      <div class="pl-progress" aria-hidden="true">
        <i style={{ transform: `scaleX(${progress})` }} />
      </div>

      {state.stage === 'ready' ? (
        <div class="fs-body pl-ready">
          <Countdown
            paused={halted}
            label={`${text.getReady}: ${exerciseName(step.exerciseId)}`}
            onDone={() => setState({ ...state, stage: 'work' })}
          />
          <Figure id={step.exerciseId} height={200} />
          <p class="muted small">
            {text.step(state.index + 1, state.steps.length)}, ~{estimateMinutes(state.steps.slice(state.index))} {common.min}
          </p>
        </div>
      ) : (
        <div class="fs-body pl-body" key={`${state.stage}-${state.index}-${round}`}>
          {state.stage === 'work' && (
            <>
              <div class="pl-figure">
                {/* A little smaller with a weight card below, so the buttons stay in reach. */}
                <Figure id={shown.exerciseId} height={step.load ? 130 : step.seconds ? 150 : 180} playing={!paused} />
              </div>
              <h2 class="center pl-name">
                {exerciseName(step.exerciseId)}
                {step.side ? ` (${step.side === 'left' ? text.left : text.right})` : ''}
              </h2>
              <p class="voice center pl-cue">{exerciseText[step.exerciseId].cues[round % exerciseText[step.exerciseId].cues.length]}</p>
              {step.load && <WeightLine step={step} onChange={(load) => setState({ ...state, steps: state.steps.map((s, i) => (i >= state.index && s.exerciseId === step.exerciseId ? { ...s, load } : s)) })} />}
              {step.seconds ? (
                <TimedStep step={step} paused={halted} onDone={(seconds) => void complete({ seconds })} onCamera={takeCamera} />
              ) : (
                <RepStep step={step} onDone={(reps) => void complete({ reps, seconds: 0 })} onCamera={takeCamera} />
              )}
            </>
          )}
          {state.stage === 'rest' && next && (
            <Rest
              seconds={step.restAfter}
              next={next}
              paused={halted}
              onDone={() => void goTo(state.index + 1)}
              onRepeat={state.results[state.index] ? () => void repeat() : undefined}
            >
              {state.steps.some((s, i) => i > state.index && s.phase === 'main' && withCamera(s)) && (
                <div class="pl-actions">
                  <Switch label={practiceText.cameraSwitch} checked={auto} onChange={chooseAuto} />
                </div>
              )}
            </Rest>
          )}
        </div>
      )}

      <footer class="pl-foot">
        <Button small variant="quiet" icon="skip" onClick={() => void goTo(state.index + 1)}>
          {text.skipStep}
        </Button>
        {step.phase === 'warmup' && (
          <Button small variant="quiet" onClick={skipPhase}>
            {text.skipWarmup}
          </Button>
        )}
        {step.phase === 'stretch' && (
          <Button small variant="quiet" onClick={skipPhase}>
            {text.skipStretch}
          </Button>
        )}
        <Button
          small
          variant="quiet"
          icon="info"
          onClick={() => {
            setPaused(true);
            setGuide(true);
          }}
        >
          {text.guide}
        </Button>
        <SpeechChip />
      </footer>
      {guide && (
        <Sheet
          title={exerciseName(shown.exerciseId)}
          onClose={() => {
            setGuide(false);
            setPaused(false);
          }}
        >
          <Figure id={shown.exerciseId} height={220} />
          <ul class="cues">
            {exerciseText[shown.exerciseId].cues.map((c) => (
              <li key={c}>
                <Icon name="check" size={20} class="good" />
                {c}
              </li>
            ))}
            {exerciseText[shown.exerciseId].mistakes.map((c) => (
              <li key={c}>
                <Icon name="close" size={20} class="muted" />
                {c}
              </li>
            ))}
          </ul>
        </Sheet>
      )}
    </main>
  );
}

export function PlayerPage() {
  const [state, setState] = useState<PlayerState | null | undefined>(null);
  const key = useMemo(() => `${route.value.params.get('w')}-${route.value.params.get('resume')}`, []);

  useEffect(() => {
    unlockAudio();
    unlockSpeech();
    void initialState().then(setState);
  }, [key]);

  if (state === null) return <div class="spinner" />;
  if (!state || !state.steps.length) {
    return (
      <main class="page center">
        <p class="muted">{text.nothing}</p>
        <Button href={href('training')}>{common.back}</Button>
      </main>
    );
  }
  return <Runner initial={state} key={state.sessionId} />;
}
