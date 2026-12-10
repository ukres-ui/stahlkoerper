/** A scanned product nobody knows yet: four fields, saved with its barcode, found at once on the next scan. */
import { useState } from 'preact/hooks';
import { saveFood } from '../../data/repo';
import { isWater } from '../../domain/quantity';
import type { FoodItem } from '../../domain/types';
import { barcode as text } from '../../i18n/barcode.de';
import { common } from '../../i18n/de';
import type { OffPartial } from '../../services/off';
import { haptics } from '../../services/haptics';
import { Button, Field, NumberInput, Segmented } from '../components/base';
import { Sheet, toast } from '../components/overlay';
import { Icon } from '../design/icons';
import type { MissReason } from './lookup';
import '../design/barcode.css';

const LEAD: Record<MissReason, string> = {
  notFound: text.newLead,
  incomplete: text.incompleteLead,
  lookupOff: text.offLead,
  offline: text.offlineLead,
};

export function QuickProductSheet({
  code,
  reason,
  known,
  onClose,
  onSaved,
  onFull,
}: {
  code: string;
  reason: MissReason;
  known: OffPartial;
  onClose: () => void;
  onSaved: (item: FoodItem) => void;
  /** Opens the long form with all nutrition values. */
  onFull: (name: string) => void;
}) {
  const [name, setName] = useState(known.name ?? '');
  const [unit, setUnit] = useState<'g' | 'ml'>(known.unit ?? 'g');
  const [energy, setEnergy] = useState<number>();
  const [protein, setProtein] = useState<number>();
  const [pack, setPack] = useState(known.packageG);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const save = async () => {
    const label = name.trim();
    if (!label) return setError(text.needName);
    if (energy === undefined) return setError(text.needKcal);
    if (saving) return;
    setSaving(true);
    const per100 = { kcal: energy, protein: protein ?? 0, carbs: 0, fat: 0 };
    const item = await saveFood({
      name: label.slice(0, 120),
      brand: known.brand,
      barcode: code,
      per100,
      packageG: pack,
      unit: unit === 'ml' ? 'ml' : undefined,
      water: (unit === 'ml' && isWater({ name: label, per100 })) || undefined,
      source: 'custom',
    });
    haptics.success();
    toast(text.created);
    onSaved(item);
  };

  return (
    <Sheet title={text.newTitle} onClose={onClose}>
      <p class="quick-lead">
        <Icon name="barcode" size={22} />
        <span>
          {LEAD[reason]} <span class="muted num">{code}</span>
        </span>
      </p>
      <Field label={text.name}>
        <input
          class="input"
          type="text"
          value={name}
          maxLength={80}
          placeholder={text.namePlaceholder}
          autoFocus={!known.name}
          autocomplete="off"
          enterkeyhint="next"
          onInput={(e) => {
            setName(e.currentTarget.value);
            setError('');
          }}
        />
      </Field>
      <Segmented
        label={text.kind}
        value={unit}
        onChange={setUnit}
        options={[
          { value: 'g', label: text.kindFood },
          { value: 'ml', label: text.kindDrink },
        ]}
      />
      <div class="grid-2">
        <Field label={text.kcalPer100(unit)}>
          <NumberInput
            value={energy}
            onChange={setEnergy}
            unit="kcal"
            max={950}
            label={text.kcalPer100(unit)}
            autoFocus={!!known.name}
          />
        </Field>
        <Field label={text.packSize} hint={text.packHint}>
          <NumberInput value={pack} onChange={setPack} unit={unit} max={30000} label={text.packSize} />
        </Field>
      </div>
      <Field label={text.proteinPer100(unit)} hint={common.optional}>
        <NumberInput value={protein} onChange={setProtein} unit="g" max={100} label={text.proteinPer100(unit)} />
      </Field>
      {error && (
        <p class="bad" role="alert">
          {error}
        </p>
      )}
      <Button variant="primary" block icon="check" disabled={saving} onClick={() => void save()}>
        {text.saveAndGo}
      </Button>
      <Button variant="quiet" block onClick={() => onFull(name.trim())}>
        {text.allValues}
      </Button>
    </Sheet>
  );
}
