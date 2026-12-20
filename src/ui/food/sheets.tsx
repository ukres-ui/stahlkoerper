/** Dialogs for adding food: amount, own food, quick entry and search (chapter 8). */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { appData, foods, profile } from '../../data/store';
import { addFoodEntry, saveFood, updateFoodEntry } from '../../data/repo';
import { builtinFoods } from '../../data/builtin-foods';
import { searchFoods } from '../../domain/food-search';
import { isImplausibleFood, per100FromServing, portion } from '../../domain/nutrition';
import { suggestAmount, type AmountPick } from '../../domain/quantity';
import { MEALS, type DayKey, type FoodEntry, type FoodItem, type Meal, type Per100 } from '../../domain/types';
import { common, food as text, meal as mealText } from '../../i18n/de';
import { amountText, barcode as scanText } from '../../i18n/barcode.de';
import { grams, kcal, num } from '../../i18n/format';
import { online } from '../../app/state';
import { href } from '../../app/router';
import { searchProducts } from '../../services/off';
import { sounds } from '../../services/audio';
import { haptics } from '../../services/haptics';
import { Banner, Button, Chips, Field, IconButton, NumberInput, Segmented, TextInput } from '../components/base';
import { Sheet, toast } from '../components/overlay';
import { Icon } from '../design/icons';
import { QuickPicks, WaterQuick } from './AmountPicker';
import { offToFood } from './lookup';

export { offToFood };

const PRESETS = { g: [50, 100, 150, 200, 300], ml: [200, 250, 330, 500, 750, 1000] } as const;

export function MacroLine({ values }: { values: { kcal: number; protein: number; carbs: number; fat: number } }) {
  return (
    <dl class="macro-line">
      <div class="main">
        <dt>kcal</dt>
        <dd>{num(values.kcal)}</dd>
      </div>
      <div>
        <dt>{text.protein}</dt>
        <dd>{grams(values.protein)}</dd>
      </div>
      <div>
        <dt>{text.carbs}</dt>
        <dd>{grams(values.carbs)}</dd>
      </div>
      <div>
        <dt>{text.fat}</dt>
        <dd>{grams(values.fat)}</dd>
      </div>
    </dl>
  );
}

const mealOptions = MEALS.map((m) => ({ value: m, label: mealText[m] }));

/** Choose the amount, then add the entry. Also edits an existing entry. */
export function AmountSheet({
  item,
  day,
  meal,
  entry,
  onClose,
  onDone,
  onDelete,
}: {
  item: FoodItem;
  day: DayKey;
  meal: Meal;
  entry?: FoodEntry;
  onClose: () => void;
  onDone?: () => void;
  onDelete?: () => void;
}) {
  /** The food shown, replaced after "correct the values". */
  const [current, setCurrent] = useState(item);
  // An existing entry keeps its own values until they are corrected here.
  const per100 = entry && current === item ? entry.snapshot : current.per100;
  const unit = current.unit ?? 'g';
  const lastGrams = useMemo(
    () => [...appData.value.food].reverse().find((e) => e.foodId === item.id)?.grams,
    [item.id],
  );
  // Package or portion is preselected where that is the likely amount, so one tap on "add" is enough.
  const start = useMemo(() => suggestAmount({ ...item, last: entry?.grams ?? lastGrams }), [item, entry, lastGrams]);
  const [amount, setAmount] = useState<number | undefined>(start.amount);
  const [pick, setPick] = useState<AmountPick>(start.pick);
  /** The number field was asked for by a tap, so it may take the focus. */
  const [typing, setTyping] = useState(false);
  const [asWater, setAsWater] = useState(!entry && !!item.water);
  const hasPicks = !!(current.packageG || current.servingG);
  const [target, setTarget] = useState<Meal>(entry?.meal ?? meal);
  const [favorite, setFavorite] = useState(!!foods.value.find((f) => f.id === item.id)?.favorite);
  const [correct, setCorrect] = useState(false);
  const [saving, setSaving] = useState(false);

  const presets = PRESETS[unit].filter((v) => v !== current.servingG && v !== current.packageG);

  const save = async () => {
    if (!amount || saving) return;
    setSaving(true);
    try {
      if (entry) {
        await updateFoodEntry(entry.id, { grams: amount, meal: target });
      } else {
        // Keep scanned and online products on the device, so they are found without network.
        if (current.source === 'off' && !foods.value.some((f) => f.id === current.id)) await saveFood(current);
        await addFoodEntry({
          day,
          at: Date.now(),
          foodId: current.id,
          grams: amount,
          meal: target,
          snapshot: current.per100,
          name: current.name,
        });
        toast(text.added(current.name), { done: true });
      }
    } catch (error) {
      // A failed write must not leave the button off.
      setSaving(false);
      throw error;
    }
    sounds.water();
    haptics.success();
    if (onDone) onDone();
    else onClose();
  };

  const toggleFavorite = async () => {
    const next = !favorite;
    setFavorite(next);
    const stored = foods.value.find((f) => f.id === current.id) ?? current;
    await saveFood({ ...stored, favorite: next });
    haptics.tap();
  };

  if (correct) {
    return (
      <CustomFoodSheet
        initial={{ ...current, per100 }}
        onClose={() => setCorrect(false)}
        onSaved={(saved) => {
          // Stay here: the corrected food can be added or the entry saved right away.
          setCurrent(saved);
          setCorrect(false);
          if (entry) void updateFoodEntry(entry.id, { snapshot: saved.per100, name: saved.name });
        }}
      />
    );
  }

  const origin = (
    <p class="muted small row-s">
      {current.brand && <span>{current.brand},</span>}
      <span>{text.source[current.source]}</span>
    </p>
  );

  if (asWater) {
    return (
      <Sheet title={current.name} onClose={onClose}>
        {origin}
        <WaterQuick item={current} day={day} onCounted={onDone ?? onClose} onMeal={() => setAsWater(false)} />
      </Sheet>
    );
  }

  return (
    <Sheet title={current.name} onClose={onClose}>
      {origin}
      {current.imageUrl && profile.value.offLookup && (
        <img class="food-image" src={current.imageUrl} alt="" loading="lazy" />
      )}
      {current.implausible && (
        <Banner
          tone="warn"
          action={
            <Button small onClick={() => setCorrect(true)}>
              {text.correct}
            </Button>
          }
        >
          {text.implausible}
        </Banner>
      )}
      {hasPicks && (
        <QuickPicks
          item={current}
          pick={pick}
          amount={amount}
          onPick={(next, size) => {
            setPick(next);
            if (size) setAmount(size);
            setTyping(next === 'custom');
          }}
        />
      )}
      {(pick === 'custom' || !hasPicks) && (
        <>
          <Field label={text.amount}>
            <NumberInput
              value={amount}
              onChange={setAmount}
              unit={unit}
              min={1}
              max={5000}
              label={text.amount}
              autoFocus={typing}
              clearOnError
            />
          </Field>
          <Chips
            label={text.amount}
            scroll
            options={presets.map((v) => ({ value: String(v), label: amountText(v, unit) }))}
            selected={[String(amount)]}
            onToggle={(v) => setAmount(Number(v))}
          />
        </>
      )}
      <MacroLine values={portion(per100, amount ?? 0)} />
      <p class="muted tiny center">
        {scanText.per100(unit)}: {kcal(per100.kcal)}, {text.protein} {grams(per100.protein)}
      </p>
      {!entry && current.water && (
        <Button variant="quiet" block icon="water" onClick={() => setAsWater(true)}>
          {scanText.asWater}
        </Button>
      )}
      <Segmented label={text.mealLabel} value={target} onChange={setTarget} options={mealOptions} />
      <div class="row">
        <IconButton
          icon="heart"
          label={text.favorite}
          pressed={favorite}
          filled={favorite}
          onClick={() => void toggleFavorite()}
        />
        <IconButton icon="edit" label={text.correct} onClick={() => setCorrect(true)} />
        {onDelete && <IconButton icon="trash" label={common.delete} onClick={onDelete} />}
        <Button variant="primary" class="grow" disabled={!amount || saving} onClick={() => void save()}>
          {entry ? common.save : text.addEntry}
        </Button>
      </div>
    </Sheet>
  );
}

/** Own food, or corrected values for a known one. */
export function CustomFoodSheet({
  initial,
  barcode,
  name: suggestedName,
  onClose,
  onSaved,
}: {
  initial?: FoodItem;
  barcode?: string;
  name?: string;
  onClose: () => void;
  onSaved: (item: FoodItem) => void;
}) {
  const [name, setName] = useState(initial?.name ?? suggestedName ?? '');
  const [brand, setBrand] = useState(initial?.brand ?? '');
  const [code, setCode] = useState(initial?.barcode ?? barcode ?? '');
  const [basis, setBasis] = useState<'100' | 'serving'>('100');
  const [serving, setServing] = useState(initial?.servingG);
  const [v, setV] = useState<Partial<Per100>>(initial?.per100 ?? {});
  const [error, setError] = useState('');

  const typed = useRef(new Set<keyof Per100>());
  const set = (key: keyof Per100) => (value: number | undefined) => {
    if (value !== v[key]) typed.current.add(key);
    setV((old) => ({ ...old, [key]: value }));
  };
  const switchBasis = (next: '100' | 'serving') => {
    if (next === basis) return;
    setBasis(next);
    // Typed values stay as they are: the switch only says what they refer to.
    if (typed.current.size) toast(text.basisKept);
    if (!initial) return;
    // Untouched prefilled values per 100 g are converted, or hidden when no serving size is known.
    setV((old) => {
      const out: Partial<Per100> = { ...old };
      for (const key of Object.keys(initial.per100) as (keyof Per100)[]) {
        if (typed.current.has(key)) continue;
        const x = initial.per100[key];
        out[key] = next === '100' || x === undefined ? x : serving ? Math.round(x * serving) / 100 : undefined;
      }
      return out;
    });
  };
  const values: Per100 = {
    kcal: v.kcal ?? 0,
    protein: v.protein ?? 0,
    carbs: v.carbs ?? 0,
    fat: v.fat ?? 0,
    sugar: v.sugar,
    fiber: v.fiber,
    salt: v.salt,
  };
  const per100 = basis === 'serving' && serving ? per100FromServing(values, serving) : values;
  const implausible = v.kcal !== undefined && isImplausibleFood(per100);

  const save = async () => {
    if (!name.trim()) return setError(text.needName);
    if (v.kcal === undefined) return setError(text.needKcal);
    if (basis === 'serving' && !serving) return setError(text.needServing);
    // The same name again means the same food: update it instead of keeping two.
    const twin = initial
      ? undefined
      : foods.value.find(
          (f) =>
            f.source === 'custom' &&
            f.name.toLowerCase() === name.trim().toLowerCase() &&
            (f.brand ?? '').toLowerCase() === brand.trim().toLowerCase(),
        );
    const item = await saveFood({
      // Corrections of built-in or online food become an own entry with the same id.
      id: initial?.id ?? twin?.id,
      createdAt: twin?.createdAt,
      name: name.trim(),
      brand: brand.trim() || undefined,
      barcode: code.trim() || twin?.barcode,
      per100,
      servingG: serving,
      packageG: initial?.packageG,
      unit: initial?.unit,
      water: (initial?.water && per100.kcal <= 2) || undefined,
      source: 'custom',
      favorite: initial?.favorite ?? twin?.favorite,
      implausible,
    });
    toast(common.saved);
    onSaved(item);
  };

  const fields: [keyof Per100, string, string][] = [
    ['kcal', text.kcal, 'kcal'],
    ['protein', text.protein, 'g'],
    ['carbs', text.carbs, 'g'],
    ['sugar', text.sugar, 'g'],
    ['fat', text.fat, 'g'],
    ['fiber', text.fiber, 'g'],
    ['salt', text.salt, 'g'],
  ];

  return (
    <Sheet title={initial ? text.correct : text.createOwn} onClose={onClose}>
      <Field label={text.name}>
        <TextInput value={name} onCommit={setName} label={text.name} />
      </Field>
      <div class="grid-2">
        <Field label={text.brand} hint={common.optional}>
          <TextInput value={brand} onCommit={setBrand} label={text.brand} />
        </Field>
        <Field label={text.barcode} hint={common.optional}>
          <TextInput value={code} onCommit={setCode} label={text.barcode} />
        </Field>
      </div>
      <p class="muted small">{text.valuesFor}</p>
      <Segmented
        label={text.valuesFor}
        value={basis}
        onChange={switchBasis}
        options={[
          { value: '100', label: text.per100 },
          { value: 'serving', label: text.perServing },
        ]}
      />
      <Field label={text.servingSize} hint={basis === '100' ? common.optional : undefined}>
        <NumberInput
          value={serving}
          onChange={setServing}
          unit={initial?.unit ?? 'g'}
          max={3000}
          label={text.servingSize}
        />
      </Field>
      <div class="grid-2">
        {fields.map(([key, label, unit]) => (
          <Field key={key} label={label}>
            <NumberInput value={v[key]} onChange={set(key)} unit={unit} max={3000} label={label} />
          </Field>
        ))}
      </div>
      {implausible && <Banner tone="warn">{text.implausible}</Banner>}
      {error && (
        <p class="bad" role="alert">
          {error}
        </p>
      )}
      <Button variant="primary" block onClick={() => void save()}>
        {common.save}
      </Button>
    </Sheet>
  );
}

/** Calories without looking anything up. Also edits such an entry. */
export function QuickSheet({
  day,
  meal,
  entry,
  onClose,
  onDelete,
}: {
  day: DayKey;
  meal: Meal;
  entry?: FoodEntry;
  onClose: () => void;
  onDelete?: () => void;
}) {
  const [name, setName] = useState(entry?.name ?? '');
  const factor = entry ? entry.grams / 100 : 1;
  const [energy, setEnergy] = useState<number | undefined>(entry && Math.round(entry.snapshot.kcal * factor));
  const [protein, setProtein] = useState<number | undefined>(
    entry && (Math.round(entry.snapshot.protein * factor * 10) / 10 || undefined),
  );
  const [target, setTarget] = useState<Meal>(entry?.meal ?? meal);
  const saving = useRef(false);

  const again = new Map<string, FoodEntry>();
  if (!entry) {
    for (let i = appData.value.food.length - 1; i >= 0 && again.size < 5; i--) {
      const e = appData.value.food[i]!;
      if (e.foodId === 'quick' && e.name !== text.quickDefault && !again.has(e.name)) again.set(e.name, e);
    }
  }
  const take = (label: string) => {
    const e = again.get(label)!;
    setName(e.name);
    setEnergy(Math.round(e.snapshot.kcal));
    setProtein(e.snapshot.protein || undefined);
  };

  const save = async () => {
    if (!energy || saving.current) return;
    saving.current = true;
    const label = name.trim() || text.quickDefault;
    // Stored as 100 g so the entry keeps exactly these values.
    const snapshot = { kcal: energy, protein: protein ?? 0, carbs: 0, fat: 0 };
    try {
      if (entry) {
        await updateFoodEntry(entry.id, { name: label, meal: target, snapshot, grams: 100 });
      } else {
        await addFoodEntry({ day, at: Date.now(), foodId: 'quick', grams: 100, meal: target, snapshot, name: label });
        toast(text.added(label), { done: true });
      }
    } catch (error) {
      // A failed write must not leave the button off.
      saving.current = false;
      throw error;
    }
    sounds.water();
    onClose();
  };

  return (
    <Sheet title={text.quickTitle} onClose={onClose}>
      {again.size > 0 && (
        <div class="stack-s">
          <p class="small muted">{text.quickAgain}</p>
          <Chips
            label={text.quickAgain}
            scroll
            options={[...again.values()].map((e) => ({ value: e.name, label: `${e.name}, ${kcal(e.snapshot.kcal)}` }))}
            selected={[name]}
            onToggle={take}
          />
        </div>
      )}
      <Field label={text.quickName} hint={common.optional}>
        <TextInput value={name} onCommit={setName} label={text.quickName} />
      </Field>
      <div class="grid-2">
        <Field label={text.kcal}>
          <NumberInput
            value={energy}
            onChange={setEnergy}
            unit="kcal"
            max={9999}
            label={text.kcal}
            // With something to take again, the keyboard must not hide it.
            autoFocus={!entry && !again.size}
            clearOnError
          />
        </Field>
        <Field label={text.protein} hint={common.optional}>
          <NumberInput value={protein} onChange={setProtein} unit="g" max={500} label={text.protein} />
        </Field>
      </div>
      <Segmented label={text.mealLabel} value={target} onChange={setTarget} options={mealOptions} />
      <div class="row">
        {onDelete && <IconButton icon="trash" label={common.delete} onClick={onDelete} />}
        <Button variant="primary" class="grow" disabled={!energy} onClick={() => void save()}>
          {entry ? common.save : text.addEntry}
        </Button>
      </div>
    </Sheet>
  );
}

function Row({ item, onPick }: { item: FoodItem; onPick: (item: FoodItem) => void }) {
  return (
    <button type="button" class="item" onClick={() => onPick(item)}>
      <span class="grow">
        <span class="item-title">
          {item.favorite && <Icon name="heart" size={14} filled class="accent" />} {item.name}
        </span>
        <span class="item-sub">
          {item.brand ? `${item.brand}, ` : ''}
          {kcal(item.per100.kcal)} {scanText.per100(item.unit ?? 'g')}
        </span>
      </span>
      <Icon name="plus" size={20} class="muted" />
    </button>
  );
}

export function SearchSheet({ day, meal, onClose }: { day: DayKey; meal: Meal; onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [builtin, setBuiltin] = useState<FoodItem[]>([]);
  const [picked, setPicked] = useState<FoodItem>();
  const [creating, setCreating] = useState(false);
  const [web, setWeb] = useState<{ query: string; items?: FoodItem[]; failed?: boolean }>();

  useEffect(() => {
    void builtinFoods().then(setBuiltin);
  }, []);

  // Favorites and what was eaten recently, newest first.
  const known = new Map<string, FoodItem>(builtin.map((f) => [f.id, f]));
  for (const f of foods.value) known.set(f.id, f);
  const recentIds: string[] = [];
  for (let i = appData.value.food.length - 1; i >= 0 && recentIds.length < 12; i--) {
    const id = appData.value.food[i]!.foodId;
    if (id !== 'quick' && !recentIds.includes(id)) recentIds.push(id);
  }
  // What is usually eaten at this meal comes first, most frequent first.
  const times = new Map<string, number>();
  for (const e of appData.value.food) if (e.meal === meal && e.foodId !== 'quick') times.set(e.foodId, (times.get(e.foodId) ?? 0) + 1);
  const usual = [...times]
    .filter(([, n]) => n > 1)
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => known.get(id))
    .filter((f): f is FoodItem => !!f)
    .slice(0, 5);
  const shown = new Set(usual.map((f) => f.id));
  const recent = [
    ...foods.value.filter((f) => f.favorite),
    ...recentIds.map((id) => known.get(id)).filter((f): f is FoodItem => !!f && !f.favorite),
  ]
    .filter((f) => !shown.has(f.id))
    .slice(0, 14);

  const preferred = new Set(recentIds);
  const searching = query.trim().length > 1;
  const mine = searching ? searchFoods(foods.value, query, 10, preferred) : [];
  const mineIds = new Set(foods.value.map((f) => f.id));
  const local = searching ? searchFoods(builtin, query, 30, preferred).filter((f) => !mineIds.has(f.id)) : [];

  const searchWeb = async () => {
    const q = query.trim();
    setWeb({ query: q });
    try {
      const results = await searchProducts(q);
      setWeb({ query: q, items: results.map(offToFood) });
    } catch {
      setWeb({ query: q, failed: true });
    }
  };

  if (picked)
    return <AmountSheet item={picked} day={day} meal={meal} onClose={() => setPicked(undefined)} onDone={onClose} />;
  if (creating) {
    return (
      <CustomFoodSheet
        name={query.trim()}
        onClose={() => setCreating(false)}
        onSaved={(item) => {
          setCreating(false);
          setPicked(item);
        }}
      />
    );
  }

  return (
    <Sheet title={text.addTo(mealText[meal])} onClose={onClose}>
      <div class="search">
        <Icon name="search" size={20} class="muted" />
        <input
          class="input"
          type="search"
          inputMode="search"
          autocomplete="off"
          placeholder={text.searchPlaceholder}
          aria-label={text.searchPlaceholder}
          value={query}
          onInput={(e) => {
            setQuery(e.currentTarget.value);
            setWeb(undefined);
          }}
        />
        <IconButton icon="barcode" label={text.scan} href={href('scanner', { meal, day })} />
      </div>

      {!searching && usual.length > 0 && (
        <>
          <h3>{text.usual(mealText[meal])}</h3>
          <div class="list">
            {usual.map((f) => (
              <Row key={f.id} item={f} onPick={setPicked} />
            ))}
          </div>
        </>
      )}
      {!searching && recent.length > 0 && (
        <>
          <h3>{text.recent}</h3>
          <div class="list">
            {recent.map((f) => (
              <Row key={f.id} item={f} onPick={setPicked} />
            ))}
          </div>
        </>
      )}
      {mine.length > 0 && (
        <>
          <h3>{text.mine}</h3>
          <div class="list">
            {mine.map((f) => (
              <Row key={f.id} item={f} onPick={setPicked} />
            ))}
          </div>
        </>
      )}
      {local.length > 0 && (
        <>
          <h3>{text.local}</h3>
          <div class="list">
            {local.map((f) => (
              <Row key={f.id} item={f} onPick={setPicked} />
            ))}
          </div>
        </>
      )}
      {searching && !mine.length && !local.length && <p class="muted center">{text.noResults}</p>}

      {searching &&
        (profile.value.offLookup ? (
          <>
            {!web && (
              <Button block icon="search" disabled={!online.value} onClick={() => void searchWeb()}>
                {text.searchOnline}
              </Button>
            )}
            <p class="muted tiny center">{text.onlineHint}</p>
            {web && !web.items && !web.failed && <div class="spinner" />}
            {web?.failed && <Banner tone="warn">{text.onlineFailed}</Banner>}
            {web?.items && (
              <>
                <h3>{text.online}</h3>
                {web.items.length === 0 && <p class="muted">{text.noResults}</p>}
                <div class="list">
                  {web.items.map((f) => (
                    <Row key={f.id} item={f} onPick={setPicked} />
                  ))}
                </div>
              </>
            )}
          </>
        ) : (
          <p class="muted tiny center">{text.onlineOff}</p>
        ))}

      <Button variant="quiet" block icon="plus" onClick={() => setCreating(true)}>
        {text.createOwn}
      </Button>
    </Sheet>
  );
}
