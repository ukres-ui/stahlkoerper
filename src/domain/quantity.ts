/**
 * Package and serving sizes as they are written on products ("1,5 L", "6 x 330 ml", "400 g e"),
 * plus the rules that tell drinks and plain water apart.
 */
import { normalize } from './food-search';
import type { Per100 } from './types';
import { round } from './util';

/** Amounts are stored in grams or, for drinks, in millilitres. */
export type AmountUnit = 'g' | 'ml';

export interface Quantity {
  /** Whole amount in g or ml. */
  amount: number;
  unit: AmountUnit;
  /** Multipack: number of pieces and the size of one. */
  count?: number;
  each?: number;
}

export const QUANTITY = {
  maxPackage: 30_000,
  maxServing: 3_000,
  /** A package up to this size is usually eaten or drunk in one go. */
  onePersonG: 250,
  onePersonMl: 600,
  glassMl: 250,
  defaultG: 100,
  /** Drinks without any size on file count as drinks only below this energy (powders lie far above). */
  drinkMaxKcal: 120,
  waterMaxKcal: 2,
} as const;

/** Written unit, its base unit and the factor to it. Longer names first inside the pattern below. */
const UNITS: Record<string, readonly [AmountUnit, number]> = {
  mg: ['g', 0.001],
  g: ['g', 1],
  gr: ['g', 1],
  gram: ['g', 1],
  grams: ['g', 1],
  gramm: ['g', 1],
  gramme: ['g', 1],
  grammes: ['g', 1],
  kg: ['g', 1000],
  kilo: ['g', 1000],
  kilogramm: ['g', 1000],
  oz: ['g', 28.35],
  lb: ['g', 453.6],
  lbs: ['g', 453.6],
  ml: ['ml', 1],
  cl: ['ml', 10],
  dl: ['ml', 100],
  l: ['ml', 1000],
  lt: ['ml', 1000],
  ltr: ['ml', 1000],
  liter: ['ml', 1000],
  litre: ['ml', 1000],
  litres: ['ml', 1000],
  litro: ['ml', 1000],
  floz: ['ml', 29.57],
};
const IMPERIAL = new Set(['oz', 'lb', 'lbs', 'floz']);

const NUMBER = String.raw`(\d+(?:[.,]\d+)?)`;
const UNIT = String.raw`(fl\.?\s*oz|${Object.keys(UNITS)
  .sort((a, b) => b.length - a.length)
  .join('|')})\.?(?![a-zäöüéèà])`;
const SINGLE = new RegExp(String.raw`${NUMBER}\s*${UNIT}`, 'g');
const MULTI = new RegExp(
  String.raw`(\d+)\s*(?:x|(?:stück|stueck|stk\.?|st\.?|dosen|flaschen|pcs)\s*(?:à|a|je|zu)|à)\s*${NUMBER}\s*${UNIT}`,
);
const MULTI_AFTER = new RegExp(String.raw`${NUMBER}\s*${UNIT}\s*x\s*(\d+)(?![.,]?\d*\s*[a-z])`);

const unitOf = (written: string) => UNITS[written.replace(/[.\s]/g, '')];

function toNumber(written: string, factor: number): number {
  // "1.000 g" and "1,000 ml" are thousands, "0,330 l" is a decimal.
  if (factor <= 1 && /^[1-9]\d{0,2}[.,]\d{3}$/.test(written)) return Number(written.replace(/[.,]/, ''));
  return Number(written.replace(',', '.'));
}

const tidy = (value: number) => (value >= 20 ? Math.round(value) : round(value, 1));

function amountOf(written: string, unit: string): { amount: number; unit: AmountUnit; imperial: boolean } | undefined {
  const known = unitOf(unit);
  if (!known) return undefined;
  const amount = toNumber(written, known[1]) * known[1];
  if (!Number.isFinite(amount) || amount <= 0) return undefined;
  return { amount, unit: known[0], imperial: IMPERIAL.has(unit.replace(/[.\s]/g, '')) };
}

/** Reads a size text. Undefined when no amount with a unit is in it. */
export function parseQuantity(input: unknown): Quantity | undefined {
  if (typeof input !== 'string') return undefined;
  const text = input.toLowerCase().replace(/[×*✕]/g, 'x').replace(/\s+/g, ' ').trim();
  if (!text) return undefined;

  let count: number | undefined;
  let piece: ReturnType<typeof amountOf>;
  const multi = MULTI.exec(text);
  const after = multi ? null : MULTI_AFTER.exec(text);
  if (multi) {
    count = Number(multi[1]);
    piece = amountOf(multi[2]!, multi[3]!);
  } else if (after) {
    count = Number(after[3]);
    piece = amountOf(after[1]!, after[2]!);
  }
  if (count && count > 1 && count <= 100 && piece) {
    const amount = tidy(count * piece.amount);
    if (amount > QUANTITY.maxPackage) return undefined;
    return { amount, unit: piece.unit, count, each: tidy(piece.amount) };
  }

  const singles = [...text.matchAll(SINGLE)]
    .map((m) => amountOf(m[1]!, m[2]!))
    .filter((s): s is NonNullable<typeof s> => !!s);
  // "12 fl oz (355 ml)": the metric figure is the exact one.
  const best = singles.find((s) => !s.imperial) ?? singles[0];
  if (!best || best.amount > QUANTITY.maxPackage) return undefined;
  return { amount: tidy(best.amount), unit: best.unit };
}

/** The size fields of an Open Food Facts product. */
export interface RawAmounts {
  quantity?: unknown;
  product_quantity?: unknown;
  product_quantity_unit?: unknown;
  serving_size?: unknown;
  serving_quantity?: unknown;
  serving_quantity_unit?: unknown;
}

export interface ProductAmounts {
  /** Undefined when no field names a unit. */
  unit?: AmountUnit;
  packageAmount?: number;
  servingAmount?: number;
  count?: number;
  each?: number;
}

const positive = (v: unknown): number | undefined => {
  const n = typeof v === 'string' ? Number(v.replace(',', '.')) : v;
  return typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : undefined;
};
const baseUnit = (v: unknown): AmountUnit | undefined =>
  typeof v === 'string' ? unitOf(v.toLowerCase().trim())?.[0] : undefined;

export function productAmounts(raw: RawAmounts): ProductAmounts {
  const written = parseQuantity(raw.quantity);
  const servingText = parseQuantity(raw.serving_size);
  // The numeric fields are already converted to g or ml by Open Food Facts.
  let pack = positive(raw.product_quantity) ?? written?.amount;
  let serving = positive(raw.serving_quantity) ?? servingText?.amount;
  // The package text is the most reliable hint for the unit: servings of drinks are often entered in grams.
  const unit =
    written?.unit ?? baseUnit(raw.product_quantity_unit) ?? servingText?.unit ?? baseUnit(raw.serving_quantity_unit);

  if (pack !== undefined) pack = pack > QUANTITY.maxPackage ? undefined : tidy(pack);
  if (serving !== undefined) serving = serving > QUANTITY.maxServing ? undefined : tidy(serving);

  let count: number | undefined;
  let each: number | undefined;
  if (written?.count && written.each && (!pack || Math.abs(written.amount - pack) <= pack * 0.02)) {
    count = written.count;
    each = written.each;
    pack ??= written.amount;
    // One can or cup is the natural portion of a multipack, unless a clearly smaller serving is given.
    if (!serving || unit === 'ml' || serving >= each * 0.9) serving = each;
  }
  // A serving as large as the package (or larger) is no extra choice.
  if (pack && serving && serving >= pack * 0.98) serving = undefined;
  return { unit, packageAmount: pack, servingAmount: serving, count, each };
}

const hasTag = (categories: readonly string[], names: readonly string[]) =>
  categories.some((c) => names.includes(c.replace(/^[a-z]{2}:/, '')));

const DRINK_TAGS = [
  'beverages',
  'waters',
  'sodas',
  'juices-and-nectars',
  'fruit-juices',
  'milks',
  'plant-based-milk-alternatives',
  'energy-drinks',
  'iced-teas',
  'beers',
];
const WATER_TAGS = [
  'waters',
  'mineral-waters',
  'spring-waters',
  'natural-mineral-waters',
  'carbonated-waters',
  'carbonated-mineral-waters',
  'non-carbonated-waters',
  'still-mineral-waters',
  'drinking-water',
  'table-waters',
];
// Any word ending in "wasser" counts: the energy check above already rules out coconut water and the like.
const WATER_WORD = /(^| )(water|eau|acqua|agua|aqua|sprudel|selters)( |$)|wasser( |$)/;

export const isWaterCategory = (categories: readonly string[]) => hasTag(categories, WATER_TAGS);

/** Unit used for a product: the one on file, otherwise millilitres for low-energy drinks. */
export function amountUnit(
  unit: AmountUnit | undefined,
  categories: readonly string[],
  kcal: number | undefined,
): AmountUnit {
  if (unit) return unit;
  return hasTag(categories, DRINK_TAGS) && (kcal ?? 0) <= QUANTITY.drinkMaxKcal ? 'ml' : 'g';
}

/** Plain water: no energy, and either filed under waters or named like one. */
export function isWater(item: {
  name: string;
  per100: Pick<Per100, 'kcal' | 'carbs' | 'protein' | 'fat'>;
  categories?: readonly string[];
}): boolean {
  const { kcal, carbs, protein, fat } = item.per100;
  if (kcal > QUANTITY.waterMaxKcal || carbs > 0.5 || protein > 0.5 || fat > 0.5) return false;
  if (item.categories && isWaterCategory(item.categories)) return true;
  return WATER_WORD.test(normalize(item.name));
}

export type AmountPick = 'pack' | 'portion' | 'custom';

/** Which quick choice a given amount belongs to. */
export function pickFor(amount: number | undefined, sizes: { packageG?: number; servingG?: number }): AmountPick {
  if (amount !== undefined && amount === sizes.packageG) return 'pack';
  if (amount !== undefined && amount === sizes.servingG) return 'portion';
  return 'custom';
}

/** The amount that is most likely meant, so one tap is enough in the usual case. */
export function suggestAmount(o: { packageG?: number; servingG?: number; unit?: AmountUnit; last?: number }): {
  pick: AmountPick;
  amount: number;
} {
  const { packageG, servingG, last } = o;
  const drink = o.unit === 'ml';
  if (last) return { pick: pickFor(last, o), amount: last };
  if (packageG && servingG)
    return packageG <= servingG * 1.5 ? { pick: 'pack', amount: packageG } : { pick: 'portion', amount: servingG };
  if (servingG) return { pick: 'portion', amount: servingG };
  if (packageG && packageG <= (drink ? QUANTITY.onePersonMl : QUANTITY.onePersonG))
    return { pick: 'pack', amount: packageG };
  return { pick: 'custom', amount: drink ? QUANTITY.glassMl : QUANTITY.defaultG };
}
