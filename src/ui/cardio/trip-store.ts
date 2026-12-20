/** The trips live in the meta table of this phone, with a signal on top. */
import { effect, signal } from '@preact/signals';
import { getMeta, setMeta } from '../../data/repo';
import { importGeneration } from '../../data/store';
import type { TripGroup, Trips } from '../../domain/journey';

/** Kilometres per week for the guess while nothing is recorded yet. */
export const GUESS_KM: Record<TripGroup, number> = { foot: 10, bike: 30 };

/** Undefined until read, so an empty card never flashes over a running trip. */
export const trips = signal<Trips | undefined>(undefined);

// Also reads again after an import, which may have cleared the table.
effect(() => {
  void importGeneration.value;
  void getMeta<Trips>('trips').then((stored) => (trips.value = { ...stored, done: stored?.done ?? [] }));
});

export async function saveTrips(next: Trips): Promise<void> {
  const before = trips.value;
  trips.value = next;
  try {
    await setMeta('trips', next);
  } catch (error) {
    // Not stored: the screen must not show a trip that is gone after the next start.
    trips.value = before;
    throw error;
  }
}
