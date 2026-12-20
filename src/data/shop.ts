/** Buying and equipping in the Schmiede. The balance itself is computed (domain/shop.ts), only the purchases are stored. */
import { derived, profile, refresh } from './store';
import { saveProfile } from './repo';
import { canBuy, itemById, type BuyResult } from '../domain/shop';
import { toDayKey } from '../domain/dates';
import type { ShopSlot, ShopState } from '../domain/types';

let working = false;

const current = (): ShopState => profile.peek().shop ?? { log: [], equipped: {} };

export async function buyItem(id: string): Promise<BuyResult> {
  if (working) return 'unknown';
  const item = itemById(id);
  if (!item) return 'unknown';
  working = true;
  try {
    // Check against what is stored right now, not a copy that may be a step behind (a sync or an earlier purchase):
    // the price is compared with the balance computed from the fresh data, and the new log is built on the fresh log.
    await refresh().catch(() => undefined);
    const d = derived.peek();
    const shop = current();
    const result = canBuy(shop, id, d.funken.balance, d.streak.shields);
    if (result !== 'ok') return result;
    const now = Date.now();
    const next: ShopState = {
      log: [...shop.log, { id, day: toDayKey(now), at: now }],
      // A new look is put on right away, a shield is just stocked.
      equipped: item.slot ? { ...shop.equipped, [item.slot]: id } : shop.equipped,
    };
    await saveProfile({ shop: next });
    return 'ok';
  } finally {
    working = false;
  }
}

export async function equipItem(slot: ShopSlot, id: string): Promise<void> {
  const shop = current();
  await saveProfile({ shop: { ...shop, equipped: { ...shop.equipped, [slot]: id } } });
}
