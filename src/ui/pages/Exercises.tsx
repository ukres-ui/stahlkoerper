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
import { trainingV2 as v2 } from '../../i18n/training.v2.de';
import { farbe } from '../../i18n/farbe.v3.de';
import { href, route } from '../../app/router';
import { unlockAudio } from '../../services/audio';
import { haptics } from '../../services/haptics';
import { unlockSpeech } from '../../services/speech';
import { AreaSection } from '../components/Area';
import { Button, Empty, Page, Switch } from '../components/base';
import { Row } from '../components/Row';
import { Icon } from '../design/icons';
import { useSession } from '../remember';
import { Figure, FigureThumb } from '../figure/Figure';
import '../design/practice.css';
import '../design/train-v2.css';

/** The colour of the area an exercise family belongs to: strength is orange, endurance blue, mobility stays plain. */
const FAMILY_TONE: Record<ExerciseFamily, 'kraft' | 'ausdauer' | 'neutral'> = {
  push: 'kraft',
  core: 'kraft',
  legs: 'kraft',
  pull: 'kraft',
  arms: 'kraft',
  cardio: 'ausdauer',
  mobility: 'neutral',
};

/** A small round mark in the colour of the family. */
function FamilyDot({ family }: { family: ExerciseFamily }) {
  return <i class={`sc-dot tone-${FAMILY_TONE[family]}`} aria-hidden="true" />;
}

const normalize = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

/** iPhones only allow sound after a tap: use the one that starts the exercise. */
function prime() {
  unlockAudio();
  unlockSpeech();
}

function Detail({ id }: { id: ExerciseId }) {
  const ex = exercise(id)!;
  const t = exerciseText[id];
  const variants = [
    ...(ex.easier ? [{ id: ex.easier, harder: false }] : []),
    ...(ex.harder ?? []).map((other) => ({ id: other, harder: true })),
  ];
  return (
    <Page title={t.name} backTo="uebungen">
      <p class="voice tr-kicker sc-kicker">
        {familyName[ex.family]}
        {' \u00b7 '}
        {v2.perfect}
      </p>
      <div class="sc-stage">
        <Figure id={id} height={280} />
        <p class="tiny muted center">
          <Icon name="rotate" size={14} /> {text.rotate}
        </p>
      </div>
      <Button variant="primary" block icon={hasCamera(id) ? 'camera' : 'play'} href={href('ueben', { id })} onClick={prime}>
        {coach.startDirect(t.name)}
      </Button>
      <p class="sc-desc">{t.desc}</p>
      <div class="chips">
        {ex.muscles.map((m) => (
          <span key={m} class="chip static">
            {muscleName[m]}
          </span>
        ))}
      </div>
      <AreaSection title={text.cues} tone="kraft">
        <ol class="sc-steps">
          {t.cues.map((c, i) => (
            <li key={c}>
              <span class="num sc-step-no" aria-hidden="true">
                {i + 1}
              </span>
              <span>{c}</span>
            </li>
          ))}
        </ol>
      </AreaSection>
      <AreaSection title={text.mistakes} tone="kraft">
        <ul class="sc-steps sc-mistakes">
          {t.mistakes.map((c) => (
            <li key={c}>
              <Icon name="close" size={20} class="sc-step-icon" />
              <span>{c}</span>
            </li>
          ))}
        </ul>
      </AreaSection>
      {variants.length > 0 && (
        <AreaSection title={v2.variants} tone="kraft">
          <div class="list panel">
            {variants.map((variant) => (
              <Row
                key={variant.id}
                thumb={variant.id}
                title={exerciseText[variant.id].name}
                to={href('uebungen', { id: variant.id })}
                trailing={
                  <span class="sc-tag">
                    <Icon name={variant.harder ? 'up' : 'down'} size={16} />
                    {variant.harder ? text.harder : text.easier}
                  </span>
                }
              />
            ))}
          </div>
        </AreaSection>
      )}
      <p class="muted small">
        {text.met(num(ex.met, 1))}
        {ex.needs?.length ? `. ${text.needs}: ${ex.needs.map((n) => equipmentText[n]).join(', ')}` : ''}
      </p>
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
      <div class="chips scroll" role="group" aria-label={text.title}>
        {[{ value: 'all' as const, label: common.all }, ...families.map((f) => ({ value: f, label: familyName[f] }))].map((o) => (
          <button
            key={o.value}
            type="button"
            class="chip"
            aria-pressed={family === o.value}
            onClick={() => {
              haptics.tap();
              setFamily(o.value);
            }}
          >
            {o.value !== 'all' && <FamilyDot family={o.value} />}
            {o.label}
          </button>
        ))}
      </div>
      <Switch label={text.onlyMine} checked={mine} onChange={setMine} />
      <div class="sc-hint">
        <p class="voice small muted">{v2.schoolHint}</p>
        <p class="tiny muted sc-legend">
          <Icon name="camera" size={16} />
          {practiceText.cameraMark}
        </p>
      </div>
      {list.length === 0 && <Empty icon="search" title={text.empty} />}
      {list.length > 0 && (
        <AreaSection title={farbe.school.list} tone="kraft" aside={<span class="num">{list.length}</span>}>
          <ul class="list panel sc-list">
            {list.map((ex) => {
              const name = exerciseText[ex.id].name;
              return (
                <li key={ex.id} class="item sc-row">
                  <a class="sc-go" href={href('ueben', { id: ex.id })} aria-label={coach.startDirect(name)} onClick={prime} />
                  <FigureThumb id={ex.id} size={56} />
                  <span class="grow">
                    <span class="item-title">
                      <FamilyDot family={ex.family} />
                      {name}
                    </span>
                    <span class="item-sub">
                      {ex.muscles
                        .slice(0, 2)
                        .map((m) => muscleName[m])
                        .join(', ')}
                    </span>
                  </span>
                  {hasCamera(ex.id) && <Icon name="camera" size={18} class="sc-cam" label={practiceText.cameraMark} />}
                  <a class="icon-btn sc-info" href={href('uebungen', { id: ex.id })} aria-label={v2.info(name)}>
                    <Icon name="info" size={22} />
                  </a>
                </li>
              );
            })}
          </ul>
        </AreaSection>
      )}
    </Page>
  );
}
