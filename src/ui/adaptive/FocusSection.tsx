/** "What do you want to build?": the focus choice, the week it suggests and the build-up programs. */
import { appData, derived, profile } from '../../data/store';
import { saveProfile } from '../../data/repo';
import { focusWeek, type FocusDay } from '../../domain/schedule';
import { addDays, weekday } from '../../domain/dates';
import { FOCUS, type FocusId } from '../../domain/types';
import { dayType } from '../../i18n/de';
import { dyn, focusAbout, focusName } from '../../i18n/dynamic.de';
import { WEEKDAYS_SHORT } from '../../i18n/format';
import { href } from '../../app/router';
import { haptics } from '../../services/haptics';
import { Chips, Section } from '../components/base';
import { Icon } from '../design/icons';
import { FigureThumb } from '../figure/Figure';
import { muscleLoad } from '../muscles/load';
import { focusKey } from './plan';
import { exercise, type ExerciseId, type Muscle } from '../../domain/exercises';
import '../design/dynamic.css';

const PICTURE: Record<FocusId, ExerciseId> = {
  sixpack: 'situp',
  arms: 'db_curl',
  back: 'pullup',
  legs: 'squat',
  shoulders: 'db_lateral_raise',
  chest: 'db_floor_press',
};

const MUSCLES_OF: Record<FocusId, Muscle[]> = {
  sixpack: ['abs', 'obliques'],
  arms: ['biceps', 'triceps'],
  back: ['back'],
  legs: ['quads', 'glutes', 'hamstrings'],
  shoulders: ['shoulders'],
  chest: ['chest'],
};

/** Trained hard yesterday or today: these muscles still rest. */
export function stillTired(focus: FocusId): boolean {
  const d = derived.value;
  const recent = appData.value.sets.filter((s) => s.day >= addDays(d.today, -1));
  // Only exercises that are mainly for these muscles: push-ups alone do not tire the sixpack.
  const main = recent.filter((s) => {
    const first = exercise(s.exerciseId)?.muscles[0];
    return !!first && MUSCLES_OF[focus].includes(first);
  });
  const load = muscleLoad(main, d.stats.implausibleSets, d.today);
  return MUSCLES_OF[focus].some((m) => load[m].sets >= 6);
}

export const keyOfFocus = (focus: FocusId) => (focus === 'sixpack' ? 'core' : focusKey(focus));

function WeekRow({ item, onOpen }: { item: FocusDay; onOpen: (key: string) => void }) {
  const today = derived.value.today;
  const planned = item.type === 'push' || !item.focus ? dayType[item.type].name : focusName[item.focus];
  const key = item.extra || !item.focus ? item.type : keyOfFocus(item.focus);
  const body = (
    <>
      <b class="dy-day">{WEEKDAYS_SHORT[weekday(item.day)]}</b>
      <span class="grow">
        <span class="item-title">{planned}</span>
        {item.extra && item.focus && <span class="item-sub block">{dyn.extra(focusName[item.focus])}</span>}
      </span>
      <Icon name="right" size={18} class="muted" />
    </>
  );
  const cls = `item dy-week-row${item.day === today ? ' today' : ''}${item.day < today ? ' past' : ''}`;
  if (item.type === 'run') {
    return (
      <a class={cls} href={href('ausdauer')}>
        {body}
      </a>
    );
  }
  // A short extra after the push-ups is what is new here, so the row opens that one.
  return (
    <button type="button" class={cls} onClick={() => onOpen(item.extra && item.focus ? keyOfFocus(item.focus) : key)}>
      {body}
    </button>
  );
}

export function FocusSection({ onOpen }: { onOpen: (key: string) => void }) {
  const chosen = profile.value.focus ?? [];
  const toggle = (focus: FocusId) => {
    haptics.tap();
    void saveProfile({ focus: chosen.includes(focus) ? chosen.filter((f) => f !== focus) : [...chosen, focus] });
  };
  const week = focusWeek(derived.value.week, chosen).filter((d) => d.type !== 'rest');
  const builds = FOCUS.filter((f) => f !== 'sixpack').sort((a, b) => Number(chosen.includes(b)) - Number(chosen.includes(a)));

  return (
    <Section title={dyn.focusTitle}>
      <p class="voice small muted">{dyn.focusHint}</p>
      <Chips label={dyn.focusTitle} options={FOCUS.map((f) => ({ value: f, label: focusName[f] }))} selected={chosen} onToggle={toggle} />
      {chosen.length > 0 && week.length > 0 && (
        <details class="tr-fold">
          <summary>
            <span>{dyn.weekTitle}</span>
            <Icon name="down" size={20} />
          </summary>
          <div class="list panel">
            {week.map((item) => (
              <WeekRow key={item.day} item={item} onOpen={onOpen} />
            ))}
          </div>
        </details>
      )}
      <details class="tr-fold">
        <summary>
          <span>{dyn.programs}</span>
          <Icon name="down" size={20} />
        </summary>
        <div class="list panel">
          {builds.map((focus) => (
            <button key={focus} type="button" class="item" onClick={() => onOpen(focusKey(focus))}>
              <FigureThumb id={PICTURE[focus]} size={48} />
              <span class="grow">
                <span class="item-title">
                  {focusName[focus]}
                  {chosen.includes(focus) && <span class="dy-tag">{dyn.chosen}</span>}
                </span>
                <span class="item-sub block">{focusAbout[focus]}</span>
              </span>
              <Icon name="right" size={20} class="muted" />
            </button>
          ))}
        </div>
        <p class="tiny muted tr-rules">{dyn.focusRules}</p>
      </details>
    </Section>
  );
}
