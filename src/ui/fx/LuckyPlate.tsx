/** A weight plate that spins like a wheel of fortune and hands out a bonus task. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { derived, profile } from '../../data/store';
import { addSet } from '../../data/repo';
import { toDayKey } from '../../domain/dates';
import { ALL_PUSHUPS, exercise } from '../../domain/exercises';
import { wheelAngle, wheelTasks, type WheelTask } from '../../domain/wheel';
import { common, wheel as text } from '../../i18n/de';
import { exerciseName } from '../../i18n/exercises.de';
import { href } from '../../app/router';
import { sounds, unlockAudio } from '../../services/audio';
import { haptics } from '../../services/haptics';
import { Button } from '../components/base';
import { Sheet, toast } from '../components/overlay';
import { confetti } from './confetti';

const SPIN_MS = 3600;

const reduced = () => document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches;

const amount = (task: WheelTask) => (task.seconds ? `${task.seconds} ${common.sec}` : `${task.reps}×`);

/** Point on a circle, 0 degrees is the top, clockwise. */
const point = (deg: number, radius: number) => {
  const rad = ((deg - 90) * Math.PI) / 180;
  return `${(100 + Math.cos(rad) * radius).toFixed(2)} ${(100 + Math.sin(rad) * radius).toFixed(2)}`;
};

export function LuckyPlate({ onClose }: { onClose: () => void }) {
  const tasks = wheelTasks(derived.value.max, profile.value.wristPain);
  const size = 360 / tasks.length;
  const disc = useRef<SVGGElement>(null);
  const angle = useRef(0);
  const frame = useRef(0);
  const [spinning, setSpinning] = useState(false);
  const [picked, setPicked] = useState<WheelTask>();
  const [logged, setLogged] = useState(false);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const paint = (deg: number) => disc.current?.setAttribute('transform', `rotate(${deg} 100 100)`);

  const spin = () => {
    unlockAudio();
    setPicked(undefined);
    setLogged(false);
    setSpinning(true);
    const index = Math.floor(Math.random() * tasks.length);
    const from = angle.current;
    const to = wheelAngle(from, index, tasks.length);
    const duration = reduced() ? 0 : SPIN_MS;
    const start = performance.now();
    let segment = Math.floor(from / size);

    const step = (now: number) => {
      const t = duration ? Math.min(1, (now - start) / duration) : 1;
      // Fast start, long slow end, like a heavy plate coming to rest.
      const eased = 1 - Math.pow(1 - t, 4);
      const current = from + (to - from) * eased;
      paint(current);
      const next = Math.floor(current / size);
      if (next !== segment && t < 1) {
        segment = next;
        sounds.tick();
        haptics.tap();
      }
      if (t < 1) {
        frame.current = requestAnimationFrame(step);
        return;
      }
      angle.current = to;
      setSpinning(false);
      setPicked(tasks[index]);
      sounds.success();
      haptics.success();
      confetti({ count: 60, origin: 'center', durationMs: 1400 });
    };
    frame.current = requestAnimationFrame(step);
  };

  const done = async () => {
    if (!picked || logged) return;
    setLogged(true);
    await addSet({
      day: toDayKey(Date.now()),
      at: Date.now(),
      exerciseId: picked.exerciseId,
      reps: picked.reps,
      seconds: picked.seconds,
      source: 'manual',
    });
    toast(text.logged(amount(picked), exerciseName(picked.exerciseId)));
  };

  return (
    <Sheet title={text.title} onClose={onClose}>
      <div class={`lucky${spinning ? ' spinning' : ''}${picked ? ' stopped' : ''}`}>
        <span class="lucky-pointer" aria-hidden="true" />
        <svg viewBox="0 0 200 200" aria-hidden="true">
          <circle cx="100" cy="100" r="98" class="lucky-rim" />
          <g ref={disc}>
            {tasks.map((task, i) => (
              <g key={i}>
                <path
                  class={`lucky-slice s${i % 2}`}
                  d={`M100 100 L${point(i * size, 90)} A90 90 0 0 1 ${point((i + 1) * size, 90)} Z`}
                />
                <text class="lucky-label" x="100" y="30" text-anchor="middle" transform={`rotate(${i * size + size / 2} 100 100)`}>
                  {amount(task)}
                </text>
                <text class="lucky-sub" x="100" y="45" text-anchor="middle" transform={`rotate(${i * size + size / 2} 100 100)`}>
                  {text.short[exercise(task.exerciseId)?.id ?? task.exerciseId] ?? exerciseName(task.exerciseId)}
                </text>
              </g>
            ))}
          </g>
          <circle cx="100" cy="100" r="26" class="lucky-hub" />
          <circle cx="100" cy="100" r="10" class="lucky-hole" />
        </svg>
      </div>

      <div class="lucky-result" aria-live="polite">
        {picked ? (
          <p class="lead center impact">
            <b>{amount(picked)}</b> {exerciseName(picked.exerciseId)}
          </p>
        ) : (
          <p class="muted center">{spinning ? text.spinning : text.intro}</p>
        )}
      </div>

      {picked && !logged && (
        <>
          <Button variant="primary" block icon="check" onClick={() => void done()}>
            {text.done}
          </Button>
          {ALL_PUSHUPS.has(picked.exerciseId) && (
            <Button block icon="camera" href={href('zaehler', { ex: picked.exerciseId })} onClick={onClose}>
              {text.count}
            </Button>
          )}
        </>
      )}
      <Button variant={picked && !logged ? 'quiet' : 'primary'} block icon="rotate" disabled={spinning} onClick={spin}>
        {picked ? text.again : text.spin}
      </Button>
    </Sheet>
  );
}
