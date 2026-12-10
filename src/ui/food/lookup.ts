/** Finds the product for a barcode: this device first, then remembered answers, then the network. */
import { profile } from '../../data/store';
import { findByBarcode, getMeta, queueBarcode, setMeta } from '../../data/repo';
import { barcodeVariants, cacheGet, cachePut, type BarcodeCache } from '../../domain/barcode';
import type { FoodItem } from '../../domain/types';
import { lookupBarcode, type OffPartial, type OffProduct } from '../../services/off';

const CACHE_KEY = 'barcodeCache';

/** A remembered answer: the product, or what was known when it could not be used. */
type Cached = { product: OffProduct } | { partial: OffPartial; incomplete: boolean };

export type MissReason = 'notFound' | 'incomplete' | 'lookupOff' | 'offline';

export type Resolved =
  { kind: 'found'; item: FoodItem } | ({ kind: 'missing'; code: string; reason: MissReason } & OffPartial);

export function offToFood(p: OffProduct): FoodItem {
  return {
    id: `off:${p.barcode}`,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    name: p.name,
    brand: p.brand,
    barcode: p.barcode,
    per100: p.per100,
    servingG: p.servingG,
    packageG: p.packageG,
    unit: p.unit,
    water: p.water,
    imageUrl: p.imageUrl,
    source: 'off',
    implausible: p.implausible,
  };
}

async function remember(code: string, value: Cached): Promise<void> {
  try {
    await setMeta(
      CACHE_KEY,
      cachePut(await getMeta<BarcodeCache<Cached>>(CACHE_KEY), code, value, Date.now(), 'partial' in value),
    );
  } catch {
    /* the cache is a convenience only */
  }
}

export async function resolveBarcode(code: string): Promise<Resolved> {
  const spellings = barcodeVariants(code);
  // Own and already used products, under any spelling of the code.
  for (const spelling of spellings) {
    const local = await findByBarcode(spelling);
    if (local && !local.deletedAt) return { kind: 'found', item: local };
  }
  if (!profile.value.offLookup) return { kind: 'missing', code, reason: 'lookupOff' };

  const cached = cacheGet(
    await getMeta<BarcodeCache<Cached>>(CACHE_KEY).catch(() => undefined),
    spellings,
    Date.now(),
  )?.value;
  if (cached && 'product' in cached) return { kind: 'found', item: offToFood(cached.product) };

  // Without network the answer is known at once; the code is looked up later.
  if (!navigator.onLine) {
    await queueBarcode(code);
    return { kind: 'missing', code, reason: 'offline', ...cached?.partial };
  }
  if (cached)
    return { kind: 'missing', code, reason: cached.incomplete ? 'incomplete' : 'notFound', ...cached.partial };

  const result = await lookupBarcode(code);
  if (result.status === 'found') {
    void remember(code, { product: result.product });
    return { kind: 'found', item: offToFood(result.product) };
  }
  if (result.status === 'offline') {
    await queueBarcode(code);
    return { kind: 'missing', code, reason: 'offline' };
  }
  const incomplete = result.status === 'incomplete';
  const known: OffPartial = incomplete
    ? { name: result.name, brand: result.brand, packageG: result.packageG, unit: result.unit }
    : {};
  void remember(code, { partial: known, incomplete });
  return { kind: 'missing', code, reason: incomplete ? 'incomplete' : 'notFound', ...known };
}
