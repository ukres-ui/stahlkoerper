/** What the Schmiede pages need to know about the player, read while rendering (it follows the signals). */
import { derived, profile } from '../../data/store';
import { MAX_SHIELDS_HELD, equippedId, itemById, ownedIds, type ShopItem } from '../../domain/shop';
import { LOOK_BENCHES, benchOf, isForged } from '../../domain/shop-collection';
import { currentWish, daysToEarn, funkenPerDay } from '../../domain/shop-goal';
import type { ShopSlot, ShopState } from '../../domain/types';

/** `worn` is on, `owned` is in the collection, `buy` can be bought now, `poor` costs more than the balance, `locked` waits for ingredients, `full` is the shield at its limit. */
export type ItemState = 'worn' | 'owned' | 'buy' | 'poor' | 'locked' | 'full';

export interface ShopView {
  shop: ShopState | undefined;
  balance: number;
  shields: number;
  owned: ReadonlySet<string>;
  worn: Record<ShopSlot, string>;
  wish: ShopItem | undefined;
  /** Funken per day over the last two weeks. */
  pace: number;
  stateOf: (item: ShopItem) => ItemState;
  /** Days to earn `missing` Funken at the current pace. */
  daysFor: (missing: number) => number | undefined;
}

export function shopView(): ShopView {
  const d = derived.value;
  const shop = profile.value.shop;
  const owned = ownedIds(shop);
  const balance = d.funken.balance;
  const shields = d.streak.shields;
  const worn = Object.fromEntries(LOOK_BENCHES.map((slot) => [slot, equippedId(shop, slot)])) as Record<
    ShopSlot,
    string
  >;
  const pace = funkenPerDay(d.funken.byDay, d.today);
  const stateOf = (item: ShopItem): ItemState => {
    if (!item.slot) return shields >= MAX_SHIELDS_HELD ? 'full' : balance >= item.price ? 'buy' : 'poor';
    if (worn[item.slot] === item.id) return 'worn';
    if (owned.has(item.id)) return 'owned';
    if (isForged(item) && item.requires?.some((id) => !owned.has(id))) return 'locked';
    return balance >= item.price ? 'buy' : 'poor';
  };
  return {
    shop,
    balance,
    shields,
    owned,
    worn,
    wish: currentWish(shop),
    pace,
    stateOf,
    daysFor: (missing) => daysToEarn(missing, pace),
  };
}

/** The item behind an id, for the pages (they only ever hold ids that exist). */
export const itemOf = (id: string): ShopItem => itemById(id)!;
export { benchOf };
