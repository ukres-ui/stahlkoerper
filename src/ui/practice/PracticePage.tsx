/**
 * "Just do it" for one exercise (#/ueben?id=...): straight from the exercise school into the set,
 * with camera, tapping or the clock, rests in between and a result at the end.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { derived } from '../../data/store';
import { ALL_PUSHUPS, exercise } from '../../domain/exercises';
import type { PracticeMode } from '../../domain/exercise-track/specs';
import { coach } from '../../i18n/coach.de';
import { library } from '../../i18n/de';
import { practice as text } from '../../i18n/practice.de';
import { back, href, route, setLeaveGuard } from '../../app/router';
import { busy } from '../../app/state';
import { unlockAudio } from '../../services/audio';
import { stopSpeaking, unlockSpeech } from '../../services/speech';
import { keepScreenOn } from '../../services/wakelock';
import { Button, Empty } from '../components/base';
import { confirmDialog } from '../components/overlay';
import { CameraCounter } from '../counter/CameraCounter';
import type { CountResult } from '../counter/types';
import { Icon } from '../design/icons';
import { AdjustSheet } from './AdjustSheet';
import { ExerciseCamera, type CameraOutcome } from './ExerciseCamera';
import { Pips, Ready, Rest, Summary, TapSet, TimerSet } from './Screens';
import {
  amountText,
  createLog,
  isPerSide,
  isTimed,
  loadChoice,
  modeOf,
  personalBest,
  planText,
  storeChoice,
  storedReps,
  unitsOf,
  type Choice,
  type UnitResult,
} from './plan';
import '../design/practice.css';

export function PracticePage() {
  const id = route.value.params.get('id') ?? '';
  if (!exercise(id)) {
    return (
      <main class="fullscreen px-screen">
        <div class="fs-body">
          <Empty icon="search" title={library.empty} action={<Button href={href('uebungen')}>{coach.toSchool}</Button>} />
        </div>
      </main>
    );
  }
  return <Practice key={id} id={id} />;
}

type Phase = 'ready' | 'work' | 'rest' | 'summary';

interface Done {
  set: number;
  result: UnitResult;
  setId?: string;
  value?: number;
}

/** What the camera saw, in the form the log stores. */
function fromCamera(id: string, o: CameraOutcome): UnitResult {
  const timed = isTimed(id);
  // A held position counts its good seconds, an interval the time it ran.
  const seconds = !timed ? 0 : o.held ? o.holdSeconds : o.elapsedSeconds;
  return {
    reps: o.reps,
    seconds,
    activeSeconds: timed ? seconds : Math.min(300, o.elapsedSeconds),
    source: 'camera',
    quality: o.quality || undefined,
    formScore: o.formScore,
    bodyScore: o.formScore,
    manual: o.manual,
    repTimes: o.repTimes.length ? o.repTimes : undefined,
    hints: o.hints,
  };
}

function fromCounter(count: CountResult): UnitResult {
  const last = count.repTimes?.at(-1);
  return {
    reps: count.reps,
    seconds: 0,
    activeSeconds: Math.min(300, Math.round(last ? last / 1000 : count.reps * 3)),
    source: count.source,
    quality: count.quality,
    invalid: count.invalidReps,
    repTimes: count.repTimes,
    bodyScore: count.bodyLineScore,
    minElbow: count.minElbowAngle,
    manual: count.reps - (count.cameraCount ?? count.reps),
  };
}

function Practice({ id }: { id: string }) {
  const [choice, setChoice] = useState<Choice>();
  const [phase, setPhase] = useState<Phase>('ready');
  const [done, setDone] = useState<Done[]>([]);
  const [sheet, setSheet] = useState(false);
  /** Set when the camera could not be used or was switched off. */
  const [fallback, setFallback] = useState<PracticeMode>();
  const log = useRef(createLog(id));
  const startXp = useRef(derived.peek().xp.total);
  const bestBefore = useRef(personalBest(id));
  const saving = useRef(false);

  useEffect(() => {
    unlockAudio();
    unlockSpeech();
    void loadChoice(id).then((stored) => {
      setChoice(stored);
      // The camera check is its own "get ready", so it opens right away.
      if (modeOf(id, stored) === 'camera') setPhase('work');
    });
    const release = keepScreenOn();
    return () => {
      release();
      busy.value = false;
      setLeaveGuard(undefined);
      stopSpeaking();
    };
  }, []);

  const anySaved = done.some((d) => d.setId);

  useEffect(() => {
    busy.value = phase !== 'summary';
    setLeaveGuard(
      phase !== 'summary' && anySaved
        ? () => confirmDialog({ title: text.quitTitle, text: text.quitText, confirm: text.quitConfirm, cancel: text.quitStay })
        : undefined,
    );
  }, [phase, anySaved]);

  if (!choice) return <main class="fullscreen px-screen" />;

  const mode = fallback ?? modeOf(id, choice);
  const units = unitsOf(id, choice);
  const unit = units[Math.min(done.length, units.length - 1)]!;
  const timed = isTimed(id);
  const target = timed ? choice.amount : choice.amount * (isPerSide(id) ? 2 : 1);

  const change = (next: Choice) => {
    setChoice(next);
    storeChoice(id, next);
    // Picking a way of counting in the sheet also ends an earlier "without camera".
    if (next.mode !== choice.mode) setFallback(undefined);
  };

  const finishUnit = async (result: UnitResult) => {
    if (saving.current) return;
    saving.current = true;
    try {
      const setId = await log.current.save(result, units.length);
      const value = setId ? (timed ? Math.round(result.seconds) : storedReps(id, result.reps)) : undefined;
      const next = [...done, { set: unit.set, result, setId, value }];
      setDone(next);
      setPhase(next.length < units.length ? 'rest' : 'summary');
    } finally {
      saving.current = false;
    }
  };

  /** Close button: nothing stored yet leads back, otherwise to the result. */
  const leave = () => {
    setLeaveGuard(undefined);
    if (anySaved) setPhase('summary');
    else back('uebungen');
  };

  const sub = [units.length > 1 ? coach.setOf(unit.set, choice.sets) : '', unit.side ? text.side[unit.side] : ''].filter(Boolean).join(', ');
  const pips = <Pips total={units.length} done={done.length} />;

  let screen;
  if (phase === 'summary') {
    screen = (
      <Summary
        id={id}
        values={done.flatMap((d) => (d.value === undefined ? [] : [d.value]))}
        results={done.map((d) => d.result)}
        startXp={startXp.current}
        bestBefore={bestBefore.current}
        onAgain={() => {
          setChoice({ ...choice, sets: (done[done.length - 1]?.set ?? 0) + 1 });
          setPhase('work');
        }}
        onDone={() => back('uebungen')}
      />
    );
  } else if (phase === 'rest') {
    const last = done[done.length - 1]!;
    screen = (
      <Rest
        key={done.length}
        id={id}
        seconds={units[done.length - 1]?.rest ?? choice.rest}
        last={last}
        next={[coach.nextSet(unit.set), unit.side ? text.side[unit.side] : '', amountText(id, choice.amount)].filter(Boolean).join(', ')}
        pips={pips}
        onCorrect={(value) => {
          if (!last.setId) return;
          void log.current.correct(last.setId, value);
          setDone(done.map((d, i) => (i === done.length - 1 ? { ...d, value } : d)));
        }}
        paused={sheet}
        // The sheet may have removed the sets that were left.
        onDone={() => setPhase(done.length < units.length ? 'work' : 'summary')}
        onAdjust={() => setSheet(true)}
        onClose={leave}
      />
    );
  } else if (phase === 'ready') {
    screen = (
      <Ready
        id={id}
        sets={choice.sets}
        amount={choice.amount}
        rest={choice.rest}
        mode={mode}
        locked={sheet}
        onStart={() => setPhase('work')}
        onAdjust={() => setSheet(true)}
        onClose={leave}
      />
    );
  } else if (mode === 'pushup' && ALL_PUSHUPS.has(id)) {
    screen = (
      <CameraCounter
        key={done.length}
        exerciseId={id}
        target={target}
        sub={sub || undefined}
        workout
        onDone={(count) => void finishUnit(fromCounter(count))}
        onCancel={leave}
        onFallback={() => setFallback('tap')}
      />
    );
  } else if (mode === 'camera') {
    screen = (
      <ExerciseCamera
        key={done.length}
        exerciseId={id}
        goal={timed ? { seconds: target } : { reps: target }}
        sub={
          <>
            {sub && <span>{sub}</span>}
            {pips}
          </>
        }
        locked={sheet}
        plan={
          <button type="button" class="px-planline" onClick={() => setSheet(true)}>
            <b>{planText(id, choice)}</b>
            <span>
              <Icon name="edit" size={16} />
              {coach.adjust}
            </span>
          </button>
        }
        onDone={(outcome) => void finishUnit(fromCamera(id, outcome))}
        onCancel={leave}
        onFallback={() => setFallback(timed ? 'timer' : 'tap')}
      />
    );
  } else if (mode === 'timer') {
    screen = <TimerSet key={done.length} id={id} seconds={target} sub={sub} pips={pips} onDone={(r) => void finishUnit(r)} onClose={leave} />;
  } else {
    screen = <TapSet key={done.length} id={id} target={target} sub={sub} pips={pips} onDone={(r) => void finishUnit(r)} onClose={leave} />;
  }

  return (
    <>
      {screen}
      {sheet && <AdjustSheet id={id} choice={choice} onChange={change} onClose={() => setSheet(false)} />}
    </>
  );
}
