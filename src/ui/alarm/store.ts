/** Alarms, won mornings and the running night, kept in the meta table and mirrored as signals. */
import { signal } from '@preact/signals';
import { getMeta, setMeta } from '../../data/repo';
import { addMorning, type Alarm, type Morning, type Watch } from '../../domain/alarm';
import type { DayKey } from '../../domain/types';

/** Stored while the night mode runs, so a closed or reloaded app can tell what it missed. */
export interface Armed {
  watch: Watch;
  /** An alarm was ringing and has not been switched off properly. */
  ringing?: number;
}

export const alarms = signal<Alarm[]>([]);
export const mornings = signal<Morning[]>([]);
export const alarmsLoaded = signal(false);

export async function loadAlarms(): Promise<void> {
  const [list, log] = await Promise.all([getMeta<Alarm[]>('alarm.list'), getMeta<Morning[]>('alarm.mornings')]);
  alarms.value = list ?? [];
  mornings.value = log ?? [];
  alarmsLoaded.value = true;
}

export async function saveAlarms(list: Alarm[]): Promise<void> {
  alarms.value = [...list].sort((a, b) => a.time.localeCompare(b.time));
  await setMeta('alarm.list', alarms.value);
}

export async function logMorning(day: DayKey, ok: boolean): Promise<void> {
  mornings.value = addMorning(mornings.value, day, ok).slice(-120);
  await setMeta('alarm.mornings', mornings.value);
}

export const loadArmed = () => getMeta<Armed | null>('alarm.armed');
export const saveArmed = (armed: Armed | null) => setMeta('alarm.armed', armed);
