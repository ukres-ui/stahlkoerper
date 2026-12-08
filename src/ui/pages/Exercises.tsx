/** Exercise school: search, figure from every side, cues and mistakes (chapter 6). */
import { useState } from 'preact/hooks';
import { profile } from '../../data/store';
import { ALL_PUSHUPS, EXERCISES, exercise, isAvailable, type ExerciseFamily, type ExerciseId } from '../../domain/exercises';
import { common, equipment as equipmentText, library as text } from '../../i18n/de';
import { exerciseText, familyName, muscleName } from '../../i18n/exercises.de';
import { num } from '../../i18n/format';
import { href, route } from '../../app/router';
import { Button, Chips, Empty, Page, Section, Switch } from '../components/base';
import { Icon } from '../design/icons';
import { Figure, FigureThumb } from '../figure/Figure';

const normalize = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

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
      {ALL_PUSHUPS.has(id) && (
        <Button variant="primary" block icon="camera" href={href('zaehler', { ex: id })}>
          {text.try}
        </Button>
      )}
    </Page>
  );
}

export function ExercisesPage() {
  const id = route.value.params.get('id');
  const [query, setQuery] = useState('');
  const [family, setFamily] = useState<ExerciseFamily | 'all'>('all');
  const [mine, setMine] = useState(false);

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
    <Page title={text.title} backTo="training">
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
      {list.length === 0 && <Empty icon="search" title={text.empty} />}
      <div class="exercise-grid">
        {list.map((ex) => (
          <a key={ex.id} class="exercise-card" href={href('uebungen', { id: ex.id })}>
            <FigureThumb id={ex.id} size={92} />
            <span class="item-title">{exerciseText[ex.id].name}</span>
            <span class="item-sub">
              {ex.muscles
                .slice(0, 2)
                .map((m) => muscleName[m])
                .join(', ')}
            </span>
          </a>
        ))}
      </div>
    </Page>
  );
}
