/** Quick choices for the amount of a product: whole package, one portion, own amount. Water is counted with one tap. */
import { useState } from 'preact/hooks';
import { foods } from '../../data/store';
import { addWater, saveFood } from '../../data/repo';
import { NUTRITION } from '../../domain/nutrition';
import type { AmountPick } from '../../domain/quantity';
import type { DayKey, FoodItem } from '../../domain/types';
import { amountText, barcode as text } from '../../i18n/barcode.de';
import { sounds, unlockAudio } from '../../services/audio';
import { haptics } from '../../services/haptics';
import { Button, NumberInput } from '../components/base';
import { toast } from '../components/overlay';
import { Icon, type IconName } from '../design/icons';
import '../design/barcode.css';

interface Tile {
  key: AmountPick;
  title: string;
  value: string;
  icon: IconName;
  /** The value is a short sentence instead of an amount. */
  hint?: boolean;
}

function Tiles({
  tiles,
  selected,
  label,
  onPick,
}: {
  tiles: Tile[];
  selected?: AmountPick;
  label: string;
  onPick: (key: AmountPick) => void;
}) {
  return (
    <div class="qty-tiles" role="group" aria-label={label} style={{ '--cols': tiles.length }}>
      {tiles.map((tile) => (
        <button
          key={tile.key}
          type="button"
          class="qty-tile"
          aria-pressed={selected === undefined ? undefined : selected === tile.key}
          onClick={() => {
            unlockAudio();
            haptics.tap();
            onPick(tile.key);
          }}
        >
          <Icon name={tile.icon} size={22} />
          <strong>{tile.title}</strong>
          <span class={tile.hint ? 'qty-hint' : 'num'}>{tile.value}</span>
        </button>
      ))}
    </div>
  );
}

/** Package, portion or own amount. Shown only when at least one size of the product is known. */
export function QuickPicks({
  item,
  pick,
  amount,
  onPick,
}: {
  item: Pick<FoodItem, 'packageG' | 'servingG' | 'unit'>;
  pick: AmountPick;
  amount: number | undefined;
  onPick: (pick: AmountPick, amount?: number) => void;
}) {
  const unit = item.unit ?? 'g';
  const tiles: Tile[] = [];
  if (item.packageG)
    tiles.push({ key: 'pack', title: text.wholePack, value: amountText(item.packageG, unit), icon: 'barcode' });
  if (item.servingG)
    tiles.push({ key: 'portion', title: text.onePortion, value: amountText(item.servingG, unit), icon: 'food' });
  const typed = pick === 'custom' && !!amount;
  tiles.push({
    key: 'custom',
    title: text.custom,
    value: typed ? amountText(amount, unit) : text.customHint,
    icon: 'edit',
    hint: !typed,
  });
  const sizes = { pack: item.packageG, portion: item.servingG, custom: undefined };
  return <Tiles tiles={tiles} selected={pick} label={text.pickLabel} onPick={(key) => onPick(key, sizes[key])} />;
}

/** Plain water goes to the water log: one tap on the bottle or the glass is the whole entry. */
export function WaterQuick({
  item,
  day,
  onCounted,
  onMeal,
}: {
  item: FoodItem;
  day: DayKey;
  onCounted: () => void;
  onMeal: () => void;
}) {
  const [custom, setCustom] = useState(false);
  const [amount, setAmount] = useState<number | undefined>(500);
  const [busy, setBusy] = useState(false);
  const glass =
    item.servingG && item.servingG !== item.packageG && item.servingG <= 500 ? item.servingG : NUTRITION.waterStepMl;

  const count = async (ml: number | undefined) => {
    if (!ml || busy) return;
    setBusy(true);
    // Keep the bottle on the device, so the next scan works without network.
    if (item.source === 'off' && !foods.value.some((f) => f.id === item.id)) await saveFood(item);
    await addWater(day, Math.round(ml));
    sounds.water();
    haptics.success();
    toast(text.waterAdded(amountText(ml, 'ml')), { done: true });
    onCounted();
  };

  const tiles: Tile[] = [];
  if (item.packageG)
    tiles.push({ key: 'pack', title: text.wholeBottle, value: amountText(item.packageG, 'ml'), icon: 'water' });
  if (glass !== item.packageG)
    tiles.push({ key: 'portion', title: text.oneGlass, value: amountText(glass, 'ml'), icon: 'water' });
  tiles.push({ key: 'custom', title: text.custom, value: text.customHint, icon: 'edit', hint: true });

  return (
    <div class="water-quick stack">
      <p class="water-note">
        <Icon name="water" size={20} />
        <span>{text.waterFound}</span>
      </p>
      <Tiles
        tiles={tiles}
        selected={custom ? 'custom' : undefined}
        label={text.pickLabel}
        onPick={(key) => {
          if (key === 'custom') setCustom(true);
          else void count(key === 'pack' ? item.packageG : glass);
        }}
      />
      {custom && (
        <div class="row qty-custom">
          <div class="grow">
            <NumberInput
              value={amount}
              onChange={setAmount}
              unit="ml"
              min={1}
              max={5000}
              label={text.custom}
              autoFocus
              clearOnError
            />
          </div>
          <Button variant="primary" icon="water" disabled={!amount || busy} onClick={() => void count(amount)}>
            {amount ? text.countWater(amountText(amount, 'ml')) : text.custom}
          </Button>
        </div>
      )}
      <Button variant="quiet" block onClick={onMeal}>
        {text.asMeal}
      </Button>
    </div>
  );
}
