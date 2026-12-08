/**
 * Open Food Facts client (chapter 8.2). Only the barcode number or the search words are sent.
 * Data is licensed under the Open Database License (ODbL).
 */
import type { Per100 } from '../domain/types';
import { isImplausibleFood, kjToKcal } from '../domain/nutrition';
import { round } from '../domain/util';

const HOST = 'https://world.openfoodfacts.org';
const FIELDS = 'code,product_name,product_name_de,brands,quantity,serving_size,serving_quantity,nutriments,image_front_small_url';

export interface OffProduct {
  barcode: string;
  name: string;
  brand?: string;
  per100: Per100;
  servingG?: number;
  imageUrl?: string;
  implausible: boolean;
}

export type OffResult =
  | { status: 'found'; product: OffProduct }
  | { status: 'incomplete'; barcode: string; name?: string; brand?: string }
  | { status: 'notFound'; barcode: string }
  | { status: 'offline'; barcode: string };

type Raw = Record<string, unknown>;

const num = (v: unknown): number | undefined => {
  const n = typeof v === 'string' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : undefined;
};
const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);

export function mapProduct(raw: Raw): OffProduct | undefined {
  const nutriments = (raw.nutriments ?? {}) as Raw;
  const kj = num(nutriments.energy_100g);
  const kcal = num(nutriments['energy-kcal_100g']) ?? (kj !== undefined ? kjToKcal(kj) : undefined);
  const name = text(raw.product_name_de) ?? text(raw.product_name);
  const code = text(raw.code);
  if (kcal === undefined || !name || !code) return undefined;
  const optional = (key: string) => {
    const v = num(nutriments[key]);
    return v === undefined ? undefined : round(v, 2);
  };
  const per100: Per100 = {
    kcal: round(kcal),
    protein: round(num(nutriments.proteins_100g) ?? 0, 1),
    carbs: round(num(nutriments.carbohydrates_100g) ?? 0, 1),
    fat: round(num(nutriments.fat_100g) ?? 0, 1),
    sugar: optional('sugars_100g'),
    fiber: optional('fiber_100g'),
    salt: optional('salt_100g'),
  };
  const serving = num(raw.serving_quantity);
  const image = text(raw.image_front_small_url);
  return {
    barcode: code,
    name: name.slice(0, 120),
    brand: text(raw.brands)?.split(',')[0]?.slice(0, 60),
    per100,
    servingG: serving && serving > 0 && serving < 2000 ? round(serving) : undefined,
    imageUrl: image?.startsWith('https://images.openfoodfacts.org/') ? image : undefined,
    implausible: isImplausibleFood(per100),
  };
}

async function getJson(url: string): Promise<{ status: number; body?: Raw }> {
  const response = await fetch(url, { signal: AbortSignal.timeout(10_000), headers: { Accept: 'application/json' } });
  if (response.status === 404) return { status: 404 };
  if (!response.ok) throw new Error(`off-${response.status}`);
  return { status: response.status, body: (await response.json()) as Raw };
}

export async function lookupBarcode(barcode: string): Promise<OffResult> {
  if (!/^\d{6,14}$/.test(barcode)) return { status: 'notFound', barcode };
  try {
    const { status, body } = await getJson(`${HOST}/api/v2/product/${barcode}.json?fields=${FIELDS}`);
    if (status === 404 || !body || body.status === 0 || !body.product) return { status: 'notFound', barcode };
    const raw = { code: barcode, ...(body.product as Raw) };
    const product = mapProduct(raw);
    if (product) return { status: 'found', product };
    const p = body.product as Raw;
    return { status: 'incomplete', barcode, name: text(p.product_name_de) ?? text(p.product_name), brand: text(p.brands) };
  } catch {
    return { status: 'offline', barcode };
  }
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
  const { body } = await getJson(`${HOST}/cgi/search.pl?${params}`);
  const products = Array.isArray(body?.products) ? (body.products as Raw[]) : [];
  return products.map(mapProduct).filter((p): p is OffProduct => !!p);
}
