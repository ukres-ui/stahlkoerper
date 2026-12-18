/**
 * The Schmiede as a collection: which things exist per kind, how many of them are owned, and the recipes (forged things)
 * with their state. Pure functions over the shop state, nothing is stored here.
 */
import type { ShopSlot, ShopState } from './types';
import { ITEMS, itemById, ownedIds, type ShopItem } from './shop';

/** A workbench is a kind of thing. The shield has no slot, it is "Nützliches". */
export type Bench = ShopSlot | 'shield';

/** The kinds of looks, in the order they are shown. */
export const LOOK_BENCHES: readonly ShopSlot[] = ['accent', 'flame', 'confetti', 'sound', 'title'];

export const isForged = (item: ShopItem): boolean => (item.requires?.length ?? 0) > 0;
export const benchOf = (item: ShopItem): Bench => item.slot ?? 'shield';

/** What the shop sells directly (no recipe) of one kind. */
export const shopItems = (bench: Bench): ShopItem[] => ITEMS.filter((i) => benchOf(i) === bench && !isForged(i));
/** What only the Schmiede makes. */
export const forgedItems = (): ShopItem[] => ITEMS.filter(isForged);
/** Everything of one kind that can be collected, bought or forged. */
export const lookItems = (bench: ShopSlot): ShopItem[] => ITEMS.filter((i) => i.slot === bench);

export interface BenchCount {
  bench: ShopSlot;
  owned: number;
  total: number;
}

export interface CollectionCount {
  owned: number;
  total: number;
  benches: BenchCount[];
}

/** How many looks are owned, in total and per kind. The "Standard" of each kind is not counted, the shield is no look. */
export function collection(shop: ShopState | undefined): CollectionCount {
  const owned = ownedIds(shop);
  const benches = LOOK_BENCHES.map((bench) => {
    const items = lookItems(bench);
    return { bench, owned: items.filter((i) => owned.has(i.id)).length, total: items.length };
  });
  return { owned: benches.reduce((n, b) => n + b.owned, 0), total: benches.reduce((n, b) => n + b.total, 0), benches };
}

/** `done` forged, `ready` can be forged now, `poor` ingredients are there but the Funken are not, `locked` an ingredient is missing. */
export type RecipeState = 'done' | 'ready' | 'poor' | 'locked';

export interface Recipe {
  item: ShopItem;
  parts: ShopItem[];
  /** Ingredients not owned yet. */
  missing: ShopItem[];
  state: RecipeState;
  /** Funken still missing for the price (0 when enough). */
  short: number;
}

const ORDER: Record<RecipeState, number> = { ready: 0, poor: 1, locked: 2, done: 3 };

export function recipes(shop: ShopState | undefined, balance: number): Recipe[] {
  const owned = ownedIds(shop);
  const list = forgedItems().map((item): Recipe => {
    const parts = (item.requires ?? []).map((id) => itemById(id)).filter((p): p is ShopItem => !!p);
    const missing = parts.filter((p) => !owned.has(p.id));
    const short = Math.max(0, item.price - balance);
    const state: RecipeState = owned.has(item.id) ? 'done' : missing.length ? 'locked' : short ? 'poor' : 'ready';
    return { item, parts, missing, state, short };
  });
  // Stable: the catalogue order is kept inside each group.
  return list
    .map((r, i) => ({ r, i }))
    .sort((a, b) => ORDER[a.r.state] - ORDER[b.r.state] || a.i - b.i)
    .map(({ r }) => r);
}
