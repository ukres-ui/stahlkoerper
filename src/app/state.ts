/** Small global UI state that does not belong into the database. */
import { signal } from '@preact/signals';
import type { TierId } from '../domain/shop';

/** True while a workout, count or recording runs: no celebrations, no update prompt. */
export const busy = signal(false);
export const online = signal(typeof navigator === 'undefined' ? true : navigator.onLine);
export const secondTab = signal(false);

export type Celebration =
  | { type: 'record'; value: number; previous: number; camera: boolean }
  | { type: 'level'; level: number }
  | { type: 'badges'; ids: string[] }
  | { type: 'streak'; days: number; bonus: number; tier: TierId };

export const celebrations = signal<Celebration[]>([]);

export function celebrate(item: Celebration) {
  celebrations.value = [...celebrations.value, item];
}

export function nextCelebration() {
  celebrations.value = celebrations.value.slice(1);
}

