/** Says quietly why the daily goals are what they are, and what is missing to make them personal. */
import { useState } from 'preact/hooks';
import { derived } from '../../data/store';
import { GOALS, type DayGoals, type GoalWhy } from '../../domain/goals';
import { goals as text } from '../../i18n/goals.de';
import { kcal, num } from '../../i18n/format';
import { href } from '../../app/router';
import { Banner, Button } from './base';
import { Sheet } from './overlay';

const kg = (g: DayGoals) => (g.weightKg ? num(g.weightKg, 1) : '');

function reason(key: 'water' | 'protein' | 'kcal' | 'push', g: DayGoals): string {
  const why: GoalWhy = g.why[key];
  const set = text.why[key];
  return why === 'body' ? set.body(kg(g)) : set[why];
}

/** "Trag X ein, dann passen die Ziele besser" with the way to the input. Nothing when all data is there. */
export function GoalHint({ goals = derived.value.goals }: { goals?: DayGoals }) {
  if (!goals.auto || !goals.missing.length) return null;
  return (
    <Banner
      action={
        <Button small href={href('einstellungen')}>
          {text.hintGo}
        </Button>
      }
    >
      {text.hint(goals.missing.map((m) => text.missing[m]))}
    </Banner>
  );
}

/** The same hint as a quiet line of text, for the calm Heute page. */
function GoalHintLine({ goals }: { goals: DayGoals }) {
  if (!goals.auto || !goals.missing.length) return null;
  return (
    <p class="hd-hint">
      {text.hint(goals.missing.map((m) => text.missing[m]))}{' '}
      <a href={href('einstellungen')}>{text.hintGo}</a>
    </p>
  );
}

/** The most noteworthy thing about today's goals, in one line. */
function headline(g: DayGoals): string | undefined {
  for (const key of ['water', 'protein', 'push'] as const) if (g.why[key] === 'raised') return text.line.raised(text.names[key]);
  for (const key of ['water', 'protein', 'push'] as const) if (g.why[key] === 'lowered') return text.line.lowered(text.names[key]);
  if (g.trainingDay) return text.line.training(GOALS.water.trainingBonusMl);
  return undefined;
}

export function GoalNotes({ food, pushPlan }: { food: boolean; pushPlan?: boolean }) {
  const g = derived.value.goals;
  const [open, setOpen] = useState(false);
  if (!g.auto) return null;
  const line = headline(g);
  const rows: [string, string, string[]][] = [];
  if (food) {
    rows.push([text.names.water, `${num(g.waterMl / 1000, 1)} l`, [reason('water', g), ...(g.trainingDay ? [text.trainingBonus(GOALS.water.trainingBonusMl)] : [])]]);
    rows.push([text.names.protein, `${num(g.proteinG)} g`, [reason('protein', g)]]);
    if (g.energy.kcal !== undefined) {
      rows.push([text.names.kcal, kcal(g.energy.kcal), [reason('kcal', g), ...(g.energy.personal ? [text.activity(num(g.activeDaysPerWeek, 1))] : []), ...(g.energy.minor ? [text.kcalMinor] : [])]]);
    }
  }
  rows.push([text.names.push, g.pushups ? num(g.pushups) : '–', [pushPlan ? text.pushPlan : g.pushups ? reason('push', g) : text.pushRest]]);
  return (
    <>
      <button type="button" class="hd-note-btn" onClick={() => setOpen(true)}>
        {line && <span>{line}</span>}
        <span class="hd-note-link">{text.open}</span>
      </button>
      {food && <GoalHintLine goals={g} />}
      {open && (
        <Sheet title={text.title} onClose={() => setOpen(false)}>
          <dl class="hd-why">
            {rows.map(([name, value, notes]) => (
              <div key={name}>
                <dt>
                  <span>{name}</span>
                  <b class="num">{value}</b>
                </dt>
                {notes.map((n) => (
                  <dd key={n}>{n}</dd>
                ))}
              </div>
            ))}
          </dl>
          <GoalHint goals={g} />
          <Button href={href('einstellungen')} variant="ghost" block onClick={() => setOpen(false)}>
            {text.settings.auto}
          </Button>
        </Sheet>
      )}
    </>
  );
}
