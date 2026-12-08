/**
 * In-memory mirror of the database as signals. Screens read these signals; all writes go
 * through the repository functions, which save first and then refresh the mirror.
 */
import { batch, computed, signal } from '@preact/signals';
import type { AppData, BadgeUnlock, DayKey, FoodItem, IntervalPreset, MealTemplate, UsageFlags } from '../domain/types';
import { computeDerived } from '../domain/derived';
import { toDayKey } from '../domain/dates';
import { db } from './db';
import { defaultPlan, defaultProfile } from './defaults';

export const appData = signal<AppData>({
  profile: defaultProfile(),
  plan: defaultPlan(),
  sets: [],
  sessions: [],
  cardio: [],
  food: [],
  body: [],
  water: [],
  checkins: [],
  flags: {},
});

export const storedBadges = signal<BadgeUnlock[]>([]);
export const foods = signal<FoodItem[]>([]);
export const templates = signal<MealTemplate[]>([]);
export const presets = signal<IntervalPreset[]>([]);
export const today = signal<DayKey>(toDayKey(new Date()));

export const derived = computed(() => computeDerived(appData.value, storedBadges.value, today.value));
export const profile = computed(() => appData.value.profile);

export type TableKey =
  | 'profile'
  | 'plan'
  | 'sets'
  | 'sessions'
  | 'cardio'
  | 'food'
  | 'body'
  | 'water'
  | 'checkins'
  | 'flags'
  | 'badges'
  | 'foods'
  | 'templates'
  | 'presets';

export const ALL_TABLES: TableKey[] = [
  'profile',
  'plan',
  'sets',
  'sessions',
  'cardio',
  'food',
  'body',
  'water',
  'checkins',
  'flags',
  'badges',
  'foods',
  'templates',
  'presets',
];

/** Reloads the given tables from the database and publishes them in one update. */
export async function refresh(keys: TableKey[] = ALL_TABLES): Promise<void> {
  const patch: Partial<AppData> = {};
  const later: (() => void)[] = [];
  await Promise.all(
    keys.map(async (key) => {
      switch (key) {
        case 'profile': {
          const row = await db.profile.get('me');
          patch.profile = { ...defaultProfile(), ...row };
          break;
        }
        case 'plan': {
          const row = await db.plan.get('plan');
          patch.plan = row ?? defaultPlan();
          break;
        }
        case 'sets':
          patch.sets = await db.sets.orderBy('at').toArray();
          break;
        case 'sessions':
          patch.sessions = await db.sessions.orderBy('startedAt').toArray();
          break;
        case 'cardio':
          patch.cardio = await db.cardio.orderBy('startedAt').toArray();
          break;
        case 'food':
          patch.food = await db.entries.orderBy('day').toArray();
          break;
        case 'body':
          patch.body = await db.body.orderBy('day').toArray();
          break;
        case 'water':
          patch.water = await db.water.orderBy('day').toArray();
          break;
        case 'checkins':
          patch.checkins = await db.checkins.orderBy('day').toArray();
          break;
        case 'flags':
          patch.flags = ((await db.meta.get('flags'))?.value as UsageFlags | undefined) ?? {};
          break;
        case 'badges': {
          const rows = await db.badges.toArray();
          later.push(() => (storedBadges.value = rows));
          break;
        }
        case 'foods': {
          const rows = await db.foods.toArray();
          later.push(() => (foods.value = rows));
          break;
        }
        case 'templates': {
          const rows = await db.templates.toArray();
          later.push(() => (templates.value = rows));
          break;
        }
        case 'presets': {
          const rows = await db.presets.toArray();
          later.push(() => (presets.value = rows));
          break;
        }
      }
    }),
  );
  // One update for everything, so nothing sees new entries next to old badges.
  batch(() => {
    if (Object.keys(patch).length) appData.value = { ...appData.value, ...patch };
    for (const apply of later) apply();
  });
}

/** Keeps `today` current across midnight. */
export function tickDay() {
  const now = toDayKey(new Date());
  if (now !== today.value) today.value = now;
}

/** Raised after an import, so old achievements are not celebrated as new. */
export const importGeneration = signal(0);

