/** Chests: which are still closed, and opening them. Opening only adds lines to the shop log, one after the other. */
import { derived, profile } from '../../data/store';
import { saveProfile } from '../../data/repo';
import { toDayKey } from '../../domain/dates';
import { earnedChests, needsSwap, openMarker, openedChests, payout, rollChest, type Chest, type Loot } from '../../domain/loot';
import { MAX_SHIELDS_HELD, ownedIds } from '../../domain/shop';
import type { ShopEntry } from '../../domain/types';

/** The welcome chest first, then newest first: today's chest is the one the player is looking for. Call it while rendering. */
export function closedChests(): Chest[] {
  const d = derived.value;
  const opened = openedChests(profile.value.shop?.log ?? []);
  const closed = earnedChests(d.xp.entries, d.today)
    .filter((c) => !opened.has(c.id))
    .reverse();
  return [...closed.filter((c) => c.kind === 'welcome'), ...closed.filter((c) => c.kind !== 'welcome')];
}

let queue: Promise<unknown> = Promise.resolve();

function append(make: (log: ShopEntry[]) => ShopEntry[]): Promise<void> {
  const run = queue.then(async () => {
    const shop = profile.peek().shop ?? { log: [], equipped: {} };
    const added = make(shop.log);
    if (added.length) await saveProfile({ shop: { ...shop, log: [...shop.log, ...added] } });
  });
  queue = run.catch(() => undefined);
  return run;
}

export interface Opening extends Loot {
  chest: Chest;
  swapped: boolean;
}

/** Opens the chests that are still closed and returns what they paid. */
export async function openChests(chests: readonly Chest[]): Promise<Opening[]> {
  const results: Opening[] = [];
  await append((log) => {
    const opened = openedChests(log);
    const owned = ownedIds({ log, equipped: {} });
    let shields = derived.peek().streak.shields;
    const now = Date.now();
    return chests
      .filter((c) => !opened.has(c.id))
      .map((chest, i) => {
        const roll = rollChest(chest.id);
        const swapped = needsSwap(roll, shields, MAX_SHIELDS_HELD, owned);
        const paid = payout(chest.id, swapped);
        if (paid.bonus?.type === 'shield') shields++;
        if (paid.bonus?.type === 'title') owned.add(paid.bonus.id);
        results.push({ chest, swapped, ...paid });
        return openMarker(chest.id, swapped, toDayKey(now), now + i);
      });
  });
  return results;
}
