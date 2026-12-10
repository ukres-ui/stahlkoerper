/**
 * Open Food Facts client (chapter 8.2). Only the barcode number or the search words are sent.
 * Data is licensed under the Open Database License (ODbL).
 */
import type { Per100 } from '../domain/types';
import { barcodeVariants } from '../domain/barcode';
import { isImplausibleFood, kjToKcal } from '../domain/nutrition';
import { amountUnit, isWater, isWaterCategory, productAmounts, type AmountUnit } from '../domain/quantity';
import { round } from '../domain/util';

/** The same database under two names: the second one is asked when the first does not answer. */
const HOSTS = ['https://world.openfoodfacts.org', 'https://de.openfoodfacts.org'] as const;
/** Only what the app shows, so the answer stays small on a weak connection. */
const FIELDS = [
  'code',
  'product_name',
  'product_name_de',
  'generic_name_de',
  'generic_name',
  'brands',
  'quantity',
  'product_quantity',
  'product_quantity_unit',
  'serving_size',
  'serving_quantity',
  'serving_quantity_unit',
  'categories_tags',
  'nutriments',
  'image_front_small_url',
].join(',');
const LOOKUP_TIMEOUT_MS = 5000;
const SEARCH_TIMEOUT_MS = 10_000;
/** Spellings of one code that are asked one after the other. */
const MAX_SPELLINGS = 3;

export interface OffProduct {
  barcode: string;
  name: string;
  brand?: string;
  per100: Per100;
  servingG?: number;
  packageG?: number;
  /** Set for drinks only. */
  unit?: AmountUnit;
  water?: boolean;
  imageUrl?: string;
  implausible: boolean;
}

/** What is known about a product without usable nutrition values; prefills the own entry. */
export interface OffPartial {
  name?: string;
  brand?: string;
  packageG?: number;
  unit?: AmountUnit;
}

export type OffResult =
  | { status: 'found'; product: OffProduct }
  | ({ status: 'incomplete'; barcode: string } & OffPartial)
  | { status: 'notFound'; barcode: string }
  | { status: 'offline'; barcode: string };

type Raw = Record<string, unknown>;

const num = (v: unknown): number | undefined => {
  const n = typeof v === 'string' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : undefined;
};
const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
const tags = (v: unknown): string[] => (Array.isArray(v) ? v.filter((t): t is string => typeof t === 'string') : []);

const brandOf = (raw: Raw) => text(raw.brands)?.split(',')[0]?.trim().slice(0, 60);
const nameOf = (raw: Raw) =>
  (
    text(raw.product_name_de) ??
    text(raw.product_name) ??
    text(raw.generic_name_de) ??
    text(raw.generic_name) ??
    brandOf(raw)
  )?.slice(0, 120);

/** Values per 100 g or ml; where only values per serving are on file, they are converted. */
function readPer100(nutriments: Raw, servingAmount: number | undefined): Per100 | undefined {
  const scale = servingAmount ? 100 / servingAmount : undefined;
  const value = (key: string) => {
    const direct = num(nutriments[`${key}_100g`]);
    if (direct !== undefined) return direct;
    const perServing = scale ? num(nutriments[`${key}_serving`]) : undefined;
    return perServing === undefined ? undefined : perServing * scale!;
  };
  const kj = value('energy');
  const kcal = value('energy-kcal') ?? (kj !== undefined ? kjToKcal(kj) : undefined);
  if (kcal === undefined) return undefined;
  const optional = (key: string) => {
    const v = value(key);
    return v === undefined ? undefined : round(v, 2);
  };
  return {
    kcal: round(kcal),
    protein: round(value('proteins') ?? 0, 1),
    carbs: round(value('carbohydrates') ?? 0, 1),
    fat: round(value('fat') ?? 0, 1),
    sugar: optional('sugars'),
    fiber: optional('fiber'),
    salt: optional('salt'),
  };
}

function partial(raw: Raw): OffPartial {
  const amounts = productAmounts(raw);
  const unit = amountUnit(amounts.unit, tags(raw.categories_tags), undefined);
  return {
    name: nameOf(raw),
    brand: brandOf(raw),
    packageG: amounts.packageAmount,
    unit: unit === 'ml' ? unit : undefined,
  };
}

export function mapProduct(raw: Raw): OffProduct | undefined {
  const name = nameOf(raw);
  const code = text(raw.code);
  if (!name || !code) return undefined;
  const categories = tags(raw.categories_tags);
  const amounts = productAmounts(raw);
  // Water is often entered without any nutrition values.
  const per100 =
    readPer100((raw.nutriments ?? {}) as Raw, amounts.servingAmount) ??
    (isWaterCategory(categories) ? { kcal: 0, protein: 0, carbs: 0, fat: 0 } : undefined);
  if (!per100) return undefined;
  const unit = amountUnit(amounts.unit, categories, per100.kcal);
  const image = text(raw.image_front_small_url);
  return {
    barcode: code,
    name,
    brand: brandOf(raw),
    per100,
    servingG: amounts.servingAmount,
    packageG: amounts.packageAmount,
    unit: unit === 'ml' ? unit : undefined,
    water: (unit === 'ml' && isWater({ name, per100, categories })) || undefined,
    imageUrl: image?.startsWith('https://images.openfoodfacts.org/') ? image : undefined,
    implausible: isImplausibleFood(per100),
  };
}

export type JsonGetter = (url: string, timeoutMs: number) => Promise<{ status: number; body?: Raw }>;

const getJson: JsonGetter = async (url, timeoutMs) => {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: { Accept: 'application/json' },
  });
  if (response.status === 404) return { status: 404 };
  if (!response.ok) throw new Error(`off-${response.status}`);
  return { status: response.status, body: (await response.json()) as Raw };
};

/**
 * Looks a barcode up: each spelling of the code in turn, and for each the second host when the first
 * fails or is too slow. `get` is replaceable for the simulation.
 */
export async function lookupBarcode(barcode: string, get: JsonGetter = getJson): Promise<OffResult> {
  const codes = barcodeVariants(barcode).slice(0, MAX_SPELLINGS);
  if (!codes.length) return { status: 'notFound', barcode };
  let incomplete: OffPartial | undefined;
  /** The host that answered last is asked first for the next spelling. */
  let first = 0;

  for (const code of codes) {
    let answer: { status: number; body?: Raw } | undefined;
    for (let i = 0; i < HOSTS.length && !answer; i++) {
      const host = (first + i) % HOSTS.length;
      try {
        answer = await get(`${HOSTS[host]}/api/v2/product/${code}.json?fields=${FIELDS}`, LOOKUP_TIMEOUT_MS);
        first = host;
      } catch {
        /* next host */
      }
    }
    // No host reachable: more spellings would only make the wait longer.
    if (!answer) return incomplete ? { status: 'incomplete', barcode, ...incomplete } : { status: 'offline', barcode };
    const { status, body } = answer;
    if (status === 404 || !body || body.status === 0 || !body.product) continue;
    // Keep the scanned spelling, so the product is found on this device under exactly this code.
    const raw = { ...(body.product as Raw), code: barcode };
    const product = mapProduct(raw);
    if (product) return { status: 'found', product };
    incomplete ??= partial(raw);
  }
  return incomplete ? { status: 'incomplete', barcode, ...incomplete } : { status: 'notFound', barcode };
}

/** Name search. Version 2 of the API cannot search by name, so the older endpoint is used. */
export async function searchProducts(query: string): Promise<OffProduct[]> {
  const params = new URLSearchParams({
    search_terms: query,
    search_simple: '1',
    action: 'process',
    json: '1',
    page_size: '20',
    fields: FIELDS,
    lc: 'de',
  });
  const { body } = await getJson(`${HOSTS[0]}/cgi/search.pl?${params}`, SEARCH_TIMEOUT_MS);
  const products = Array.isArray(body?.products) ? (body.products as Raw[]) : [];
  return products.map(mapProduct).filter((p): p is OffProduct => !!p);
}
