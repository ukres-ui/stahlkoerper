/** The dumbbells at home, and which weights they really make. Stored in the profile. */
import { profile } from '../../data/store';
import { saveProfile } from '../../data/repo';
import { emptyInventory, oneArmLoads, twoArmLoads, LIMITS } from '../../domain/dumbbells';
import type { AdjustableDumbbell, DumbbellInventory, FixedDumbbell } from '../../domain/types';
import { dyn } from '../../i18n/dynamic.de';
import { num } from '../../i18n/format';
import { haptics } from '../../services/haptics';
import { Button, Segmented, Switch } from '../components/base';
import { Icon } from '../design/icons';
import '../design/dynamic.css';

const PLATE_KG = [0.5, 1, 1.25, 1.5, 2, 2.5, 5];

function Count({ label, value, text, min, max, step = 1, onChange }: { label: string; value: number; text?: string; min: number; max: number; step?: number; onChange: (v: number) => void }) {
  const set = (v: number) => {
    haptics.tap();
    onChange(Math.round(Math.min(max, Math.max(min, v)) * 100) / 100);
  };
  return (
    <div class="dy-count" role="group" aria-label={label}>
      <button type="button" disabled={value <= min} onClick={() => set(value - step)} aria-label={`${label}: weniger`}>
        <Icon name="minus" size={20} />
      </button>
      <b class="num" aria-live="polite">
        {text ?? num(value, 2)}
      </b>
      <button type="button" disabled={value >= max} onClick={() => set(value + step)} aria-label={`${label}: mehr`}>
        <Icon name="plus" size={20} />
      </button>
    </div>
  );
}

function Head({ title, onRemove }: { title: string; onRemove: () => void }) {
  return (
    <div class="row between">
      <h4>{title}</h4>
      <button type="button" class="dy-remove" onClick={onRemove} aria-label={dyn.removeAria(title)}>
        <Icon name="trash" size={20} />
      </button>
    </div>
  );
}

function Fixed({ bell, onChange, onRemove }: { bell: FixedDumbbell; onChange: (b: FixedDumbbell) => void; onRemove: () => void }) {
  return (
    <div class="dy-bell">
      <Head title={dyn.fixedTitle} onRemove={onRemove} />
      <div class="row between">
        <span>{dyn.weightEach}</span>
        <Count label={dyn.weightEach} value={bell.kg} text={`${num(bell.kg, 2)} kg`} min={0.5} max={40} step={0.5} onChange={(kg) => onChange({ ...bell, kg })} />
      </div>
      <Switch label={dyn.pair} checked={bell.pair} onChange={(pair) => onChange({ ...bell, pair })} />
    </div>
  );
}

function Plates({ set, onChange, onRemove }: { set: AdjustableDumbbell; onChange: (s: AdjustableDumbbell) => void; onRemove: () => void }) {
  const countOf = (kg: number) => set.plates.find((p) => p.kg === kg)?.count ?? 0;
  const setCount = (kg: number, count: number) =>
    onChange({ ...set, plates: [...set.plates.filter((p) => p.kg !== kg), ...(count ? [{ kg, count }] : [])].sort((a, b) => a.kg - b.kg) });
  const kinds = [...new Set([...PLATE_KG, ...set.plates.map((p) => p.kg)])].sort((a, b) => a - b);
  return (
    <div class="dy-bell">
      <Head title={dyn.setTitle} onRemove={onRemove} />
      <div class="row between">
        <span>{dyn.handle}</span>
        <Count label={dyn.handle} value={set.handleKg} text={`${num(set.handleKg, 2)} kg`} min={0.25} max={10} step={0.25} onChange={(handleKg) => onChange({ ...set, handleKg })} />
      </div>
      <div class="row between">
        <span>{dyn.handles}</span>
        <Segmented
          label={dyn.handles}
          value={set.handles === 2 ? '2' : '1'}
          onChange={(v) => onChange({ ...set, handles: v === '2' ? 2 : 1 })}
          options={[
            { value: '1', label: '1' },
            { value: '2', label: '2' },
          ]}
        />
      </div>
      <p class="small muted">{dyn.plates}</p>
      <ul class="dy-plates">
        {kinds.map((kg) => (
          <li key={kg} class={countOf(kg) ? 'on' : undefined}>
            <span class="num">{dyn.plate(kg)}</span>
            <Count label={dyn.plate(kg)} value={countOf(kg)} min={0} max={LIMITS.platesPerKind} onChange={(n) => setCount(kg, n)} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function Loads({ label, loads }: { label: string; loads: number[] }) {
  return (
    <div>
      <p class="small muted">{label}</p>
      {loads.length ? (
        <p class="dy-loads">
          {loads.map((kg) => (
            <span key={kg} class="num">
              {num(kg, 2)} kg
            </span>
          ))}
        </p>
      ) : (
        <p class="small">{dyn.cannot}</p>
      )}
    </div>
  );
}

export function DumbbellSection() {
  const p = profile.value;
  const inv = p.dumbbells ?? emptyInventory();
  const empty = !inv.fixed.length && !inv.sets.length;
  const save = (dumbbells: DumbbellInventory) => {
    // Entering a dumbbell also ticks the equipment, so the exercises show up.
    const has = p.equipment.includes('dumbbells') || (!dumbbells.fixed.length && !dumbbells.sets.length);
    void saveProfile({ dumbbells, equipment: has ? p.equipment : [...p.equipment, 'dumbbells'] });
  };
  const one = oneArmLoads(inv);
  const two = twoArmLoads(inv);

  return (
    <section class="panel stack-s dy-gear" aria-labelledby="dy-gear-title">
      <h4 id="dy-gear-title">{dyn.gearTitle}</h4>
      {empty && <p class="small muted">{dyn.gearEmpty}</p>}
      {inv.fixed.map((bell, i) => (
        <Fixed
          key={`f${i}`}
          bell={bell}
          onChange={(b) => save({ ...inv, fixed: inv.fixed.map((x, j) => (j === i ? b : x)) })}
          onRemove={() => save({ ...inv, fixed: inv.fixed.filter((_, j) => j !== i) })}
        />
      ))}
      {inv.sets.map((set, i) => (
        <Plates
          key={`s${i}`}
          set={set}
          onChange={(s) => save({ ...inv, sets: inv.sets.map((x, j) => (j === i ? s : x)) })}
          onRemove={() => save({ ...inv, sets: inv.sets.filter((_, j) => j !== i) })}
        />
      ))}
      <div class="grid-2">
        <Button small variant="ghost" icon="plus" onClick={() => save({ ...inv, fixed: [...inv.fixed, { kg: 2, pair: true }] })}>
          {dyn.addFixed}
        </Button>
        <Button small variant="ghost" icon="plus" onClick={() => save({ ...inv, sets: [...inv.sets, { handleKg: 1, handles: 1, plates: [{ kg: 1, count: 2 }] }] })}>
          {dyn.addSet}
        </Button>
      </div>
      {!empty && (
        <div class="stack-s dy-result">
          <Loads label={dyn.oneArm} loads={one} />
          <Loads label={dyn.twoArm} loads={two} />
          <p class="tiny muted">{dyn.even}</p>
        </div>
      )}
    </section>
  );
}
