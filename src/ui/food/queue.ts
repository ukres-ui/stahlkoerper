/** Barcodes scanned without network are looked up later. */
import { profile } from '../../data/store';
import { dropQueued, findByBarcode, queuedBarcodes, saveFood } from '../../data/repo';
import { scanner } from '../../i18n/de';
import { lookupBarcode } from '../../services/off';
import { toast } from '../components/overlay';
import { offToFood } from './sheets';

let running = false;

export async function processBarcodeQueue(): Promise<void> {
  if (running || !navigator.onLine || !profile.value.offLookup) return;
  running = true;
  try {
    let found = 0;
    for (const { id } of await queuedBarcodes()) {
      if (await findByBarcode(id)) {
        await dropQueued(id);
        continue;
      }
      const result = await lookupBarcode(id);
      if (result.status === 'offline') break;
      if (result.status === 'found') {
        await saveFood(offToFood(result.product));
        found++;
      }
      await dropQueued(id);
    }
    if (found) toast(scanner.queueDone(found));
  } finally {
    running = false;
  }
}
