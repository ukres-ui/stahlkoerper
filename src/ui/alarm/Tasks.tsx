/** The three ways to quiet the alarm: push-ups, squats and, if the camera cannot help, arithmetic. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { mathTask } from '../../domain/alarm';
import type { Rep } from '../../domain/rep-counter';
import { alarmText as text } from '../../i18n/alarm.de';
import { sounds, unlockAudio } from '../../services/audio';
import { haptics } from '../../services/haptics';
import { Button } from '../components/base';
import { CameraCounter } from '../counter/CameraCounter';
import { Icon } from '../design/icons';
import { ExerciseCamera, type CameraOutcome } from '../practice/ExerciseCamera';
import '../design/arena-fight.css';
import { useWakeLock } from './device';
import { setQuiet } from './sound';

/** Keeps the alarm low while something happens; after `ms` without progress it gets loud again. */
function useHush(progress: unknown, ms: number): boolean {
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    setIdle(false);
    setQuiet(true);
    const timer = setTimeout(() => {
      setIdle(true);
      setQuiet(false);
    }, ms);
    return () => clearTimeout(timer);
  }, [progress, ms]);
  useEffect(() => () => setQuiet(false), []);
  return idle;
}

export function PushupTask({
  goal,
  done,
  onRep,
  onLeave,
  onGiveUp,
}: {
  goal: number;
  done: number;
  onRep: (rep: Rep) => void;
  onLeave: (cameraFailed: boolean) => void;
  /** The camera never saw a repetition. */
  onGiveUp: () => void;
}) {
  const [startAt, setStartAt] = useState<number>();
  const [ready, setReady] = useState(false);
  const [hopeless, setHopeless] = useState(false);
  const idle = useHush(`${ready}${done}`, ready ? 12_000 : 30_000);
  const left = goal - done;

  useEffect(() => {
    if (done > 0) return setHopeless(false);
    const timer = setTimeout(() => setHopeless(true), 40_000);
    return () => clearTimeout(timer);
  }, [done]);

  return (
    <CameraCounter
      exerciseId="pushup_std"
      onDone={() => undefined}
      onCancel={() => onLeave(false)}
      onFallback={() => undefined}
      arena={{
        startAt,
        readyLabel: text.camReady,
        failureNote: text.camFailure,
        stalledText: text.camStalled,
        onReady: () => {
          setReady(true);
          setStartAt((at) => at ?? performance.now() + 900);
        },
        onRep,
        // The counter's own error screen is the only sign that the camera did not work at all.
        onExit: () => onLeave(!!document.querySelector('.arena-cam-failed')),
        overlay: (
          <div class="al-cam">
            <div class="al-cam-head">
              <p>{idle && ready && left > 0 ? text.camNudge : ready && !done ? text.camGo : text.camGoal(Math.max(0, left))}</p>
              {hopeless && (
                <button type="button" onClick={onGiveUp}>
                  {text.camGiveUp}
                </button>
              )}
            </div>
            {ready && (
              <div class="al-rise" style={{ '--rise': Math.min(1, done / goal) }}>
                <i class="al-rise-glow" />
                <div class="al-rise-sun">
                  <b key={done} aria-live="assertive">
                    {done}
                  </b>
                  <span>{text.camOf(goal)}</span>
                </div>
                <i class="al-rise-ground" />
              </div>
            )}
          </div>
        ),
      }}
    />
  );
}

export function SquatTask({ left, onSet, onLeave }: { left: number; onSet: (outcome: CameraOutcome) => void; onLeave: (cameraFailed: boolean) => void }) {
  useHush(0, 90_000);
  return (
    <ExerciseCamera
      exerciseId="squat"
      goal={{ reps: left }}
      sub={text.title}
      workout
      onDone={onSet}
      onCancel={() => onLeave(false)}
      // "Without camera" in the setup is a choice, on the error screen it means the camera does not work.
      onFallback={() => onLeave(!document.querySelector('.xcam'))}
    />
  );
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

export function MathChallenge({ goal, solved, onSolved, onBack }: { goal: number; solved: number; onSolved: () => void; onBack: () => void }) {
  useWakeLock(true);
  const [task, setTask] = useState(() => mathTask(Math.random));
  const [input, setInput] = useState('');
  const [wrong, setWrong] = useState(0);
  useHush(`${solved}${input}`, 15_000);
  const locked = useRef(false);

  const press = (key: string) => {
    unlockAudio();
    haptics.tap();
    setInput((v) => (v + key).slice(0, 3));
  };
  const submit = () => {
    if (!input || locked.current) return;
    if (Number(input) === task.answer) {
      sounds.rep(solved + 1);
      // The last one ends the screen; a second tap must not count twice.
      locked.current = solved + 1 >= goal;
      onSolved();
    } else {
      sounds.invalid();
      haptics.warning();
      setWrong((n) => n + 1);
    }
    setInput('');
    setTask(mathTask(Math.random));
  };

  return (
    <main class="fullscreen al-math">
      <header class="al-math-head">
        <Button variant="quiet" small icon="left" onClick={onBack}>
          {text.backToRing}
        </Button>
        <h1>{text.mathTitle}</h1>
        <p class="muted">{text.mathProgress(solved, goal)}</p>
        <div class="al-math-dots" aria-hidden="true">
          {Array.from({ length: goal }, (_, i) => (
            <i key={i} class={i < solved ? 'on' : undefined} />
          ))}
        </div>
      </header>
      <div key={wrong} class={`al-math-task${wrong ? ' shake' : ''}`}>
        <p class="al-math-question">{task.question}</p>
        <output class="al-math-input" aria-live="polite">
          {input || '?'}
        </output>
        <p class="al-math-wrong" role="alert">
          {wrong && !input ? text.mathWrong : ''}
        </p>
      </div>
      <div class="al-keys">
        {KEYS.map((k) => (
          <button key={k} type="button" onClick={() => press(k)}>
            {k}
          </button>
        ))}
        <button type="button" aria-label={text.mathDelete} onClick={() => setInput((v) => v.slice(0, -1))}>
          <Icon name="left" size={28} />
        </button>
        <button type="button" onClick={() => press('0')}>
          0
        </button>
        <button type="button" class="ok" disabled={!input} onClick={submit}>
          {text.mathOk}
        </button>
      </div>
    </main>
  );
}
