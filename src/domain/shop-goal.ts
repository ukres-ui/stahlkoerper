/**
 * The goal in the Schmiede: what the player saves for. The player can pick one ("wish"); without a pick the next thing
 * within reach is suggested. A wish is stored as a free line in the shop log (id `wish:<id>`), the same trick the loot
 * chests use (`chest:...`): backup and sync already carry the log, old versions of the app read it as a line without a price.
 */
import type { DayKey, ShopEntry, ShopState } from './types';
import { addDays } from './dates';
import { ITEMS, itemById, ownedIds, type ShopItem } from './shop';
import { isForged } from './shop-collection';

export const WISH_PREFIX = 'wish:';
/** The marker that removes the wish. */
export const NO_WISH = 'none';

export const wishMarker = (itemId: string | undefined, day: DayKey, at: number): ShopEntry => ({
  id: `${WISH_PREFIX}${itemId ?? NO_WISH}`,
  day,
  at,
});

/** The picked goal: the newest wish line wins. Unknown, already owned or removed wishes count as none. */
export function currentWish(shop: ShopState | undefined): ShopItem | undefined {
  let newest: ShopEntry | undefined;
  for (const e of shop?.log ?? []) if (e.id.startsWith(WISH_PREFIX) && (!newest || e.at >= newest.at)) newest = e;
  if (!newest) return undefined;
  const item = itemById(newest.id.slice(WISH_PREFIX.length));
  if (!item || !item.slot || ownedIds(shop).has(item.id)) return undefined;
  return item;
}

export type GoalSource = 'wish' | 'next' | 'ready';

export interface Goal {
  item: ShopItem;
  /** `wish` was picked by the player, `next` is the cheapest look out of reach, `ready` is something the balance already covers. */
  source: GoalSource;
  /** Funken still missing, 0 when the balance covers the price. */
  missing: number;
  /** 0..1 */
  ratio: number;
  /** Ingredients of a recipe that are not owned yet. */
  blockedBy: ShopItem[];
}

const describe = (item: ShopItem, source: GoalSource, balance: number, owned: ReadonlySet<string>): Goal => ({
  item,
  source,
  missing: Math.max(0, item.price - balance),
  ratio: item.price > 0 ? Math.min(1, balance / item.price) : 1,
  blockedBy: (item.requires ?? []).map((id) => itemById(id)).filter((p): p is ShopItem => !!p && !owned.has(p.id)),
});

/**
 * The goal to show: the picked wish, else the cheapest look that is still out of reach, else (everything is affordable)
 * the most valuable one. Nothing when every look is owned. Forged things are only a goal when they were picked.
 */
export function pickGoal(shop: ShopState | undefined, balance: number): Goal | undefined {
  const owned = ownedIds(shop);
  const wish = currentWish(shop);
  if (wish) return describe(wish, 'wish', balance, owned);
  const open = ITEMS.filter((i) => i.slot && !isForged(i) && !owned.has(i.id));
  const ahead = open.filter((i) => i.price > balance).sort((a, b) => a.price - b.price)[0];
  if (ahead) return describe(ahead, 'next', balance, owned);
  const best = open.sort((a, b) => b.price - a.price)[0];
  return best ? describe(best, 'ready', balance, owned) : undefined;
}

/** Funken per day over the last `window` days (days without training count as zero), for the "at your pace" estimate. */
export function funkenPerDay(byDay: ReadonlyMap<DayKey, number>, today: DayKey, window = 14): number {
  let sum = 0;
  for (let i = 0; i < window; i++) sum += byDay.get(addDays(today, -i)) ?? 0;
  return sum / window;
}

/** Days until `missing` Funken are earned at that pace, `undefined` when there is no pace to speak of. */
export function daysToEarn(missing: number, perDay: number): number | undefined {
  if (missing <= 0 || perDay < 1) return undefined;
  return Math.max(1, Math.ceil(missing / perDay));
}
