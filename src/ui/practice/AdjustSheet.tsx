/** Small sheet for sets, amount, pause and the way of counting. Changes apply at once. */
import type { PracticeMode } from '../../domain/exercise-track/specs';
import { coach } from '../../i18n/coach.de';
import { common } from '../../i18n/de';
import { clock } from '../../i18n/format';
import { practice as text } from '../../i18n/practice.de';
import { haptics } from '../../services/haptics';
import { Button, Segmented } from '../components/base';
import { Sheet } from '../components/overlay';
import { Icon } from '../design/icons';
import { isPerSide, isTimed, modeOf, modesFor, suggestion, type Choice } from './plan';

function Amount({ label, value, min, max, step, show, onChange }: { label: string; value: number; min: number; max: number; step: number; show?: string; onChange: (v: number) => void }) {
  const set = (v: number) => {
    haptics.tap();
    onChange(Math.min(max, Math.max(min, v)));
  };
  return (
    <div class="px-amount" role="group" aria-label={label}>
      <span>{label}</span>
      <button type="button" class="px-round" aria-label={text.minus(label)} disabled={value <= min} onClick={() => set(value - step)}>
        <Icon name="minus" size={22} />
      </button>
      <output aria-live="polite">{show ?? value}</output>
      <button type="button" class="px-round" aria-label={text.plus(label)} disabled={value >= max} onClick={() => set(value + step)}>
        <Icon name="plus" size={22} />
      </button>
    </div>
  );
}

export function AdjustSheet({ id, choice, onChange, onClose }: { id: string; choice: Choice; onChange: (next: Choice) => void; onClose: () => void }) {
  const timed = isTimed(id);
  const base = suggestion(id);
  const long = timed && base.amount >= 120;
  const mode = modeOf(id, choice);
  const modes = modesFor(id);
  const patch = (p: Partial<Choice>) => onChange({ ...choice, ...p });
  return (
    <Sheet title={text.sheetTitle} onClose={onClose}>
      <Amount label={coach.sets} value={choice.sets} min={1} max={8} step={1} onChange={(sets) => patch({ sets })} />
      {long ? (
        <Amount label={coach.minutesEach} value={choice.amount} min={60} max={3600} step={60} show={clock(choice.amount)} onChange={(amount) => patch({ amount })} />
      ) : (
        <Amount
          label={timed ? coach.secondsEach : isPerSide(id) ? coach.repsEachSide : coach.repsEach}
          value={choice.amount}
          min={timed ? 5 : 1}
          max={timed ? 600 : 100}
          step={timed ? 5 : 1}
          onChange={(amount) => patch({ amount })}
        />
      )}
      {(choice.sets > 1 || (timed && isPerSide(id))) && (
        <Amount label={coach.rest} value={choice.rest} min={10} max={240} step={5} onChange={(rest) => patch({ rest })} />
      )}
      {modes.length > 1 && (
        <div class="stack-s">
          <p class="small muted">{text.counting}</p>
          <Segmented
            label={text.counting}
            value={mode}
            options={modes.map((m) => ({ value: m, label: coach.modes[m] }))}
            onChange={(m: PracticeMode) => patch({ mode: m })}
          />
          <p class="tiny muted">{coach.modeAbout[mode]}</p>
        </div>
      )}
      <Button variant="quiet" block icon="repeat" onClick={() => onChange({ sets: base.sets, amount: base.amount, rest: base.rest, mode: choice.mode })}>
        {coach.resetDefaults}
      </Button>
      <Button variant="primary" big block onClick={onClose}>
        {common.done}
      </Button>
    </Sheet>
  );
}
