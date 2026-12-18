/** Muscle map (#/muskeln): the 3D figure glows where the last 7 days of training landed. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { appData, derived, profile } from '../../data/store';
import { EXERCISES, isAvailable, type ExerciseId, type Muscle } from '../../domain/exercises';
import { exerciseName, muscleName } from '../../i18n/exercises.de';
import { muscleText as text } from '../../i18n/muscles.de';
import { musclesV2 } from '../../i18n/du.v2.de';
import { href } from '../../app/router';
import { unlockAudio } from '../../services/audio';
import { haptics } from '../../services/haptics';
import { unlockSpeech } from '../../services/speech';
import { Button, Page } from '../components/base';
import { FigureThumb } from '../figure/Figure';
import '../figure/figure.css';
import { cardioMinutes, MAPPED, muscleLoad, type MuscleLoad } from './load';
import type { MuscleView } from './muscleScene';
import { WeakSpots } from './WeakSpots';
import { weakSpots } from './weak';
import '../design/muscles.css';

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const nameOf = (m: Muscle) => capital(muscleName[m]);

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

function Detail({ muscle, load, onClose }: { muscle: Muscle; load: MuscleLoad; onClose: () => void }) {
  return (
    <section class={`panel mm-detail heat-${load.level}`}>
      <div class="row between">
        <h2>{nameOf(muscle)}</h2>
        <span class="mm-level">{text.levels[load.level]}</span>
      </div>
      <p class="muted small num">
        {text.sets(load.sets)} {text.inWeek}
        {load.reps > 0 && <>, {text.reps(load.reps)}</>}
        {load.seconds > 0 && <>, {text.minutes(load.seconds)}</>}
      </p>
      <h3 class="mm-sub">{text.trains}</h3>
      <ul class="mm-exercises">
        {exercisesFor(muscle, load).map((ex) => {
          const done = load.byExercise.get(ex.id);
          return (
            <li key={ex.id}>
              <FigureThumb id={ex.id} size={48} />
              <span class="grow">
                <b>{exerciseName(ex.id)}</b>
                <span class="muted tiny">{done ? text.done(done) : text.notDone}</span>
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

export function MusclePage() {
  const d = derived.value;
  const load = muscleLoad(appData.value.sets, d.stats.implausibleSets, d.today);
  const signature = MAPPED.map((m) => load[m].level).join('');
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
    view.current?.setLevels(Object.fromEntries(MAPPED.map((m) => [m, load[m].level])));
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

  const warm = MAPPED.filter((m) => load[m].level > 0).length;
  const cold = MAPPED.filter((m) => load[m].level === 0);

  return (
    <Page title={<span class="pg-title">{musclesV2.title}</span>} backTo="training" enter={false}>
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
            <div class="mm-scale" aria-hidden="true">
              <span>{musclesV2.scaleCold}</span>
              <i />
              <span>{musclesV2.scaleHot}</span>
            </div>
          </>
        )}
      </div>

      {!selected && <WeakSpots spots={weak} striped={state === 'ready'} onShow={choose} />}

      <div class="mm-focus">
        {selected ? (
          <Detail key={selected} muscle={selected} load={load[selected]} onClose={() => setSelected(undefined)} />
        ) : (
          <section class="panel stack-s">
            <p>{warm ? text.summary(warm, MAPPED.length) : text.summaryEmpty}</p>
            {cold.length ? (
              <>
                <p class="muted small">{text.stillCold}</p>
                <div class="mm-cold">
                  {cold.slice(0, 5).map((m) => (
                    <button key={m} type="button" onClick={() => choose(m)}>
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
          <h3>{text.all}</h3>
        </div>
        <ul class="mm-list">
          {[...MAPPED]
            .sort((a, b) => load[b].sets - load[a].sets)
            .map((m) => (
              <li key={m}>
                <button type="button" class={`heat-${load[m].level}`} aria-pressed={selected === m} onClick={() => choose(m)}>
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
            <a class={`heat-${cardio >= 60 ? 4 : cardio >= 30 ? 3 : cardio > 0 ? 2 : 0}`} href={href('ausdauer')}>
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
