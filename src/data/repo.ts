/** All writes of the app. Every function saves in a transaction, then refreshes the mirror. */
import { MIGRATION_KEY, forgetLegacy } from './migrate-v2';
import type {
  BodyMetric,
  CardioLog,
  Checkin,
  DayKey,
  Equipment,
  FoodEntry,
  FoodItem,
  IntervalPreset,
  MealTemplate,
  PlanState,
  Profile,
  Route,
  Row,
  SetLog,
  UsageFlags,
  WaterLog,
  WorkoutSession,
} from '../domain/types';
import { toDayKey } from '../domain/dates';
import { db, newId, type Draft } from './db';
import { appData, refresh, type TableKey } from './store';

type NewRow<T extends Row> = Omit<T, 'id' | 'createdAt' | 'updatedAt'> & Partial<Pick<T, 'id' | 'createdAt'>>;

function stamp<T extends Row>(row: NewRow<T>): T {
  const now = Date.now();
  return { ...row, id: row.id ?? newId(), createdAt: row.createdAt ?? now, updatedAt: now } as T;
}

export async function saveProfile(patch: Partial<Profile>): Promise<void> {
  await db.transaction('rw', db.profile, db.plan, async () => {
    // Read inside the transaction: two quick edits must not overwrite each other.
    const current = (await db.profile.get('me')) ?? appData.value.profile;
    await db.profile.put({ ...current, ...patch, id: 'me', updatedAt: Date.now() });
    if (patch.trainingDays) {
      const plan = (await db.plan.get('plan')) ?? appData.value.plan;
      const today = toDayKey(Date.now());
      const history = plan.trainingDaysHistory.filter((h) => h.from < today);
      // A brand new plan keeps its first entry at today.
      history.push({ from: today, days: [...patch.trainingDays].sort((a, b) => a - b) });
      // Past swaps stay, otherwise old days would suddenly count as missed.
      const overrides = Object.fromEntries(Object.entries(plan.overrides).filter(([day]) => day < today));
      await db.plan.put({ ...plan, trainingDaysHistory: history, overrides, updatedAt: Date.now() });
    }
  });
  await refresh(['profile', 'plan']);
}

/** Adds or removes one piece of equipment, based on what is stored right now. */
export async function toggleEquipment(item: Equipment): Promise<void> {
  await db.transaction('rw', db.profile, async () => {
    const current = (await db.profile.get('me')) ?? appData.value.profile;
    const has = current.equipment.includes(item);
    const equipment = has ? current.equipment.filter((e) => e !== item) : [...current.equipment, item];
    await db.profile.put({ ...current, equipment, updatedAt: Date.now() });
  });
  await refresh(['profile']);
}

export async function savePlan(patch: Partial<PlanState>): Promise<void> {
  await db.plan.put({ ...appData.value.plan, ...patch, id: 'plan', updatedAt: Date.now() });
  await refresh(['plan']);
}

export async function ensureBaseRows(): Promise<void> {
  await db.transaction('rw', db.profile, db.plan, db.meta, async () => {
    if (!(await db.profile.get('me'))) await db.profile.put(appData.value.profile);
    if (!(await db.plan.get('plan'))) await db.plan.put(appData.value.plan);
    // The camera counter got more tolerant: the old, strict default depth would keep counting too little.
    if (!(await db.meta.get('counterV2'))) {
      const stored = await db.profile.get('me');
      if (stored && stored.depthAngle < 115) await db.profile.put({ ...stored, depthAngle: 115, updatedAt: Date.now() });
      await db.meta.put({ key: 'counterV2', value: true });
    }
  });
}

export async function addSet(set: NewRow<SetLog>): Promise<SetLog> {
  const row = stamp<SetLog>(set);
  await db.sets.put(row);
  await refresh(['sets']);
  return row;
}

export async function updateSet(id: string, patch: Partial<SetLog>): Promise<void> {
  await db.sets.update(id, { ...patch, updatedAt: Date.now() });
  await refresh(['sets']);
}

export async function saveSession(session: NewRow<WorkoutSession>): Promise<WorkoutSession> {
  const row = stamp<WorkoutSession>(session);
  await db.sessions.put(row);
  await refresh(['sessions']);
  return row;
}

export async function updateSession(id: string, patch: Partial<WorkoutSession>): Promise<void> {
  await db.sessions.update(id, { ...patch, updatedAt: Date.now() });
  await refresh(['sessions']);
}

export async function saveCardio(log: NewRow<CardioLog>, route?: NewRow<Route>): Promise<CardioLog> {
  const row = stamp<CardioLog>(log);
  await db.transaction('rw', db.cardio, db.routes, async () => {
    if (route) {
      const r = stamp<Route>(route);
      row.routeId = r.id;
      await db.routes.put(r);
    }
    await db.cardio.put(row);
  });
  await refresh(['cardio']);
  return row;
}

export async function updateCardio(id: string, patch: Partial<CardioLog>): Promise<void> {
  await db.cardio.update(id, { ...patch, updatedAt: Date.now() });
  await refresh(['cardio']);
}

export const getRoute = (id: string) => db.routes.get(id);

export async function addFoodEntry(entry: NewRow<FoodEntry>): Promise<FoodEntry> {
  const row = stamp<FoodEntry>(entry);
  await db.entries.put(row);
  await refresh(['food']);
  return row;
}

/** Returns a function that takes the added entries out again (undo for a one-tap copy). */
export async function addFoodEntries(entries: NewRow<FoodEntry>[]): Promise<() => Promise<void>> {
  const rows = entries.map((e) => stamp<FoodEntry>(e));
  await db.entries.bulkPut(rows);
  await refresh(['food']);
  return async () => {
    await db.entries.bulkDelete(rows.map((r) => r.id));
    await refresh(['food']);
  };
}

export async function updateFoodEntry(id: string, patch: Partial<FoodEntry>): Promise<void> {
  await db.entries.update(id, { ...patch, updatedAt: Date.now() });
  await refresh(['food']);
}

export async function saveFood(item: NewRow<FoodItem>): Promise<FoodItem> {
  const row = stamp<FoodItem>(item);
  await db.foods.put(row);
  await refresh(['foods']);
  return row;
}

export const findByBarcode = (barcode: string) => db.foods.where('barcode').equals(barcode).first();

/** One body entry per day: later values replace earlier ones. */
export async function saveBody(day: DayKey, patch: Partial<Pick<BodyMetric, 'weightKg' | 'waistCm' | 'note'>>): Promise<void> {
  await db.transaction('rw', db.body, db.profile, async () => {
    const existing = await db.body.where('day').equals(day).first();
    await db.body.put(stamp<BodyMetric>({ ...existing, ...patch, day }));
    if (patch.weightKg) {
      const latest = await db.body.orderBy('day').reverse().filter((b) => !!b.weightKg).first();
      if (latest && latest.day <= day) {
        // Read inside the transaction, like saveProfile: the in-memory copy may be a step behind.
        const current = (await db.profile.get('me')) ?? appData.value.profile;
        await db.profile.put({ ...current, weightKg: patch.weightKg, updatedAt: Date.now() });
      }
    }
  });
  await refresh(['body', 'profile']);
}

export async function addWater(day: DayKey, ml: number): Promise<void> {
  await db.water.put(stamp<WaterLog>({ day, ml }));
  await refresh(['water']);
}

export async function removeLastWater(day: DayKey): Promise<void> {
  const rows = await db.water.where('day').equals(day).sortBy('createdAt');
  const last = rows[rows.length - 1];
  if (last) await db.water.delete(last.id);
  await refresh(['water']);
}

export async function addCheckin(day: DayKey, kind: Checkin['kind']): Promise<void> {
  // Look and write in one transaction: a double tap must not make two check-ins for one day.
  await db.transaction('rw', db.checkins, async () => {
    if (await db.checkins.where('day').equals(day).first()) return;
    await db.checkins.put(stamp<Checkin>({ day, kind }));
  });
  await refresh(['checkins']);
}

export async function saveTemplate(template: NewRow<MealTemplate>): Promise<void> {
  await db.templates.put(stamp<MealTemplate>(template));
  await refresh(['templates']);
}

export async function savePreset(preset: NewRow<IntervalPreset>): Promise<void> {
  await db.presets.put(stamp<IntervalPreset>(preset));
  await refresh(['presets']);
}

const TABLE_OF = {
  sets: 'sets',
  sessions: 'sessions',
  cardio: 'cardio',
  food: 'entries',
  body: 'body',
  water: 'water',
  checkins: 'checkins',
  foods: 'foods',
  templates: 'templates',
  presets: 'presets',
} as const satisfies Partial<Record<TableKey, string>>;

export type DeletableKey = keyof typeof TABLE_OF;

/**
 * Deletes one entry and returns a function that brings it back (undo, chapter 4.1).
 * Deleting a workout also removes its sets, deleting a recording also removes its route.
 */
export async function remove(key: DeletableKey, id: string): Promise<() => Promise<void>> {
  const table = db.table(TABLE_OF[key]);
  const touched: TableKey[] = [key];
  const row = (await table.get(id)) as Record<string, unknown> | undefined;
  if (!row) return async () => {};
  let children: SetLog[] = [];
  let route: Route | undefined;
  await db.transaction('rw', [table, db.sets, db.routes], async () => {
    if (key === 'sessions') {
      children = await db.sets.where('sessionId').equals(id).toArray();
      await db.sets.bulkDelete(children.map((c) => c.id));
      touched.push('sets');
    }
    if (key === 'cardio' && typeof row.routeId === 'string') {
      route = await db.routes.get(row.routeId);
      await db.routes.delete(row.routeId);
    }
    await table.delete(id);
  });
  await refresh(touched);
  return async () => {
    await db.transaction('rw', [table, db.sets, db.routes], async () => {
      await table.put(row);
      if (children.length) await db.sets.bulkPut(children);
      if (route) await db.routes.put(route);
    });
    await refresh(touched);
  };
}

export async function unlockBadges(ids: string[], at = Date.now()): Promise<void> {
  // Ask the database, not the in-memory copy, so an imported unlock date is never overwritten.
  const stored = await db.badges.bulkGet(ids);
  const fresh = ids.filter((_, i) => !stored[i]);
  if (!fresh.length) return;
  // The badge id is also the row id, so a badge can never be stored twice.
  await db.badges.bulkPut(fresh.map((badgeId) => ({ id: badgeId, badgeId, at, createdAt: at, updatedAt: at })));
  await refresh(['badges']);
}

export async function setFlag(flag: keyof UsageFlags): Promise<void> {
  if (appData.value.flags[flag]) return;
  // Based on what is stored, not on the in-memory copy: two flags set one after the other must both stay.
  await db.transaction('rw', db.meta, async () => {
    const stored = ((await db.meta.get('flags'))?.value as UsageFlags | undefined) ?? {};
    await db.meta.put({ key: 'flags', value: { ...stored, [flag]: true } });
  });
  await refresh(['flags']);
}

export async function getMeta<T>(key: string): Promise<T | undefined> {
  return (await db.meta.get(key))?.value as T | undefined;
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  await db.meta.put({ key, value });
}

export const getDraft = <T>(id: Draft['id']) => db.drafts.get(id).then((d) => d?.data as T | undefined);

export async function saveDraft(id: Draft['id'], data: unknown): Promise<void> {
  await db.drafts.put({ id, data, updatedAt: Date.now() });
}

export async function clearDraft(id: Draft['id']): Promise<void> {
  await db.drafts.delete(id);
}

export async function queueBarcode(code: string): Promise<void> {
  await db.offQueue.put({ id: code, createdAt: Date.now() });
}

export const queuedBarcodes = () => db.offQueue.toArray();
export const dropQueued = (code: string) => db.offQueue.delete(code);

export async function wipeAll(): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    await Promise.all(db.tables.map((t) => t.clear()));
    // The "already copied" mark goes in with the clearing: even if the next step is cut short, nothing comes back.
    await db.meta.put({ key: MIGRATION_KEY, value: { at: Date.now(), counts: {}, how: 'wiped' } });
  });
  // The old database of Version 1.x goes as well.
  await forgetLegacy();
}
