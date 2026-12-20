/** Interval timers and learn-to-run sessions with voice cues (chapter 7.4 and 7.5). */
import { useEffect, useRef, useState } from 'preact/hooks';
import { appData, presets, profile } from '../../data/store';
import { remove, saveCardio, savePlan, savePreset, clearDraft, getDraft, saveDraft } from '../../data/repo';
import { toDayKey } from '../../domain/dates';
import { cardioKcal, DEFAULT_WEIGHT_KG } from '../../domain/energy';
import {
  LEARN_RUN_SESSIONS,
  LEARN_RUN_WEEKS,
  learnRun,
  positionAt,
  PRESETS,
  pyramidTimer,
  simpleTimer,
  totalSeconds,
  type Segment,
  type SimpleTimer,
  type TimerPlan,
} from '../../domain/intervals';
import { cardio, common, timer as text } from '../../i18n/de';
import { cardioUi } from '../../i18n/cardio.de';
import { clock, duration } from '../../i18n/format';
import { back, route, setLeaveGuard } from '../../app/router';
import { busy } from '../../app/state';
import { sounds, unlockAudio } from '../../services/audio';
import { haptics } from '../../services/haptics';
import { speak, unlockSpeech } from '../../services/speech';
import { keepScreenOn } from '../../services/wakelock';
import { Button, IconButton, Stepper, TextInput } from '../components/base';
import { confirmDialog, toast, undoToast } from '../components/overlay';
import { Countdown } from '../components/Countdown';
import { TimerRing } from '../components/TimerRing';
import { confetti } from '../fx/confetti';
import { Icon } from '../design/icons';
import { RunPath } from '../cardio/RunPath';
import '../design/timer.css';

interface Choice {
  title: string;
  plan: TimerPlan;
  /** One line that says what happens in this timer. */
  info?: string;
  /** Set for sessions of the learn-to-run program. */
  program?: { week: number; session: number };
}

/** A running timer, kept so it survives the app being closed by the phone. */
interface TimerDraft {
  choice: Choice;
  startedAtWall: number;
  started: number;
  pausedAt: number;
  pausedTotal: number;
  skipped: number;
}

/** Position in the plan of a stored timer in seconds. */
const draftSeconds = (d: TimerDraft) => ((d.pausedAt || Date.now()) - d.started - d.pausedTotal) / 1000 + d.skipped;

type PresetId = keyof typeof PRESETS;

const PRESET_ACTIVITY: Record<PresetId, [Segment['activity'], Segment['activity']]> = {
  tabata: ['go', 'rest'],
  hiit4020: ['go', 'rest'],
  rope6030: ['rope', 'rest'],
  beginner: ['run', 'walk'],
};

function learnChoice(): Choice {
  const plan = appData.value.plan;
  const week = Math.min(LEARN_RUN_WEEKS, Math.max(1, plan.runWeek));
  const session = Math.min(LEARN_RUN_SESSIONS, plan.runSessionsDone + 1);
  return { title: cardio.learnSub(week, session), plan: learnRun(week), program: { week, session } };
}

/** Small preview of the segments as bars. */
function Shape({ plan }: { plan: TimerPlan }) {
  const total = totalSeconds(plan);
  return (
    <span class="tm-shape" aria-hidden="true">
      {plan.segments.map((s, i) => (
        <i key={i} class={s.kind} style={{ flexGrow: s.seconds / total }} />
      ))}
    </span>
  );
}

function Editor({ value, onChange }: { value: SimpleTimer; onChange: (v: SimpleTimer) => void }) {
  const rows: [keyof SimpleTimer, string, number, number, number][] = [
    ['warmupSec', text.warmupSec, 0, 900, 30],
    ['workSec', text.workSec, 5, 900, 5],
    ['restSec', text.restSec, 0, 600, 5],
    ['rounds', text.rounds, 1, 50, 1],
    ['cooldownSec', text.cooldownSec, 0, 900, 30],
  ];
  return (
    <div class="stack-s">
      {rows.map(([key, label, min, max, step]) => (
        <div key={key} class="row between">
          <span>
            {label}
            {key !== 'rounds' && <small class="muted"> {clock(value[key])}</small>}
          </span>
          <Stepper value={value[key]} min={min} max={max} step={step} label={label} onChange={(v) => onChange({ ...value, [key]: v })} />
        </div>
      ))}
    </div>
  );
}

function Picker({ onStart }: { onStart: (choice: Choice) => void }) {
  const [custom, setCustom] = useState<SimpleTimer>({ warmupSec: 60, workSec: 30, restSec: 30, rounds: 10, cooldownSec: 60 });
  const [name, setName] = useState('');
  const [open, setOpen] = useState(false);

  const rounds = (t: SimpleTimer) => cardioUi.timerRounds(t.rounds, t.workSec, t.restSec);
  const builtIn: Choice[] = [
    ...(Object.keys(PRESETS) as PresetId[]).map((id) => ({
      title: cardio.presets[id],
      info: id === 'beginner' ? cardioUi.timerBeginner(PRESETS[id].rounds) : rounds(PRESETS[id]),
      plan: simpleTimer(id, PRESETS[id], ...PRESET_ACTIVITY[id]),
    })),
    { title: cardio.presets.pyramid, info: cardioUi.timerPyramid, plan: pyramidTimer() },
  ];
  const samePreset = presets.value.find((p) => (Object.keys(custom) as (keyof SimpleTimer)[]).every((k) => p[k] === custom[k]));
  const own: (Choice & { id: string })[] = presets.value.map((p) => ({ id: p.id, title: p.name, info: rounds(p), plan: simpleTimer(p.id, p) }));
  const customPlan = simpleTimer('custom', custom);

  const card = (choice: Choice) => (
    <button type="button" class="tm-card" onClick={() => onStart(choice)}>
      <span class="tm-card-head">
        <span class="grow">
          <b>{choice.title}</b>
          <span class="small muted">{choice.info}</span>
        </span>
        <span class="tm-card-time num">{duration(totalSeconds(choice.plan))}</span>
      </span>
      <Shape plan={choice.plan} />
    </button>
  );

  return (
    <main class="page enter">
      <header class="page-head">
        <IconButton icon="left" label={common.back} onClick={() => back('ausdauer')} />
        <h1>{cardio.timers}</h1>
      </header>
      <p class="voice tm-lead">{cardioUi.timerPick}</p>
      <div class="tm-list">
        {builtIn.map((c) => (
          <div key={c.plan.id}>{card(c)}</div>
        ))}
      </div>
      {own.length > 0 && <h2>{text.yourPresets}</h2>}
      {own.map((c) => (
        <div key={c.id} class="row">
          <div class="grow">{card(c)}</div>
          <IconButton icon="trash" label={common.delete} onClick={async () => undoToast(common.deleted, await remove('presets', c.id))} />
        </div>
      ))}
      <div class="panel stack">
        <button type="button" class="row between tm-disclosure" aria-expanded={open} onClick={() => setOpen(!open)}>
          <h3>{cardio.presets.custom}</h3>
          <Icon name={open ? 'up' : 'down'} />
        </button>
        {open && (
          <>
            <Editor value={custom} onChange={setCustom} />
            <Shape plan={customPlan} />
            <Button variant="primary" block onClick={() => onStart({ title: name || cardio.presets.custom, plan: customPlan })}>
              {common.start} ({duration(totalSeconds(customPlan))})
            </Button>
            {samePreset ? (
              <p class="tm-saved small muted">
                <Icon name="check" size={16} /> {text.presetSaved(samePreset.name)}
              </p>
            ) : (
            <div class="row">
              <div class="grow">
                <TextInput value={name} onCommit={setName} placeholder={text.presetName} label={text.presetName} />
              </div>
              <Button
                small
                variant="ghost"
                onClick={async () => {
                  await savePreset({ name: name.trim() || cardio.presets.custom, ...custom });
                  setName('');
                  toast(common.saved);
                }}
              >
                {text.savePreset}
              </Button>
            </div>
            )}
          </>
        )}
      </div>
    </main>
  );
}

function Runner({ choice, resume, onExit }: { choice: Choice; resume?: TimerDraft; onExit: () => void }) {
  const [stage, setStage] = useState<'countdown' | 'running' | 'done'>(resume ? 'running' : 'countdown');
  const [paused, setPaused] = useState(!!resume?.pausedAt);
  const [, setTick] = useState(0);
  const started = useRef(resume?.started ?? 0);
  const pausedAt = useRef(resume?.pausedAt ?? 0);
  const pausedTotal = useRef(resume?.pausedTotal ?? 0);
  const skipped = useRef(resume?.skipped ?? 0);
  const spent = useRef(0);
  const lastIndex = useRef(-1);
  const lastBeep = useRef('');
  const startedAtWall = useRef(resume?.startedAtWall ?? Date.now());
  const saved = useRef(false);
  /** The save at the end did not work (full phone): the result screen must not claim it was stored. */
  const [saveFailed, setSaveFailed] = useState(false);
  const confirmQuitRef = useRef<() => Promise<boolean>>(async () => true);

  const real = () => (started.current ? ((pausedAt.current || Date.now()) - started.current - pausedTotal.current) / 1000 : 0);
  /** Training time so far, never longer than the plan (the phone may have slept for hours). */
  const trained = () => Math.max(0, Math.min(real(), totalSeconds(choice.plan) - skipped.current));
  const position = positionAt(choice.plan, real() + skipped.current);
  const segment = choice.plan.segments[position.index]!;
  const following = choice.plan.segments[position.index + 1];

  useEffect(() => {
    busy.value = true;
    const release = keepScreenOn();
    return () => {
      busy.value = false;
      release();
      setLeaveGuard(undefined);
    };
  }, []);

  useEffect(() => {
    if (stage === 'done') {
      setLeaveGuard(undefined);
      return;
    }
    setLeaveGuard(() => confirmQuitRef.current());
  }, [stage]);

  useEffect(() => {
    if (stage !== 'running') return;
    const timer = setInterval(() => setTick((t) => t + 1), 200);
    return () => clearInterval(timer);
  }, [stage]);

  // Announce every new segment and count down its last three seconds.
  useEffect(() => {
    if (stage !== 'running') return;
    if (position.done) {
      spent.current = trained();
      setStage('done');
      // Saved right away: closing the app on the result screen must not lose the session.
      void save(true);
      sounds.success();
      haptics.record();
      speak(text.done);
      confetti({ count: 90 });
      return;
    }
    if (position.index !== lastIndex.current) {
      lastIndex.current = position.index;
      if (segment.kind === 'work') sounds.go();
      else sounds.rest();
      haptics.success();
      speak(text.announce(text.activity[segment.activity], segment.seconds));
      return;
    }
    const left = Math.ceil(position.left);
    const key = `${position.index}:${left}`;
    if (left <= 3 && left > 0 && key !== lastBeep.current && !paused) {
      lastBeep.current = key;
      sounds.tick();
      haptics.tap();
    }
  });

  const persist = () => {
    if (!started.current || saved.current) return;
    const draft: TimerDraft = {
      choice,
      startedAtWall: startedAtWall.current,
      started: started.current,
      pausedAt: pausedAt.current,
      pausedTotal: pausedTotal.current,
      skipped: skipped.current,
    };
    void saveDraft('timer', draft);
  };

  const hold = () => {
    pausedAt.current ||= Date.now();
    setPaused(true);
    persist();
  };

  const proceed = () => {
    if (pausedAt.current) pausedTotal.current += Date.now() - pausedAt.current;
    pausedAt.current = 0;
    setPaused(false);
    persist();
  };

  const save = async (completed: boolean) => {
    if (saved.current) return;
    saved.current = true;
    const seconds = Math.round(spent.current || trained());
    const kind = choice.program ? 'run' : 'interval';
    try {
      await saveCardio({
        day: toDayKey(startedAtWall.current),
        startedAt: startedAtWall.current,
        endedAt: Date.now(),
        kind,
        title: choice.title,
        movingSeconds: seconds,
        kcal: cardioKcal('interval', seconds, undefined, profile.value.weightKg ?? DEFAULT_WEIGHT_KG),
        source: 'timer',
        program: choice.program ? { id: 'learn-run', ...choice.program } : undefined,
      });
    } catch {
      // The draft stays, so the next visit still offers this session. Only a stored session may clear it.
      saved.current = false;
      setSaveFailed(true);
      toast(common.shareFailed);
      return;
    }
    setSaveFailed(false);
    await clearDraft('timer');
    // A finished program session moves the pointer on.
    if (choice.program && completed) {
      const { week, session } = choice.program;
      await savePlan(
        session >= LEARN_RUN_SESSIONS
          ? { runWeek: week + 1, runSessionsDone: 0 }
          : { runWeek: week, runSessionsDone: session },
      );
    }
    toast(common.saved);
  };

  /** Asks before leaving and offers to keep a longer session. */
  const confirmQuit = async () => {
    // The clock stands still while the question is open.
    const wasPaused = pausedAt.current > 0;
    const counting = started.current > 0;
    if (counting) hold();
    if (!(await confirmDialog({ title: text.quit, danger: true }))) {
      if (counting && !wasPaused) proceed();
      return false;
    }
    spent.current = trained();
    if (spent.current >= 120 && (await confirmDialog({ title: text.quitKeep, confirm: common.save, cancel: common.no }))) {
      await save(false);
      // Wanted but not stored (full phone): stay, so the session is not thrown away.
      if (!saved.current) {
        if (counting && !wasPaused) proceed();
        return false;
      }
    }
    await clearDraft('timer');
    return true;
  };
  confirmQuitRef.current = confirmQuit;

  /** The result screen's button: a save that failed is tried once more before the screen is left. */
  const leaveDone = async () => {
    if (!saved.current) {
      await save(true);
      if (!saved.current) return;
    }
    onExit();
  };

  const quit = async () => {
    if (!(await confirmQuit())) return;
    setLeaveGuard(undefined);
    onExit();
  };

  if (stage === 'countdown') {
    return (
      <main class="fullscreen">
        <div class="fs-body center-body">
          <Countdown
            label={choice.title}
            onDone={() => {
              started.current = Date.now();
              startedAtWall.current = Date.now();
              persist();
              setStage('running');
            }}
          />
        </div>
      </main>
    );
  }

  if (stage === 'done') {
    return (
      <main class="page enter center tm-done">
        <Icon name="trophy" size={32} class="muted" />
        <h1>{text.done}</h1>
        <p class="muted">{choice.title}</p>
        <div class="tm-total">
          <b class="zk-bignum display">{clock(spent.current)}</b>
          <span class="zk-caption">{text.total}</span>
        </div>
        <p class="voice">{cardioUi.timerDoneSub}</p>
        {saveFailed ? (
          <p class="small bad" role="alert">
            {common.shareFailed}
          </p>
        ) : (
          <p class="small muted">{text.savedNote}</p>
        )}
        <Button variant="primary" block onClick={() => void leaveDone()}>
          {saveFailed ? common.retry : common.done}
        </Button>
      </main>
    );
  }

  const total = totalSeconds(choice.plan);
  return (
    <main class={`fullscreen tm-run ${segment.kind}`}>
      <header class="page-head">
        <IconButton icon="left" label={common.close} onClick={() => void quit()} />
        <p class="tm-title grow">{choice.title}</p>
        <span class="tm-spacer" />
      </header>
      <div class="fs-body center-body">
        <h2 key={position.index} class="tm-phase display">
          {segment.kind === 'work' || segment.kind === 'rest' ? text.activity[segment.activity] : text[segment.kind]}
        </h2>
        <TimerRing
          ratio={position.left / segment.seconds}
          tone={segment.kind === 'work' ? 'accent' : segment.kind === 'rest' ? 'good' : 'steel'}
          breathe={segment.kind === 'rest'}
          label={clock(Math.ceil(position.left))}
        >
          <b class="timer-number">{clock(Math.ceil(position.left))}</b>
          {segment.round && <span class="muted">{text.round(segment.round, segment.rounds!)}</span>}
        </TimerRing>
        {segment.round && (
          <div class="tm-pips" aria-hidden="true">
            {Array.from({ length: segment.rounds! }, (_, i) => (
              <i key={i} class={i + 1 < segment.round! || (i + 1 === segment.round && segment.kind === 'rest') ? 'done' : i + 1 === segment.round ? 'on' : ''} />
            ))}
          </div>
        )}
        {following && <p class="tm-next voice">{text.next(`${text.activity[following.activity]} ${clock(following.seconds)}`)}</p>}
        <div class="tm-progress">
          <Shape plan={choice.plan} />
          <i style={{ transform: `scaleX(${1 - position.elapsed / total})` }} />
        </div>
        <p class="small muted num">
          {text.total} {clock(position.elapsed)} / {clock(total)}
        </p>
      </div>
      <footer class="fs-actions row">
        <Button class="grow" variant="primary" icon={paused ? 'play' : 'pause'} onClick={paused ? proceed : hold}>
          {paused ? common.resume : common.pause}
        </Button>
        <IconButton
          icon="skip"
          label={common.skip}
          filled
          onClick={() => {
            skipped.current += position.left;
            persist();
            setTick((t) => t + 1);
          }}
        />
      </footer>
    </main>
  );
}

export function TimerPage() {
  const learn = route.value.params.get('learn') === '1';
  const [choice, setChoice] = useState<Choice | undefined>(() => (learn ? learnChoice() : undefined));
  const [ready, setReady] = useState(false);
  const [resume, setResume] = useState<TimerDraft>();

  useEffect(() => {
    void getDraft<TimerDraft>('timer').then(async (draft) => {
      if (!draft) return;
      const running = draftSeconds(draft) < totalSeconds(draft.choice.plan);
      // The plan has run out while the app was closed: only the user knows whether it was done.
      const done = running ? false : await confirmDialog({ title: text.resumeDone(draft.choice.title), confirm: common.save, cancel: common.no });
      if (!running && !done) return clearDraft('timer');
      setResume(draft);
      setChoice(draft.choice);
      setReady(true);
    });
  }, []);

  const exit = () => {
    busy.value = false;
    setLeaveGuard(undefined);
    setResume(undefined);
    if (learn) back('ausdauer');
    else {
      setChoice(undefined);
      setReady(false);
    }
  };

  if (!choice) {
    return (
      <Picker
        onStart={(c) => {
          unlockAudio();
          unlockSpeech();
          setChoice(c);
          setReady(true);
        }}
      />
    );
  }

  // A learn-to-run session needs one tap first so the phone allows sound and speech.
  if (!ready) {
    return (
      <main class="page enter center">
        <header class="page-head">
          <IconButton icon="left" label={common.back} onClick={() => back('ausdauer')} />
          <h1>{cardio.learn}</h1>
        </header>
        <p class="voice tm-lead">{choice.title}</p>
        {choice.program && <RunPath week={choice.program.week} sessionsDone={choice.program.session - 1} />}
        <Shape plan={choice.plan} />
        <p class="muted">{duration(totalSeconds(choice.plan))}</p>
        <p class="small">{cardio.learnAbout}</p>
        <Button
          variant="primary"
          block
          icon="play"
          onClick={() => {
            unlockAudio();
            unlockSpeech();
            setReady(true);
          }}
        >
          {cardio.learnStart}
        </Button>
      </main>
    );
  }

  return <Runner choice={choice} resume={resume} onExit={exit} />;
}
