/** The dumbbell weight of the running set, how to put it together, and a way to pick another one. */
import { useState } from 'preact/hooks';
import { profile } from '../../data/store';
import { loadSteps, type LoadStep } from '../../domain/progression';
import type { WorkoutStep } from '../../domain/workouts';
import { dyn } from '../../i18n/dynamic.de';
import { haptics } from '../../services/haptics';
import { Chips } from '../components/base';
import { Sheet } from '../components/overlay';
import { Icon } from '../design/icons';
import { buildText, loadLabel, trainingContext } from './plan';
import '../design/dynamic.css';

export function WeightLine({ step, onChange }: { step: WorkoutStep; onChange: (load: LoadStep) => void }) {
  const [open, setOpen] = useState(false);
  const load = step.load!;
  const options = loadSteps(step.exerciseId, profile.value.dumbbells, trainingContext().young);
  const build = buildText(load);
  return (
    <div class="dy-weight">
      <Icon name="dumbbell" size={22} />
      <span class="grow">
        <b class="num">{dyn.weight(load.count, load.kg)}</b>
        {build && <small>{build}</small>}
        {load.alternate && <small>{dyn.alternate}</small>}
      </span>
      {options.length > 1 && (
        <button type="button" class="dy-weight-change" onClick={() => setOpen(true)}>
          {dyn.changeWeight}
        </button>
      )}
      {open && (
        <Sheet title={dyn.chooseWeight} onClose={() => setOpen(false)}>
          <Chips
            label={dyn.chooseWeight}
            options={options.map((o) => ({ value: o.kg, label: loadLabel(o) }))}
            selected={[load.kg]}
            onToggle={(kg) => {
              haptics.tap();
              onChange(options.find((o) => o.kg === kg)!);
              setOpen(false);
            }}
          />
        </Sheet>
      )}
    </div>
  );
}
