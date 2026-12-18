/** Writing to the shop state from the Schmiede: the goal (a free log line). Buying and equipping stay in data/shop.ts. */
import { profile } from '../../data/store';
import { saveProfile } from '../../data/repo';
import { toDayKey } from '../../domain/dates';
import { wishMarker } from '../../domain/shop-goal';

let queue: Promise<unknown> = Promise.resolve();

/** Picks the goal (or clears it with `undefined`). The newest line wins, older ones stay as harmless history. */
export function setWish(itemId: string | undefined): Promise<void> {
  const run = queue.then(async () => {
    const shop = profile.peek().shop ?? { log: [], equipped: {} };
    const now = Date.now();
    await saveProfile({ shop: { ...shop, log: [...shop.log, wishMarker(itemId, toDayKey(now), now)] } });
  });
  queue = run.catch(() => undefined);
  return run;
}
