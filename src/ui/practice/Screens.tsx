/** The screens of a practice without camera: ready, tapping, timer, rest and result. */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { derived } from '../../data/store';
import { exercise } from '../../domain/exercises';
import type { HintKey } from '../../domain/exercise-track/spec';
import { noTrackerReason } from '../../domain/exercise-track/setup';
import type { PracticeMode } from '../../domain/exercise-track/specs';
import { coach, hintTip } from '../../i18n/coach.de';
import { common, player as playerText } from '../../i18n/de';
import { exerciseName } from '../../i18n/exercises.de';
import { clock } from '../../i18n/format';
import { practice as text } from '../../i18n/practice.de';
import { href } from '../../app/router';
import { sounds, unlockAudio } from '../../services/audio';
import { haptics } from '../../services/haptics';
import { speak, unlockSpeech } from '../../services/speech';
import { Button, CountUp, IconButton } from '../components/base';
import { confirmDialog, dialogOpen } from '../components/overlay';
import { Countdown } from '../components/Countdown';
import { TimerRing } from '../components/TimerRing';
import { Icon } from '../design/icons';
import { Figure, FigureThumb } from '../figure/Figure';
import { confetti } from '../fx/confetti';
import { burstAt } from '../fx/sparks';
import { isPerSide, isTimed, type UnitResult } from './plan';

/** Seconds that count down; stands still while paused or while a question is on screen. */
function useRemaining(seconds: number, paused: boolean, onDone: () => void, onSecond?: (left: number) => void) {
  const [left, setLeft] = useState(seconds);
  const ms = useRef(seconds * 1000);
  const callbacks = useRef({ onDone, onSecond });
  callbacks.current = { onDone, onSecond };
  const said = useRef(Math.ceil(seconds));
  const done = useRef(false);
  const halted = paused || dialogOpen();
  useEffect(() => {
    if (halted) return;
    let previous = performance.now();
    const timer = setInterval(() => {
      const now = performance.now();
      ms.current -= now - previous;
      previous = now;
      const value = Math.max(0, ms.current / 1000);
      setLeft(value);
      const whole = Math.ceil(value);
      if (whole !== said.current) {
        said.current = whole;
        callbacks.current.onSecond?.(whole);
      }
      if (value <= 0 && !done.current) {
        done.current = true;
        clearInterval(timer);
        callbacks.current.onDone();
      }
    }, 100);
    return () => clearInterval(timer);
  }, [halted]);
  const add = (extra: number) => {
    ms.current += extra * 1000;
    setLeft(ms.current / 1000);
  };
  return { left, add };
}

export function Header({ id, sub, onClose, action }: { id: string; sub?: ComponentChildren; onClose: () => void; action?: ComponentChildren }) {
  return (
    <header class="page-head">
      <IconButton icon="close" label={common.close} onClick={onClose} />
      <div class="grow center">
        <p class="px-name">{exerciseName(id)}</p>
        {sub && <div class="px-sub">{sub}</div>}
      </div>
      {action ?? <span class="px-spacer" />}
    </header>
  );
}

/** One thin dash per set: done ones are grey, the running one is white. */
export function Pips({ total, done }: { total: number; done: number }) {
  if (total < 2) return null;
  return (
    <div class="px-pips" aria-hidden="true">
      {Array.from({ length: total }, (_, i) => (
        <i key={i} class={i < done ? 'done' : i === done ? 'now' : undefined} />
      ))}
    </div>
  );
}

/* ---------- ready ---------- */

export function Ready({
  id,
  sets,
  amount,
  rest,
  mode,
  locked,
  onStart,
  onAdjust,
  onClose,
}: {
  id: string;
  sets: number;
  amount: number;
  rest: number;
  mode: PracticeMode;
  /** A sheet is open: the automatic start waits. */
  locked: boolean;
  onStart: () => void;
  onAdjust: () => void;
  onClose: () => void;
}) {
  const seconds = 5;
  const { left } = useRemaining(seconds, locked, onStart, (s) => {
    if (s > 0 && s <= 3) sounds.tick();
  });
  const timed = isTimed(id);
  const reason = noTrackerReason(id);
  const value = timed ? (amount >= 120 ? clock(amount) : String(amount)) : String(amount);
  const unit = timed ? (amount >= 120 ? 'min' : coach.secondsEach.split(' ')[0]!) : common.reps;
  return (
    <main class="fullscreen px-screen">
      <Header
        id={id}
        onClose={onClose}
        action={<IconButton icon="info" label={coach.technique} href={href('uebungen', { id })} />}
      />
      <div class="fs-body px-scroll">
        <div class="px-figure">
          <Figure id={id} height={250} controls={false} />
        </div>
        <button type="button" class="px-plan forged" onClick={onAdjust} aria-label={coach.adjust}>
          <span class="px-plan-big">
            {sets > 1 && (
              <>
                {sets}
                <i>×</i>
              </>
            )}
            {value}
          </span>
          <span class="px-plan-text">
            <b>
              {unit}
              {isPerSide(id) ? ` ${text.perSide}` : ''}
            </b>
            {sets > 1 && <small>{`${rest} ${common.sec} ${common.pause}`}</small>}
          </span>
          <span class="px-plan-edit">
            <Icon name="edit" size={18} />
            {coach.adjust}
          </span>
        </button>
        <p class="muted small">{mode === 'camera' && exercise(id)?.measure === 'seconds' ? coach.cameraHold : coach.modeAbout[mode]}</p>
        {reason && <p class="muted small voice">{coach.noTracker[reason]}</p>}
      </div>
      <div class="fs-actions">
        <button
          type="button"
          class="px-go"
          onClick={() => {
            unlockAudio();
            unlockSpeech();
            haptics.tap();
            onStart();
          }}
        >
          <i style={{ transform: `scaleX(${1 - left / seconds})` }} aria-hidden="true" />
          <Icon name={mode === 'pushup' || mode === 'camera' ? 'camera' : 'play'} size={24} />
          <span>{mode === 'pushup' || mode === 'camera' ? text.startCamera : text.startNowShort}</span>
        </button>
        <p class="tiny muted center">{locked ? '' : text.autoStart(Math.ceil(left))}</p>
      </div>
    </main>
  );
}

/* ---------- tapping ---------- */

export function TapSet({
  id,
  target,
  sub,
  pips,
  onDone,
  onClose,
}: {
  id: string;
  /** Repetitions of this set, both sides together. */
  target: number;
  sub: ComponentChildren;
  pips: ComponentChildren;
  onDone: (result: UnitResult) => void;
  onClose: () => void;
}) {
  const [count, setCount] = useState(0);
  const started = useRef(performance.now());
  const times = useRef<number[]>([]);

  const close = async () => {
    // Taps of an unfinished set would be lost.
    if (count && !(await confirmDialog({ title: coach.quit, text: coach.quitText, danger: true }))) return;
    onClose();
  };

  const tap = (event: { clientX: number; clientY: number }) => {
    const next = count + 1;
    setCount(next);
    times.current.push(Math.round(performance.now() - started.current));
    sounds.rep(next);
    haptics.rep();
    burstAt(event.clientX, event.clientY, 8);
    speak(String(next), { interrupt: true, rate: 1.3, priority: 'count' });
    if (next === target) {
      sounds.success();
      confetti({ count: 70, origin: 'center', durationMs: 1500 });
    }
  };

  const finish = () => {
    // Nothing tapped: the person counted in the head, so the planned number stands.
    const reps = count || target;
    onDone({
      reps,
      seconds: 0,
      activeSeconds: Math.min(300, Math.round((performance.now() - started.current) / 1000)),
      source: count ? 'tap' : 'manual',
      repTimes: count ? times.current : undefined,
    });
  };

  return (
    <main class="fullscreen px-screen">
      <Header id={id} sub={sub} onClose={() => void close()} />
      {pips}
      <div class="fs-body">
        <button
          type="button"
          class="px-tap"
          onPointerDown={tap}
          // Keyboard and screen reader presses arrive as a click without a pointer press (detail 0): count those too.
          onClick={(event) => {
            if (event.detail !== 0) return;
            const box = event.currentTarget.getBoundingClientRect();
            tap({ clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 });
          }}
          aria-label={coach.tapZone}
        >
          <span class="px-tap-count">
            <b key={count} class="pop">
              {count}
            </b>
            <span>{text.of(String(target))}</span>
          </span>
          <span class="muted">{coach.tapZone}</span>
          <span class="px-tap-fill" aria-hidden="true" style={{ transform: `scaleY(${Math.min(1, count / target)})` }} />
        </button>
      </div>
      <div class="fs-actions">
        <div class="row-s">
          <button
            type="button"
            class="px-round"
            aria-label={text.removeRepLabel}
            disabled={!count}
            onClick={() => {
              times.current.pop();
              setCount(count - 1);
            }}
          >
            <Icon name="minus" size={24} />
          </button>
          <Button variant="primary" class="grow" onClick={finish}>
            {text.tapDone}
          </Button>
        </div>
      </div>
    </main>
  );
}

/* ---------- timer ---------- */

export function TimerSet({
  id,
  seconds,
  sub,
  pips,
  onDone,
  onClose,
}: {
  id: string;
  seconds: number;
  sub: ComponentChildren;
  pips: ComponentChildren;
  onDone: (result: UnitResult) => void;
  onClose: () => void;
}) {
  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const finish = (done: number) => onDone({ reps: 0, seconds: done, activeSeconds: done, source: 'player' });
  const close = async () => {
    if (running && !(await confirmDialog({ title: coach.quit, text: coach.quitText, danger: true }))) return;
    onClose();
  };
  return (
    <main class="fullscreen px-screen">
      <Header id={id} sub={sub} onClose={() => void close()} />
      {pips}
      {!running ? (
        <div class="fs-body">
          <Countdown paused={dialogOpen()} label={playerText.getReady} onDone={() => setRunning(true)} />
          <div class="px-figure">
            <Figure id={id} height={220} controls={false} />
          </div>
        </div>
      ) : (
        <TimerRun id={id} seconds={seconds} paused={paused} onPause={() => setPaused(!paused)} onDone={finish} />
      )}
    </main>
  );
}

function TimerRun({ id, seconds, paused, onPause, onDone }: { id: string; seconds: number; paused: boolean; onPause: () => void; onDone: (seconds: number) => void }) {
  const { left } = useRemaining(
    seconds,
    paused,
    () => {
      sounds.success();
      haptics.success();
      onDone(seconds);
    },
    (s) => {
      if (s <= 3 && s > 0) {
        sounds.tick();
        speak(String(s), { interrupt: true, rate: 1.2, priority: 'count', context: 'countdown' });
      }
      if (seconds >= 30 && s === Math.round(seconds / 2)) speak(playerText.halfway, { priority: 'count' });
    },
  );
  return (
    <>
      <div class="fs-body">
        <div class="px-figure">
          <Figure id={id} height={200} controls={false} playing={!paused} />
        </div>
        <TimerRing ratio={left / seconds} label={clock(Math.ceil(left))}>
          <b class="px-ring-number">{clock(Math.ceil(left))}</b>
          <span class="muted">{coach.timeLeft}</span>
        </TimerRing>
      </div>
      <div class="fs-actions">
        <div class="row-s">
          <Button variant="ghost" class="grow" icon={paused ? 'play' : 'pause'} onClick={onPause}>
            {paused ? common.resume : common.pause}
          </Button>
          <Button variant="primary" class="grow" icon="check" onClick={() => onDone(Math.round(seconds - left))}>
            {common.done}
          </Button>
        </div>
      </div>
    </>
  );
}

/* ---------- rest ---------- */

export interface LastSet {
  set: number;
  result: UnitResult;
  /** The stored number and the way to correct it, when something was stored. */
  value?: number;
}

export function Rest({
  id,
  seconds,
  last,
  next,
  pips,
  paused,
  onCorrect,
  onDone,
  onAdjust,
  onClose,
}: {
  id: string;
  seconds: number;
  last: LastSet;
  /** "Satz 2 von 3, 12 Wiederholungen" */
  next: string;
  pips: ComponentChildren;
  paused: boolean;
  onCorrect: (value: number) => void;
  onDone: () => void;
  onAdjust: () => void;
  onClose: () => void;
}) {
  const [total, setTotal] = useState(seconds);
  const { left, add } = useRemaining(seconds, paused, onDone, (s) => {
    if (s <= 3 && s > 0) sounds.tick();
    if (s === 10 && seconds > 20) speak(coach.nextSet(last.set + 1));
  });
  const timed = isTimed(id);
  const tip = last.result.hints?.[0]?.hint;
  return (
    <main class="fullscreen px-screen">
      <Header id={id} onClose={onClose} action={<IconButton icon="edit" label={coach.adjust} onClick={onAdjust} />} />
      {pips}
      <div class="fs-body px-scroll">
        <TimerRing ratio={left / total} tone="steel" breathe label={`${coach.restTitle} ${clock(Math.ceil(left))}`}>
          <b class="px-ring-number">{Math.ceil(left)}</b>
          <span class="muted">{coach.restTitle}</span>
        </TimerRing>
        <section class="px-last panel" aria-label={text.lastSet(last.set)}>
          <p class="px-last-title">
            {last.value === undefined ? text.nothing : text.lastSet(last.set)}
          </p>
          {last.value !== undefined && (
            <div class="px-correct">
              <button type="button" class="px-round" aria-label={`${text.correct}: ${common.less}`} disabled={last.value <= 0} onClick={() => onCorrect(last.value! - 1)}>
                <Icon name="minus" size={20} />
              </button>
              <p>
                <b>{timed ? clock(last.value) : last.value}</b>
                <span>{timed ? (last.result.source === 'camera' ? coach.resultHold : text.totalTime) : isPerSide(id) ? `${common.reps} ${text.perSide}` : common.reps}</span>
              </p>
              <button type="button" class="px-round" aria-label={`${text.correct}: ${common.more}`} onClick={() => onCorrect(last.value! + 1)}>
                <Icon name="plus" size={20} />
              </button>
            </div>
          )}
          {last.value !== undefined && last.result.formScore !== undefined && (
            <p class="small">
              {text.form(last.result.formScore)}. {coach.formHint(last.result.formScore)}
            </p>
          )}
          {tip && <p class="small muted">{hintTip[tip]}</p>}
        </section>
        <div class="px-next">
          <FigureThumb id={id} size={52} />
          <p>{next}</p>
        </div>
      </div>
      <div class="fs-actions">
        <div class="row-s">
          <Button
            variant="ghost"
            class="grow"
            onClick={() => {
              add(15);
              setTotal((t) => t + 15);
            }}
          >
            {text.addTime}
          </Button>
          <Button variant="primary" class="grow" icon="skip" onClick={onDone}>
            {text.restSkip}
          </Button>
        </div>
      </div>
    </main>
  );
}

/* ---------- result ---------- */

export function Summary({
  id,
  values,
  results,
  startXp,
  bestBefore,
  onAgain,
  onDone,
}: {
  id: string;
  /** Stored number of every set: seconds or repetitions. */
  values: number[];
  results: UnitResult[];
  startXp: number;
  bestBefore: number;
  onAgain: () => void;
  onDone: () => void;
}) {
  const timed = isTimed(id);
  const total = values.reduce((a, b) => a + b, 0);
  const best = Math.max(0, ...values);
  const record = bestBefore > 0 && best > bestBefore;
  const gained = Math.max(0, derived.value.xp.total - startXp);
  const scored = results.filter((r) => r.formScore !== undefined);
  const form = scored.length ? Math.round(scored.reduce((a, r) => a + r.formScore!, 0) / scored.length) : undefined;
  const hints = new Map<HintKey, number>();
  for (const r of results) for (const h of r.hints ?? []) hints.set(h.hint, (hints.get(h.hint) ?? 0) + h.count);
  const tip = [...hints.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const camera = results.some((r) => r.source === 'camera');
  const top = Math.max(best, 1);

  useEffect(() => {
    if (!values.length) return;
    sounds.success();
    haptics.success();
    confetti({ count: record ? 160 : 90, durationMs: record ? 3000 : 2000 });
    speak(record ? coach.newRecord : coach.summaryTitle);
  }, []);

  const number = (v: number) => (timed ? clock(v) : String(v));

  return (
    <main class="fullscreen px-screen px-summary">
      <div class="fs-body px-scroll">
        <h1>{values.length ? coach.summaryTitle : coach.nothing}</h1>
        <p class="px-name muted">{exerciseName(id)}</p>
        {values.length > 0 && (
          <>
            <div class="px-total">
              <b>{timed ? clock(total) : <CountUp value={total} duration={900} />}</b>
              <span>
                {timed ? (camera ? text.totalHeld : text.totalTime) : isPerSide(id) ? `${common.reps} ${text.perSide}` : common.reps}
              </span>
            </div>
            {record && (
              <p class="px-record">
                <Icon name="trophy" size={24} />
                {text.newRecord}
              </p>
            )}
            <ul class="px-bars" aria-label={text.setsLabel}>
              {values.map((v, i) => (
                <li key={i}>
                  <b>{number(v)}</b>
                  <div>
                    <i style={{ height: `${Math.max(8, (v / top) * 100)}%` }} />
                  </div>
                  <span>{i + 1}</span>
                </li>
              ))}
            </ul>
            <div class="px-stats">
              {gained > 0 && (
                <p>
                  <b>
                    <CountUp value={gained} />
                  </b>
                  <span>{text.xpLabel}</span>
                </p>
              )}
              {form !== undefined && (
                <p>
                  <b>{form} %</b>
                  <span>{text.formLabel}</span>
                </p>
              )}
              <p>
                <b>{number(Math.max(best, bestBefore))}</b>
                <span>{text.recordLabel}</span>
              </p>
            </div>
            {(tip || camera) && (
              <section class="panel px-tip">
                <Icon name={tip ? 'info' : 'check'} size={22} class={tip ? 'accent' : 'good'} />
                <div>
                  <h3>{coach.tipTitle}</h3>
                  <p class="small">{tip ? hintTip[tip] : coach.cleanSet}</p>
                </div>
              </section>
            )}
            <p class="muted small">{text.stored(values.length)}</p>
          </>
        )}
      </div>
      <div class="fs-actions">
        <Button variant="primary" block onClick={onDone}>
          {common.done}
        </Button>
        <div class="row-s">
          <Button variant="ghost" class="grow" icon="repeat" onClick={onAgain}>
            {text.more}
          </Button>
          <Button variant="ghost" class="grow" icon="book" href={href('uebungen')}>
            {text.school}
          </Button>
        </div>
      </div>
    </main>
  );
}
