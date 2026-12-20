/** Which of your own best values a finished recording beats. */
import type { CardioKind, CardioLog } from '../../domain/types';
import { paceSecPerKm } from '../../domain/energy';
import { clock, km, paceShort } from '../../i18n/format';

export type RecordId = 'distance' | 'km' | 'pace' | 'time';

interface Run {
  kind: CardioKind;
  distanceM: number;
  movingSeconds: number;
  bestKmSec?: number;
}

export function newRecords(history: readonly CardioLog[], run: Run): { id: RecordId; value: string }[] {
  const same = history.filter((c) => c.kind === run.kind);
  // Times typed in by hand are too rough to compare speeds with.
  const measured = same.filter((c) => c.source === 'gps' || c.source === 'import');
  const found: { id: RecordId; value: string }[] = [];

  const distances = same.flatMap((c) => (c.distanceM ? [c.distanceM] : []));
  if (distances.length && run.distanceM > Math.max(...distances)) found.push({ id: 'distance', value: km(run.distanceM) });

  const splits = measured.flatMap((c) => (c.bestKmSec ? [c.bestKmSec] : []));
  if (splits.length && run.bestKmSec && run.bestKmSec < Math.min(...splits)) found.push({ id: 'km', value: clock(run.bestKmSec) });

  // A run without a usable time has no pace; one missing value would turn the smallest pace into NaN for good.
  const paces = measured.flatMap((c) => {
    const p = (c.distanceM ?? 0) >= 1000 ? paceSecPerKm(c.movingSeconds, c.distanceM) : undefined;
    return p === undefined ? [] : [p];
  });
  const pace = run.distanceM >= 1000 ? paceSecPerKm(run.movingSeconds, run.distanceM) : undefined;
  if (paces.length && pace && pace < Math.min(...paces)) found.push({ id: 'pace', value: `${paceShort(pace)} min/km` });

  const times = same.map((c) => c.movingSeconds);
  if (times.length && run.movingSeconds > Math.max(...times)) found.push({ id: 'time', value: clock(run.movingSeconds) });

  return found;
}
