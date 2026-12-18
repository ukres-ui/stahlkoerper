/**
 * Exercise school (chapter 6). Tapping an exercise starts it right away; the figure from every side,
 * cues and mistakes sit behind the info sign.
 */
import { TrainingSwitch } from '../components/TrainingSwitch';
import { profile } from '../../data/store';
import { EXERCISES, exercise, isAvailable, type ExerciseFamily, type ExerciseId } from '../../domain/exercises';
import { hasCamera } from '../../domain/exercise-track/specs';
import { coach } from '../../i18n/coach.de';
import { common, equipment as equipmentText, library as text } from '../../i18n/de';
import { exerciseText, familyName, muscleName } from '../../i18n/exercises.de';
import { num } from '../../i18n/format';
import { practice as practiceText } from '../../i18n/practice.de';
import { href, route } from '../../app/router';
import { unlockAudio } from '../../services/audio';
import { unlockSpeech } from '../../services/speech';
import { Button, Chips, Empty, Page, Section, Switch } from '../components/base';
import { Icon } from '../design/icons';
import { useSession } from '../remember';
import { Figure, FigureThumb } from '../figure/Figure';
import '../design/practice.css';

const normalize = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

/** iPhones only allow sound after a tap: use the one that starts the exercise. */
function prime() {
  unlockAudio();
  unlockSpeech();
}

function Detail({ id }: { id: ExerciseId }) {
  const ex = exercise(id)!;
  const t = exerciseText[id];
  const linked = (ids: ExerciseId[], label: string) =>
    ids.length > 0 && (
      <Section title={label}>
        <div class="list panel">
          {ids.map((other) => (
            <a key={other} class="item" href={href('uebungen', { id: other })}>
              <FigureThumb id={other} size={48} />
              <span class="grow item-title">{exerciseText[other].name}</span>
              <Icon name="right" size={20} class="muted" />
            </a>
          ))}
        </div>
      </Section>
    );
  return (
    <Page title={t.name} backTo="uebungen">
      <div class="figure-stage">
        <Figure id={id} height={280} />
        <p class="tiny muted center">
          <Icon name="rotate" size={14} /> {text.rotate}
        </p>
      </div>
      <Button variant="primary" big block icon={hasCamera(id) ? 'camera' : 'play'} href={href('ueben', { id })} onClick={prime}>
        {coach.startDirect(t.name)}
      </Button>
      <p class="lead">{t.desc}</p>
      <Section title={text.muscles}>
        <div class="chips">
          {ex.muscles.map((m) => (
            <span key={m} class="chip static hot">
              {muscleName[m]}
            </span>
          ))}
        </div>
      </Section>
      <Section title={text.cues}>
        <ul class="cues">
          {t.cues.map((c) => (
            <li key={c}>
              <Icon name="check" size={20} class="good" />
              {c}
            </li>
          ))}
        </ul>
      </Section>
      <Section title={text.mistakes}>
        <ul class="cues">
          {t.mistakes.map((c) => (
            <li key={c}>
              <Icon name="close" size={20} class="bad" />
              {c}
            </li>
          ))}
        </ul>
      </Section>
      <p class="muted small">
        {text.met(num(ex.met, 1))}
        {ex.needs?.length ? `. ${text.needs}: ${ex.needs.map((n) => equipmentText[n]).join(', ')}` : ''}
      </p>
      {linked(ex.easier ? [ex.easier] : [], text.easier)}
      {linked(ex.harder ?? [], text.harder)}
    </Page>
  );
}

export function ExercisesPage() {
  const id = route.value.params.get('id');
  const [query, setQuery] = useSession('ex-query', '');
  const [family, setFamily] = useSession<ExerciseFamily | 'all'>('ex-family', 'all');
  const [mine, setMine] = useSession('ex-mine', false);

  if (id && exercise(id)) return <Detail id={id as ExerciseId} />;

  const needle = normalize(query);
  const list = EXERCISES.filter(
    (ex) =>
      (family === 'all' || ex.family === family) &&
      (!mine || isAvailable(ex, profile.value.equipment)) &&
      (!needle || normalize(`${exerciseText[ex.id].name} ${ex.muscles.map((m) => muscleName[m]).join(' ')}`).includes(needle)),
  );
  const families = Object.keys(familyName) as ExerciseFamily[];

  return (
    <Page title={text.title}>
      <TrainingSwitch />
      <div class="search">
        <Icon name="search" size={20} />
        <input
          class="input"
          type="search"
          placeholder={text.search}
          aria-label={text.search}
          value={query}
          onInput={(e) => setQuery(e.currentTarget.value)}
        />
      </div>
      <Chips
        label={text.title}
        scroll
        options={[{ value: 'all' as const, label: common.all }, ...families.map((f) => ({ value: f, label: familyName[f] }))]}
        selected={[family]}
        onToggle={setFamily}
      />
      <Switch label={text.onlyMine} checked={mine} onChange={setMine} />
      <div class="small muted">
        <p>{coach.schoolHint}</p>
        <p class="px-legend">
          <Icon name="camera" size={16} class="accent" />
          {practiceText.cameraMark}
        </p>
      </div>
      {list.length === 0 && <Empty icon="search" title={text.empty} />}
      <div class="exercise-grid">
        {list.map((ex) => {
          const name = exerciseText[ex.id].name;
          return (
            <div key={ex.id} class="exercise-card px-card">
              <a class="px-card-go" href={href('ueben', { id: ex.id })} aria-label={coach.startDirect(name)} onClick={prime} />
              <FigureThumb id={ex.id} size={92} />
              <span class="item-title">{name}</span>
              <span class="item-sub">
                {ex.muscles
                  .slice(0, 2)
                  .map((m) => muscleName[m])
                  .join(', ')}
              </span>
              {hasCamera(ex.id) && (
                <span class="px-card-cam" role="img" aria-label={practiceText.cameraMark}>
                  <Icon name="camera" size={16} />
                </span>
              )}
              <a class="px-card-3d" href={href('uebungen', { id: ex.id })} aria-label={coach.details(name)}>
                {coach.view3d}
              </a>
            </div>
          );
        })}
      </div>
    </Page>
  );
}
