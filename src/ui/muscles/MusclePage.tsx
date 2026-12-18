/** Muscle map (#/muskeln): the 3D figure in warm colours, cold blue to hot red, by what the last 7 days of training did. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { appData, derived, profile } from '../../data/store';
import { EXERCISES, isAvailable, type ExerciseId, type Muscle } from '../../domain/exercises';
import { exerciseName, muscleName } from '../../i18n/exercises.de';
import { muscleText as text } from '../../i18n/muscles.de';
import { muskelnV3 as v3 } from '../../i18n/muskeln.v3.de';
import { href } from '../../app/router';
import { unlockAudio } from '../../services/audio';
import { haptics } from '../../services/haptics';
import { unlockSpeech } from '../../services/speech';
import { Button, Page } from '../components/base';
import { FigureThumb } from '../figure/Figure';
import '../figure/figure.css';
import { cardioMinutes, heatOf, MAPPED, muscleLoad, type Heat, type MuscleLoad } from './load';
import type { MuscleView } from './muscleScene';
import { WeakSpots } from './WeakSpots';
import { weakSpots } from './weak';
import '../design/muscles.css';

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const nameOf = (m: Muscle) => capital(muscleName[m]);
/** CSS class that sets `--mm` to the warm colour of a heat step ("mh-n": never trained, a calm grey). */
const heatClass = (heat: Heat) => (heat === -1 ? 'mh-n' : `mh-${heat}`);
const heatName = (heat: Heat) => (heat === -1 ? v3.never : v3.heat[heat]);

/** Muscles that sit on the back or the side: the figure turns so they can be seen. */
const FACING: Partial<Record<Muscle, number>> = {
  back: Math.PI,
  lowerback: Math.PI,
  glutes: Math.PI,
  hamstrings: Math.PI,
  calves: Math.PI,
  triceps: Math.PI - 0.75,
  obliques: 0.9,
  shoulders: 0.45,
};

/** Well known exercises first, so the list does not start with the hardest or the easiest variant. */
const PREFERRED: ExerciseId[] = ['pushup_std', 'pushup_knee', 'pushup_wide', 'plank', 'squat', 'lunge', 'glute_bridge', 'superman', 'crunch', 'pullup', 'row_inverted', 'dip_chair', 'db_curl', 'db_row', 'towel_row', 'pushup_diamond', 'plank_side', 'twist_russian', 'legraise_bent', 'wall_sit', 'db_shoulder_press', 'jumping_jack'];

function exercisesFor(muscle: Muscle, load: MuscleLoad) {
  const rank = (id: ExerciseId) => {
    const i = PREFERRED.indexOf(id);
    return i < 0 ? PREFERRED.length : i;
  };
  return EXERCISES.filter((e) => e.family !== 'mobility' && e.muscles.includes(muscle) && isAvailable(e, profile.value.equipment))
    .sort(
      (a, b) =>
        (load.byExercise.get(b.id) ?? 0) - (load.byExercise.get(a.id) ?? 0) ||
        Number(b.muscles[0] === muscle) - Number(a.muscles[0] === muscle) ||
        rank(a.id) - rank(b.id),
    )
    .slice(0, 4);
}

const prime = () => {
  unlockAudio();
  unlockSpeech();
};

function Detail({ muscle, load, today, onClose }: { muscle: Muscle; load: MuscleLoad; today: string; onClose: () => void }) {
  const heat = heatOf(load);
  return (
    <section class={`panel mm-detail ${heatClass(heat)}`}>
      <div class="row between">
        <h2>{nameOf(muscle)}</h2>
        <span class="mm-level">{heatName(heat)}</span>
      </div>
      <p class="mm-last">{v3.lastTrained(load.last, today)}</p>
      <p class="small num mm-week">
        {text.sets(load.sets)} {text.inWeek}
        {load.reps > 0 && <>, {text.reps(load.reps)}</>}
        {load.seconds > 0 && <>, {text.minutes(load.seconds)}</>}
      </p>
      <h3 class="mm-sub">{v3.detailExercises}</h3>
      <ul class="mm-exercises">
        {exercisesFor(muscle, load).map((ex) => {
          const done = load.byExercise.get(ex.id);
          return (
            <li key={ex.id}>
              <FigureThumb id={ex.id} size={48} />
              <span class="grow">
                <b>{exerciseName(ex.id)}</b>
                <span class="mm-ex-sub tiny">{done ? text.done(done) : text.notDone}</span>
              </span>
              <a class="mm-start" href={href('ueben', { id: ex.id })} onClick={prime} aria-label={text.startName(exerciseName(ex.id))}>
                {text.start}
              </a>
            </li>
          );
        })}
      </ul>
      <Button variant="quiet" onClick={onClose}>
        {text.unselect}
      </Button>
    </section>
  );
}

/** The key under the figure: what the colours mean, in the same blocks the figure uses. */
function Key() {
  return (
    <section class="panel mm-key" aria-label={v3.key.title}>
      <h2 class="mm-h">{v3.key.title}</h2>
      <p class="mm-key-sub">{v3.key.sub}</p>
      <div class="mm-scale">
        <span class="mm-scale-end">{v3.key.cold}</span>
        <span class="mm-scale-end hot">{v3.key.hot}</span>
      </div>
      <ol class="mm-steps">
        {v3.key.steps.map((label, i) => (
          <li key={label} class={`mh-${i}`}>
            <i />
            <span>{label}</span>
          </li>
        ))}
      </ol>
      <ul class="mm-flags">
        <li>
          <i class="mm-flag never" />
          {v3.key.never}
        </li>
        <li>
          <i class="mm-flag weak" />
          {v3.key.weak}
        </li>
      </ul>
    </section>
  );
}

export function MusclePage() {
  const d = derived.value;
  const load = muscleLoad(appData.value.sets, d.stats.implausibleSets, d.today);
  const heats = Object.fromEntries(MAPPED.map((m) => [m, heatOf(load[m])]));
  const signature = MAPPED.map((m) => heatOf(load[m])).join(',');
  const weak = weakSpots(appData.value.sets, d.stats.implausibleSets, d.today);
  const weakMuscles = weak?.flatMap((w) => w.muscles) ?? [];
  const cardio = cardioMinutes(appData.value.cardio, d.today);
  const [selected, setSelected] = useState<Muscle>();
  const [state, setState] = useState<'loading' | 'ready' | 'none'>('loading');
  const [hint, setHint] = useState(true);
  const [side, setSide] = useState<'front' | 'back' | undefined>('front');
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<MuscleView>();

  useEffect(() => {
    let gone = false;
    void import('./muscleScene')
      .then((m) =>
        m.createMuscleView(host.current!, {
          pick: (muscle) => {
            if (muscle) haptics.tap();
            setSelected(muscle);
          },
          touched: (turned) => {
            setHint(false);
            // After a swipe the figure faces neither button exactly.
            if (turned) setSide(undefined);
          },
        }),
      )
      .then((v) => {
        if (gone) return v.dispose();
        view.current = v;
        setState('ready');
      })
      .catch(() => !gone && setState('none'));
    return () => {
      gone = true;
      view.current?.dispose();
      view.current = undefined;
    };
  }, []);

  useEffect(() => {
    view.current?.setLevels(heats);
  }, [signature, state]);
  useEffect(() => view.current?.select(selected), [selected, state]);
  useEffect(() => view.current?.setWeak(weakMuscles), [weakMuscles.join(), state]);

  const choose = (muscle: Muscle) => {
    haptics.tap();
    setHint(false);
    setSelected(muscle);
    const angle = FACING[muscle] ?? 0;
    view.current?.turnTo(angle);
    setSide(Math.cos(angle) < 0 ? 'back' : 'front');
    // The figure and the details belong together: bring both into view.
    requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
  };
  const turn = (to: 'front' | 'back') => {
    haptics.tap();
    setSide(to);
    view.current?.turnTo(to === 'back' ? Math.PI : 0);
  };

  // Endurance sits in the list like a muscle: warm by its minutes, grey when it never was done.
  const cardioHeat: Heat = cardio >= 60 ? 4 : cardio >= 30 ? 3 : cardio > 0 ? 2 : appData.value.cardio.length ? 0 : -1;
  const warm = MAPPED.filter((m) => load[m].level > 0).length;
  // Cooled down muscles first (they were trained once), then those that never were.
  const cold = MAPPED.filter((m) => load[m].level === 0).sort((a, b) => Number(!!load[b].last) - Number(!!load[a].last));

  return (
    <Page title={<span class="pg-title">{v3.card.title}</span>} backTo="training" enter={false}>
      <div class={`mm-stage${selected ? ' small-stage' : ''}`}>
        <div class="mm-canvas" ref={host} />
        {state !== 'ready' && <p class="mm-wait">{state === 'loading' ? text.loading : text.noGl}</p>}
        {state === 'ready' && (
          <>
            <div class="mm-sides" role="group">
              {(['front', 'back'] as const).map((s) => (
                <button key={s} type="button" aria-pressed={side === s} onClick={() => turn(s)}>
                  {text[s]}
                </button>
              ))}
            </div>
            {hint && <p class="mm-hint">{text.hint}</p>}
          </>
        )}
      </div>

      <Key />

      {!selected && <WeakSpots spots={weak} striped={state === 'ready'} onShow={choose} />}

      <div class="mm-focus">
        {selected ? (
          <Detail key={selected} muscle={selected} load={load[selected]} today={d.today} onClose={() => setSelected(undefined)} />
        ) : (
          <section class="panel stack-s">
            <h2 class="mm-h">{v3.focusTitle}</h2>
            <p>{warm ? text.summary(warm, MAPPED.length) : text.summaryEmpty}</p>
            {cold.length ? (
              <>
                <p class="mm-cold-title">{v3.coldTitle}</p>
                <div class="mm-cold">
                  {cold.slice(0, 6).map((m) => (
                    <button key={m} type="button" class={heatClass(heatOf(load[m]))} onClick={() => choose(m)}>
                      <i class="mm-dot" />
                      {nameOf(m)}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <p class="good small">{text.allWarm}</p>
            )}
          </section>
        )}
      </div>

      <section class="section">
        <div class="section-head">
          <h2 class="mm-h">{v3.listTitle}</h2>
          <span class="mm-list-sub">{v3.listSub}</span>
        </div>
        <ul class="mm-list">
          {[...MAPPED]
            .sort((a, b) => load[b].sets - load[a].sets)
            .map((m) => (
              <li key={m}>
                <button type="button" class={heatClass(heatOf(load[m]))} aria-pressed={selected === m} onClick={() => choose(m)}>
                  <span class="mm-dot" />
                  <span class="mm-name">{nameOf(m)}</span>
                  <span class="mm-bar" aria-hidden="true">
                    <i style={{ transform: `scaleX(${Math.min(1, load[m].sets / 12)})` }} />
                  </span>
                  <span class="mm-sets num">{text.sets(load[m].sets)}</span>
                </button>
              </li>
            ))}
          <li>
            <a class={heatClass(cardioHeat)} href={href('ausdauer')}>
              <span class="mm-dot" />
              <span class="mm-name">{text.cardio}</span>
              <span class="mm-bar" aria-hidden="true">
                <i style={{ transform: `scaleX(${Math.min(1, cardio / 75)})` }} />
              </span>
              <span class="mm-sets num">{text.cardioMinutes(Math.round(cardio))}</span>
            </a>
          </li>
        </ul>
      </section>
    </Page>
  );
}
