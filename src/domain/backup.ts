/** Backup file format, validation and the converter for the old single-file prototype (chapter 4.4). */
import type {
  BadgeUnlock,
  BodyMetric,
  CardioKind,
  CardioLog,
  Checkin,
  DayKey,
  FoodEntry,
  FoodItem,
  IntervalPreset,
  Meal,
  MealTemplate,
  Per100,
  PlanState,
  Profile,
  Route,
  SetLog,
  UsageFlags,
  WaterLog,
  Weekday,
  WorkoutSession,
} from './types';
import { toDayKey } from './dates';
import type { ArenaProfileRow, CampaignRow, LeagueWeekRow, MatchRecord } from './arena/types';

export const BACKUP_SCHEMA = 1;

export interface BackupTables {
  profile: Profile[];
  plan: PlanState[];
  sets: SetLog[];
  sessions: WorkoutSession[];
  cardio: CardioLog[];
  routes: Route[];
  foods: FoodItem[];
  entries: FoodEntry[];
  templates: MealTemplate[];
  body: BodyMetric[];
  water: WaterLog[];
  checkins: Checkin[];
  badges: BadgeUnlock[];
  presets: IntervalPreset[];
  arenaProfile: ArenaProfileRow[];
  arenaMatches: MatchRecord[];
  arenaCampaign: CampaignRow[];
  arenaLeague: LeagueWeekRow[];
}

export type TableName = keyof BackupTables;

export interface Backup {
  app: 'stahlkoerper';
  schema: number;
  createdAt: number;
  tables: BackupTables;
  flags: UsageFlags;
}

export const emptyTables = (): BackupTables => ({
  profile: [],
  plan: [],
  sets: [],
  sessions: [],
  cardio: [],
  routes: [],
  foods: [],
  entries: [],
  templates: [],
  body: [],
  water: [],
  checkins: [],
  badges: [],
  presets: [],
  arenaProfile: [],
  arenaMatches: [],
  arenaCampaign: [],
  arenaLeague: [],
});

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isDay = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isPer100 = (v: unknown) => isObj(v) && ['kcal', 'protein', 'carbs', 'fat'].every((k) => isNum(v[k]) && (v[k] as number) >= 0);

/** Minimal shape check per table. Rows that fail are skipped and reported. */
const CHECKS: Record<TableName, (r: Obj) => boolean> = {
  profile: (r) => r.id === 'me' && Array.isArray(r.trainingDays) && Array.isArray(r.equipment),
  plan: (r) => r.id === 'plan' && isDay(r.programStart),
  sets: (r) => isStr(r.id) && isDay(r.day) && isNum(r.at) && isStr(r.exerciseId),
  sessions: (r) => isStr(r.id) && isDay(r.day) && isNum(r.startedAt) && isStr(r.templateId) && isNum(r.activeSeconds),
  cardio: (r) => isStr(r.id) && isDay(r.day) && isNum(r.startedAt) && isStr(r.kind) && isNum(r.movingSeconds),
  routes: (r) => isStr(r.id) && Array.isArray(r.points),
  foods: (r) => isStr(r.id) && isStr(r.name) && isPer100(r.per100),
  entries: (r) => isStr(r.id) && isDay(r.day) && isNum(r.grams) && isPer100(r.snapshot) && isStr(r.name),
  templates: (r) => isStr(r.id) && isStr(r.name) && Array.isArray(r.items),
  body: (r) => isStr(r.id) && isDay(r.day),
  water: (r) => isStr(r.id) && isDay(r.day) && isNum(r.ml),
  checkins: (r) => isStr(r.id) && isDay(r.day),
  badges: (r) => isStr(r.id) && isStr(r.badgeId) && isNum(r.at),
  presets: (r) => isStr(r.id) && isStr(r.name) && isNum(r.workSec) && isNum(r.rounds),
  arenaProfile: (r) => r.id === 'me' && typeof r.nickname === 'string' && isNum(r.elo) && isNum(r.rankStep),
  arenaMatches: (r) =>
    isStr(r.id) && isNum(r.at) && isDay(r.day) && isObj(r.opponent) && isNum(r.opponent.elo) && isObj(r.result) && isStr(r.result.format) && isStr(r.result.outcome) && isObj(r.result.me) && isObj(r.result.opponent),
  arenaCampaign: (r) => isStr(r.id) && isNum(r.attempts) && isNum(r.stars),
  arenaLeague: (r) => isStr(r.id) && isStr(r.tier),
};

export type ImportError = 'notJson' | 'unknownFormat' | 'newerSchema';

export interface ParsedImport {
  kind: 'backup' | 'prototype';
  tables: BackupTables;
  flags: UsageFlags;
  skipped: number;
}

export function parseImport(text: string, now = Date.now()): ParsedImport | { error: ImportError } {
  let json: unknown;
  try {
    json = JSON.parse(text.trim());
  } catch {
    return { error: 'notJson' };
  }
  if (!isObj(json)) return { error: 'unknownFormat' };

  if (json.app === 'stahlkoerper' && isObj(json.tables)) {
    if (!isNum(json.schema) || json.schema > BACKUP_SCHEMA) return { error: 'newerSchema' };
    const tables = emptyTables();
    let skipped = 0;
    for (const name of Object.keys(tables) as TableName[]) {
      const rows = (json.tables as Obj)[name];
      if (!Array.isArray(rows)) continue;
      for (const row of rows) {
        if (isObj(row) && CHECKS[name](row)) (tables[name] as unknown[]).push(row);
        else skipped++;
      }
    }
    return { kind: 'backup', tables, flags: isObj(json.flags) ? (json.flags as UsageFlags) : {}, skipped };
  }

  if (Array.isArray(json.log) && isObj(json.profile)) return convertPrototype(json, now);
  return { error: 'unknownFormat' };
}

const MEAL_MAP: Record<string, Meal> = { Frühstück: 'breakfast', Mittag: 'lunch', Abend: 'dinner', Snack: 'snack' };
const CARDIO_MAP: Record<string, CardioKind> = {
  run: 'run',
  walk: 'walk',
  bike: 'bike',
  rope: 'rope',
  swim: 'swim',
  other: 'other',
  intv: 'interval',
};
const TEMPLATE_MAP: Record<string, string> = { push: 'push', core: 'core-1', body: 'body-1', hiit: 'hiit' };

const num = (v: unknown, fallback = 0) => (isNum(v) ? v : typeof v === 'string' && isNum(Number(v)) ? Number(v) : fallback);
const str = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback);

/** Converts the data of the old prototype. Old XP and badges are recalculated by the app. */
export function convertPrototype(json: Obj, now: number): ParsedImport {
  const tables = emptyTables();
  let skipped = 0;
  const stamp = { createdAt: now, updatedAt: now };
  const profile = isObj(json.profile) ? json.profile : {};

  const when = (r: Obj): { at: number; day: DayKey } | undefined => {
    const at = num(r.t, NaN);
    const day = isDay(r.d) ? (r.d as DayKey) : Number.isFinite(at) ? toDayKey(at) : undefined;
    if (!day) return undefined;
    return { at: Number.isFinite(at) ? at : Date.parse(`${day}T12:00:00`), day };
  };

  const log = Array.isArray(json.log) ? json.log : [];
  log.forEach((raw, i) => {
    const r = isObj(raw) ? raw : {};
    const time = when(r);
    if (!time) {
      skipped++;
      return;
    }
    const id = `old_${str(r.id, String(i))}_${i}`;
    if (r.k === 'push' && num(r.reps) > 0) {
      tables.sets.push({
        id,
        ...stamp,
        day: time.day,
        at: time.at,
        exerciseId: 'pushup_std',
        reps: Math.round(num(r.reps)),
        source: r.src === 'workout' ? 'player' : 'tap',
      });
    } else if (r.k === 'work') {
      const seconds = Math.round(num(r.min) * 60);
      tables.sessions.push({
        id,
        ...stamp,
        day: time.day,
        startedAt: time.at - seconds * 1000,
        endedAt: time.at,
        templateId: TEMPLATE_MAP[str(r.wid)] ?? 'body-1',
        title: str(r.name, 'Training'),
        activeSeconds: seconds,
        kcal: Math.round(num(r.kcal)),
        completed: true,
      });
    } else if (r.k === 'cardio') {
      const seconds = Math.round(num(r.min) * 60);
      const km = num(r.km);
      tables.cardio.push({
        id,
        ...stamp,
        day: time.day,
        startedAt: time.at - seconds * 1000,
        endedAt: time.at,
        kind: CARDIO_MAP[str(r.cat)] ?? 'other',
        title: str(r.name) || undefined,
        distanceM: km > 0 ? Math.round(km * 1000) : undefined,
        movingSeconds: seconds,
        kcal: Math.round(num(r.kcal)),
        source: 'manual',
      });
    } else {
      skipped++;
    }
  });

  const foodByName = new Map<string, FoodItem>();
  const custom = Array.isArray(json.custom) ? json.custom : [];
  custom.forEach((raw, i) => {
    const r = isObj(raw) ? raw : {};
    const name = str(r.n).trim();
    if (!name) {
      skipped++;
      return;
    }
    const item: FoodItem = {
      id: `old_food_${str(r.id, String(i))}`,
      ...stamp,
      name,
      per100: { kcal: num(r.k), protein: num(r.p), carbs: num(r.c), fat: num(r.f) },
      servingG: num(r.g) || undefined,
      source: 'custom',
    };
    foodByName.set(name.toLowerCase(), item);
  });

  const food = Array.isArray(json.food) ? json.food : [];
  food.forEach((raw, i) => {
    const r = isObj(raw) ? raw : {};
    const time = when(r);
    const grams = num(r.g);
    const name = str(r.name).trim();
    if (!time || !name) {
      skipped++;
      return;
    }
    // The prototype stored absolute values for the eaten amount.
    const amount = grams > 0 ? grams : 100;
    const f = 100 / amount;
    const snapshot: Per100 = {
      kcal: Math.round(num(r.kcal) * f),
      protein: Math.round(num(r.p) * f * 10) / 10,
      carbs: Math.round(num(r.c) * f * 10) / 10,
      fat: Math.round(num(r.f) * f * 10) / 10,
    };
    let item = foodByName.get(name.toLowerCase());
    if (!item) {
      item = { id: `old_food_name_${i}`, ...stamp, name, per100: snapshot, servingG: amount, source: 'custom' };
      foodByName.set(name.toLowerCase(), item);
    }
    tables.entries.push({
      id: `old_entry_${str(r.id, String(i))}_${i}`,
      ...stamp,
      day: time.day,
      at: time.at,
      foodId: item.id,
      grams: amount,
      meal: MEAL_MAP[str(r.meal)] ?? 'snack',
      snapshot,
      name,
    });
  });
  tables.foods = [...foodByName.values()];

  const days = Array.isArray(profile.days)
    ? (profile.days.filter((d): d is Weekday => isNum(d) && d >= 0 && d <= 6) as Weekday[])
    : [];
  // Only the fields the old app knew; the importer merges them over the current profile.
  const partial: Partial<Profile> = {
    id: 'me',
    name: str(profile.name),
    startMaxPushups: Math.max(0, Math.round(num(profile.max))),
  };
  if (num(profile.weight) > 0) partial.weightKg = num(profile.weight);
  if (num(profile.kcal) > 0) partial.kcalTargetOverride = Math.round(num(profile.kcal));
  if (num(profile.protein) > 0) partial.proteinTargetOverride = Math.round(num(profile.protein));
  if (days.length) partial.trainingDays = days;
  if (typeof profile.sound === 'boolean') partial.sound = profile.sound;
  tables.profile.push(partial as Profile);

  return { kind: 'prototype', tables, flags: {}, skipped };
}

const csvCell = (v: unknown) => {
  const s = v === undefined || v === null ? '' : typeof v === 'number' ? String(v).replace('.', ',') : String(v);
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Semicolon separated with decimal comma, so German spreadsheet apps open it correctly. */
export const toCsv = (header: string[], rows: unknown[][]) =>
  '\uFEFF' + [header, ...rows].map((r) => r.map(csvCell).join(';')).join('\r\n') + '\r\n';
