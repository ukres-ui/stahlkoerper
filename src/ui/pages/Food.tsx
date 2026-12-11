/** Daily nutrition: energy and protein, water, meals and body values (chapter 8). */
import { useEffect, useState, useRef } from 'preact/hooks';
import { appData, derived, foods, profile, templates } from '../../data/store';
import { addFoodEntries, remove, saveBody, saveProfile, saveTemplate } from '../../data/repo';
import { builtinFoods } from '../../data/builtin-foods';
import { addDays, lastDays } from '../../domain/dates';
import { sumEntries, trainingBonus, portion, sameMeal } from '../../domain/nutrition';
import { goals as goalText } from '../../i18n/goals.de';
import { GoalHint } from '../components/GoalNotes';
import { mealAt } from '../../domain/food-search';
import { MEALS, type DayKey, type FoodEntry, type FoodItem, type Meal } from '../../domain/types';
import { sum } from '../../domain/util';
import { common, food as text, meal as mealText } from '../../i18n/de';
import { grams, kcal, num, relativeDay, shortWeekday } from '../../i18n/format';
import { amountText } from '../../i18n/barcode.de';
import { href, navigate, route } from '../../app/router';
import { Banner, Button, CountUp, Empty, Field, IconButton, Meter, NumberInput, Page, Section, Segmented, TextInput } from '../components/base';
import { Sheet, toast, undoToast } from '../components/overlay';
import { Icon, type IconName, Art } from '../design/icons';
import { AmountSheet, QuickSheet, SearchSheet, CustomFoodSheet } from '../food/sheets';
import { WaterGlass } from '../food/WaterGlass';
import { processBarcodeQueue } from '../food/queue';

type Open =
  | { kind: 'search'; meal: Meal }
  | { kind: 'quick'; meal: Meal }
  | { kind: 'own' }
  | { kind: 'amount'; item: FoodItem; meal: Meal }
  | { kind: 'entry'; entry: FoodEntry; item: FoodItem }
  | { kind: 'template'; meal: Meal }
  | { kind: 'templates' }
  | { kind: 'body' };

function burnedOn(day: DayKey): number {
  const data = appData.value;
  return (
    sum(data.sessions.filter((s) => s.day === day).map((s) => s.kcal ?? 0)) +
    sum(data.cardio.filter((c) => c.day === day).map((c) => c.kcal))
  );
}

async function openEntry(entry: FoodEntry): Promise<FoodItem> {
  const stored = foods.value.find((f) => f.id === entry.foodId);
  if (stored) return stored;
  const builtin = (await builtinFoods()).find((f) => f.id === entry.foodId);
  return (
    builtin ?? {
      id: entry.foodId,
      createdAt: entry.createdAt,
      updatedAt: entry.updatedAt,
      name: entry.name,
      per100: entry.snapshot,
      source: 'custom',
    }
  );
}

function Summary({ day }: { day: DayKey }) {
  const p = profile.value;
  const targets = derived.value.goalsOn(day).energy;
  const entries = appData.value.food.filter((e) => e.day === day);
  const eaten = sumEntries(entries);
  const burned = burnedOn(day);
  const bonus = trainingBonus(burned, p.trainingCredit);
  const budget = targets.kcal === undefined ? undefined : targets.kcal + bonus;
  const left = budget === undefined ? undefined : Math.round(budget - eaten.kcal);

  return (
    <div class="panel stack nutrition">
      {budget !== undefined && targets.minor ? (
        <>
          {/* Minors see what they ate next to an orientation: no budget, no "over", no warning colours. */}
          <div class="row between">
            <div>
              <b class="big-number">
                <CountUp value={Math.round(eaten.kcal)} remember={`food-eaten-${day}`} />
              </b>
              <p class="muted">{goalText.food.eaten}</p>
            </div>
            <p class="right small muted">{goalText.food.guide(kcal(budget))}</p>
          </div>
          <Meter value={eaten.kcal} max={budget} tone="accent" label={goalText.food.guide(kcal(budget))} />
        </>
      ) : budget !== undefined ? (
        <>
          <div class="row between">
            <div>
              <b class={`big-number ${left! < 0 ? 'warn' : ''}`}>
                <CountUp value={Math.abs(left!)} remember={`food-left-${day}`} />
              </b>
              <p class="muted">
                kcal {left! < 0 ? text.over : text.left}
              </p>
            </div>
            <div class="right small muted">
              <p>
                {num(eaten.kcal)} {text.eaten}
              </p>
              <p>
                {text.goal} {num(budget)}
              </p>
              {bonus > 0 && <p class="good">{text.training(bonus)}</p>}
            </div>
          </div>
          <Meter value={eaten.kcal} max={budget} tone={left! < -150 ? 'warn' : 'accent'} shine label={`${num(eaten.kcal)} / ${num(budget)} kcal`} />
        </>
      ) : (
        <p class="small">{text.noTargets}</p>
      )}
      <div class="macros">
        {(
          [
            [text.protein, eaten.protein, targets.protein, 'accent'],
            [text.carbs, eaten.carbs, targets.carbs, 'steel'],
            [text.fat, eaten.fat, targets.fat, 'good'],
          ] as const
        ).map(([label, value, goal, tone]) => (
          <div key={label}>
            <p class="small row between">
              <span>{label}</span>
              <span class="num muted">
                {num(value)}
                {goal ? ` / ${num(goal)}` : ''} g
              </span>
            </p>
            <Meter value={value} max={goal ?? Math.max(value, 1)} tone={tone} label={`${label}: ${grams(value)}`} />
          </div>
        ))}
      </div>
      {targets.floored && <Banner tone="warn">{text.floored}</Banner>}
      {targets.belowFloor && <Banner tone="warn">{text.belowFloor}</Banner>}
      {!targets.belowFloor && targets.belowBmr && <Banner tone="warn">{text.belowBmr}</Banner>}
      {derived.value.goals.auto ? (
        <GoalHint />
      ) : (
        !targets.minor && !targets.personal && !p.kcalTargetOverride && <Banner action={<Button small href={href('einstellungen')}>{text.addBody}</Button>}>{text.defaults}</Banner>
      )}
    </div>
  );
}

function MealBlock({ meal, day, onOpen }: { meal: Meal; day: DayKey; onOpen: (open: Open) => void }) {
  const entries = appData.value.food.filter((e) => e.day === day && e.meal === meal);
  const yesterday = appData.value.food.filter((e) => e.day === addDays(day, -1) && e.meal === meal);
  const saved = templates.value.find((t) => sameMeal(t.items, entries));
  const total = sumEntries(entries);
  const repeating = useRef(false);

  const repeat = async () => {
    // A double tap must not copy the meal twice.
    if (repeating.current) return;
    repeating.current = true;
    const undo = await addFoodEntries(
      yesterday.map((e) => ({ day, at: Date.now(), foodId: e.foodId, grams: e.grams, meal, snapshot: e.snapshot, name: e.name })),
    );
    undoToast(text.repeated(yesterday.length), undo, { done: true });
    repeating.current = false;
  };

  return (
    <section class="meal panel">
      <header class="row">
        <Art name={meal} size={38} />
        <h3 class="grow">{mealText[meal]}</h3>
        {entries.length > 0 && (
          <span class="num muted">
            <CountUp value={Math.round(total.kcal)} remember={`meal-${day}-${meal}`} /> kcal
          </span>
        )}
        <IconButton icon="plus" label={text.addTo(mealText[meal])} filled onClick={() => onOpen({ kind: 'search', meal })} />
      </header>
      {entries.length > 0 && (
        <ul class="list">
          {entries.map((e) => (
            // An entry that was added just now lights up once.
            <li key={e.id} class={Date.now() - e.createdAt < 5000 ? 'just-added' : undefined}>
              <button
                type="button"
                class="item"
                onClick={() => void openEntry(e).then((item) => onOpen({ kind: 'entry', entry: e, item }))}
              >
                <span class="grow">
                  <span class="item-title">{e.name}</span>
                  <span class="item-sub">{e.foodId === 'quick' ? text.quickDefault : amountText(e.grams, foods.value.find((f) => f.id === e.foodId)?.unit)}</span>
                </span>
                <span class="item-value">{num(portion(e.snapshot, e.grams).kcal)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {entries.length === 0 && yesterday.length > 0 && (
        <Button small variant="quiet" icon="repeat" onClick={() => void repeat()}>
          {day === derived.value.today ? text.repeatYesterday : text.repeatDayBefore}: {yesterday.map((e) => e.name).join(', ').slice(0, 40)}
        </Button>
      )}
      {entries.length > 1 &&
        (saved ? (
          <p class="saved-as small muted">
            <Icon name="check" size={16} /> {text.savedAs(saved.name)}
          </p>
        ) : (
          <Button small variant="quiet" icon="star" onClick={() => onOpen({ kind: 'template', meal })}>
            {text.saveTemplate}
          </Button>
        ))}
    </section>
  );
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** "Frühstück", then "Frühstück 2": two templates with one name cannot be told apart. */
function freeName(base: string): string {
  let name = base;
  for (let n = 2; templates.value.some((t) => sameName(t.name, name)); n++) name = `${base} ${n}`;
  return name;
}

function TemplateNameSheet({ meal, day, onClose }: { meal: Meal; day: DayKey; onClose: () => void }) {
  const [name, setName] = useState(() => freeName(mealText[meal]));
  const twin = templates.value.find((t) => sameName(t.name, name));
  return (
    <Sheet title={text.saveTemplate} onClose={onClose}>
      <Field label={text.templateName}>
        <TextInput value={name} onCommit={setName} label={text.templateName} />
      </Field>
      {twin && <p class="small muted">{text.templateExists}</p>}
      <Button
        variant="primary"
        block
        onClick={async () => {
          const items = appData.value.food
            .filter((e) => e.day === day && e.meal === meal)
            .map((e) => ({ foodId: e.foodId, name: e.name, grams: e.grams, snapshot: e.snapshot }));
          const label = name.trim() || mealText[meal];
          const same = templates.value.find((t) => sameName(t.name, label));
          await saveTemplate({ id: same?.id, createdAt: same?.createdAt, name: label, items });
          toast(common.saved);
          onClose();
        }}
      >
        {twin ? text.templateReplace : common.save}
      </Button>
    </Sheet>
  );
}

function TemplatesSheet({ day, onClose }: { day: DayKey; onClose: () => void }) {
  const [meal, setMeal] = useState(() => mealAt(new Date()));
  const adding = useRef(false);
  const eaten = appData.value.food.filter((e) => e.day === day);
  /** The meal of this day that already holds everything of the template. */
  const there = (items: { foodId: string; name: string }[]) =>
    MEALS.find((m) => items.every((i) => eaten.some((e) => e.meal === m && e.foodId === i.foodId && e.name === i.name)));
  return (
    <Sheet title={text.templates} onClose={onClose}>
      {templates.value.length === 0 && <p class="muted">{text.noTemplates}</p>}
      {templates.value.length > 0 && (
        <>
          <p class="small muted">{text.templateTarget}</p>
          <Segmented label={text.templateTarget} value={meal} onChange={setMeal} options={MEALS.map((m) => ({ value: m, label: mealText[m] }))} />
        </>
      )}
      <div class="list">
        {templates.value.map((t) => {
          const done = there(t.items);
          return (
            <div key={t.id} class="row">
              <button
                type="button"
                class="item grow"
                onClick={async () => {
                  if (adding.current) return;
                  adding.current = true;
                  const undo = await addFoodEntries(t.items.map((i) => ({ ...i, day, at: Date.now(), meal })));
                  undoToast(text.templateAdded, undo, { done: true });
                  onClose();
                }}
              >
                <span class="grow">
                  <span class="item-title">{t.name}</span>
                  <span class="item-sub">{t.items.map((i) => i.name).join(', ')}</span>
                  {done && <span class="item-sub good">{text.templateThere(mealText[done])}</span>}
                </span>
                <span class="item-value">{kcal(sumEntries(t.items).kcal)}</span>
              </button>
              <IconButton icon="trash" label={common.delete} onClick={async () => undoToast(common.deleted, await remove('templates', t.id))} />
            </div>
          );
        })}
      </div>
    </Sheet>
  );
}

function BodySheet({ day, onClose }: { day: DayKey; onClose: () => void }) {
  const existing = appData.value.body.find((b) => b.day === day);
  // Shown, not prefilled: saving yesterday's number by accident would fake the trend.
  const last = [...appData.value.body].reverse().find((b) => b.weightKg && b.day < day);
  const [weight, setWeight] = useState(existing?.weightKg);
  const [waist, setWaist] = useState(existing?.waistCm);
  return (
    <Sheet title={text.weightTitle} onClose={onClose}>
      <div class="grid-2">
        <Field label={text.weightLabel} hint={last && text.lastWeight(`${num(last.weightKg!, 1)} kg`, relativeDay(last.day, derived.value.today))}>
          <NumberInput value={weight} onChange={setWeight} unit="kg" min={20} max={350} label={text.weightLabel} autoFocus />
        </Field>
        <Field label={text.waistLabel} hint={common.optional}>
          <NumberInput value={waist} onChange={setWaist} unit="cm" min={30} max={250} label={text.waistLabel} />
        </Field>
      </div>
      <Button
        variant="primary"
        block
        disabled={!weight && !waist}
        onClick={async () => {
          await saveBody(day, { weightKg: weight, waistCm: waist });
          toast(common.saved);
          onClose();
        }}
      >
        {common.save}
      </Button>
    </Sheet>
  );
}

/** Change of the 7 day average compared with the 7 days before. */
function weightTrend(today: DayKey): number | undefined {
  const average = (from: DayKey, to: DayKey) => {
    const values = appData.value.body.filter((b) => b.weightKg && b.day >= from && b.day <= to).map((b) => b.weightKg!);
    return values.length ? sum(values) / values.length : undefined;
  };
  const now = average(addDays(today, -6), today);
  const before = average(addDays(today, -13), addDays(today, -7));
  return now !== undefined && before !== undefined ? now - before : undefined;
}

function BodyCard({ today, onOpen }: { today: DayKey; onOpen: () => void }) {
  const latest = [...appData.value.body].reverse().find((b) => b.weightKg);
  const trend = weightTrend(today);
  return (
    <button type="button" class="panel row body-card" onClick={onOpen}>
      <span class="item-icon">
        <Icon name="scale" />
      </span>
      <span class="grow">
        <span class="item-title">{latest?.weightKg ? `${num(latest.weightKg, 1)} kg` : text.weight}</span>
        <span class="item-sub">
          {trend !== undefined ? text.trend(`${trend > 0 ? '+' : ''}${num(trend, 1)} kg`) : latest ? relativeDay(latest.day, today) : text.weightTitle}
        </span>
      </span>
      <Icon name="plus" class="muted" />
    </button>
  );
}

function Week({ today, selected, onSelect }: { today: DayKey; selected: DayKey; onSelect: (d: DayKey) => void }) {
  const energy = derived.value.goals.energy;
  // No line to stay under for minors.
  const goal = energy.minor ? undefined : energy.kcal;
  const days = lastDays(today, 7).map((day) => ({ day, value: sumEntries(appData.value.food.filter((e) => e.day === day)).kcal }));
  const max = Math.max(goal ?? 0, ...days.map((d) => d.value), 1) * 1.1;
  return (
    <Section title={text.weekTitle}>
      <div class="panel week-bars">
        {goal && <i class="goal-line" style={{ bottom: `calc(${(goal / max).toFixed(3)} * 110px + 33px)` }} />}
        {days.map((d, i) => (
          <button
            key={d.day}
            type="button"
            class={d.day === selected ? 'on' : ''}
            onClick={() => onSelect(d.day)}
            aria-label={`${relativeDay(d.day, today)}: ${kcal(d.value)}`}
          >
            <span class="bar">
              <i style={{ height: `${((d.value / max) * 100).toFixed(1)}%`, animationDelay: `${i * 18}ms` }} />
            </span>
            <span class="tiny muted">{shortWeekday(d.day)}</span>
          </button>
        ))}
      </div>
    </Section>
  );
}

export function FoodPage() {
  const today = derived.value.today;
  const params = route.value.params;
  // Only a day picked on purpose is remembered, so "today" moves on after midnight.
  const [picked, setPicked] = useState<DayKey | undefined>(() => params.get('day') ?? undefined);
  const day = picked && picked < today ? picked : today;
  const setDay = (next: DayKey) => setPicked(next < today ? next : undefined);
  const [open, setOpen] = useState<Open | undefined>(() => {
    if (params.get('body')) return { kind: 'body' };
    return params.get('add') ? { kind: 'search', meal: (params.get('meal') as Meal) || mealAt(new Date()) } : undefined;
  });
  const close = () => {
    setOpen(undefined);
    // Otherwise coming back to this page would open the same sheet again.
    if (params.get('add') || params.get('body')) navigate('essen', { day: params.get('day') ?? undefined }, { replace: true });
  };

  useEffect(() => {
    if (profile.value.foodEnabled) void processBarcodeQueue();
    if (params.get('show') !== 'water') return;
    const timer = setTimeout(() => document.getElementById('water')?.scrollIntoView({ block: 'center' }), 80);
    return () => clearTimeout(timer);
  }, []);

  const water = sum(appData.value.water.filter((w) => w.day === day).map((w) => w.ml));
  const waterAndBody = (
    <>
      <div id="water">
        <WaterGlass day={day} ml={water} goal={derived.value.goalsOn(day).waterMl} />
      </div>
      <BodyCard today={today} onOpen={() => setOpen({ kind: 'body' })} />
    </>
  );

  // Water and weight stay reachable: daily quests ask for them even with the food part switched off.
  if (!profile.value.foodEnabled) {
    return (
      <Page title={text.title}>
        <Empty
          icon="food"
          title={text.disabled}
          action={<Button variant="primary" onClick={() => void saveProfile({ foodEnabled: true })}>{text.enable}</Button>}
        />
        {waterAndBody}
        {open?.kind === 'body' && <BodySheet day={day} onClose={close} />}
      </Page>
    );
  }

  const actions: [IconName, string, () => void][] = [
    ['search', text.search, () => setOpen({ kind: 'search', meal: mealAt(new Date()) })],
    ['bolt', text.quick, () => setOpen({ kind: 'quick', meal: mealAt(new Date()) })],
    ['plus', text.own, () => setOpen({ kind: 'own' })],
    ['star', text.templatesShort, () => setOpen({ kind: 'templates' })],
  ];

  return (
    <Page title={text.title}>
      <div class="day-switch row between">
        <IconButton icon="left" label={text.prevDay} onClick={() => setDay(addDays(day, -1))} />
        <label class="day-label">
          <span class="item-title">{relativeDay(day, today)}</span>
          <input
            type="date"
            value={day}
            max={today}
            aria-label={text.calendar}
            onInput={(e) => e.currentTarget.value && setDay(e.currentTarget.value)}
          />
        </label>
        <button type="button" class="icon-btn" aria-label={text.nextDay} disabled={day >= today} onClick={() => setDay(addDays(day, 1))}>
          <Icon name="right" />
        </button>
      </div>

      <Summary day={day} />

      <a class="hero forged slim scan-hero" href={href('scanner', { meal: mealAt(new Date()), day })}>
        <span class="scan-art" aria-hidden="true">
          <Icon name="barcode" size={34} />
          <i />
        </span>
        <span class="grow">
          <span class="hero-title small-title">{text.scan}</span>
          <span class="muted small">{text.scanSub}</span>
        </span>
        <Icon name="right" class="accent" />
      </a>
      <div class="grid-4">
        {actions.map(([icon, label, run]) => (
          <button key={icon} type="button" class="tile" onClick={run}>
            <Icon name={icon} />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {MEALS.map((meal) => (
        <MealBlock key={meal} meal={meal} day={day} onOpen={setOpen} />
      ))}

      {waterAndBody}
      <Week today={today} selected={day} onSelect={setDay} />

      {open?.kind === 'search' && <SearchSheet day={day} meal={open.meal} onClose={close} />}
      {open?.kind === 'quick' && <QuickSheet day={day} meal={open.meal} onClose={close} />}
      {open?.kind === 'own' && <CustomFoodSheet onClose={close} onSaved={(item) => setOpen({ kind: 'amount', item, meal: mealAt(new Date()) })} />}
      {open?.kind === 'amount' && <AmountSheet item={open.item} day={day} meal={open.meal} onClose={close} />}
      {open?.kind === 'entry' && open.entry.foodId === 'quick' && (
        <QuickSheet
          entry={open.entry}
          day={day}
          meal={open.entry.meal}
          onClose={close}
          onDelete={async () => {
            close();
            undoToast(common.deleted, await remove('food', open.entry.id));
          }}
        />
      )}
      {open?.kind === 'entry' && open.entry.foodId !== 'quick' && (
        <AmountSheet
          item={open.item}
          entry={open.entry}
          day={day}
          meal={open.entry.meal}
          onClose={close}
          onDelete={async () => {
            close();
            undoToast(common.deleted, await remove('food', open.entry.id));
          }}
        />
      )}
      {open?.kind === 'template' && <TemplateNameSheet meal={open.meal} day={day} onClose={close} />}
      {open?.kind === 'templates' && <TemplatesSheet day={day} onClose={close} />}
      {open?.kind === 'body' && <BodySheet day={day} onClose={close} />}
    </Page>
  );
}
