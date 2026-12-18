/** Settings: the switch for the automatic daily goals and what they currently are (rows of the "Körper und Ziele" group). */
import { derived, profile } from '../../data/store';
import { saveProfile } from '../../data/repo';
import { goals as text } from '../../i18n/goals.de';
import { kcal, num } from '../../i18n/format';
import { Button, Switch } from './base';
import { GoalHint } from './GoalNotes';
import '../design/settings.css';

export function GoalSettings() {
  const p = profile.value;
  const g = derived.value.goals;
  const on = p.autoGoals !== false;
  return (
    <>
      <Switch label={text.settings.auto} hint={text.settings.autoHint} checked={on} onChange={(autoGoals) => void saveProfile({ autoGoals })} />
      {on && (
        <div class="st-row">
          <p class="small">
            {text.settings.now(`${num(g.waterMl / 1000, 1)} l`, `${num(g.proteinG)} g`)}
            {g.energy.kcal !== undefined && text.settings.nowKcal(kcal(g.energy.kcal))}
          </p>
          <p class="st-hint">{text.settings.manualWins}</p>
          {p.waterManual && (
            <div class="row between">
              <span class="small">{text.settings.waterManual}</span>
              <Button small variant="quiet" onClick={() => void saveProfile({ waterManual: false })}>
                {text.settings.waterAuto}
              </Button>
            </div>
          )}
          <GoalHint goals={g} />
        </div>
      )}
    </>
  );
}
