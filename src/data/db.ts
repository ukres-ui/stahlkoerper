import { IS_BETA } from '../channel';
import Dexie, { type EntityTable } from 'dexie';
import type {
  BadgeUnlock,
  BodyMetric,
  CardioLog,
  Checkin,
  FoodEntry,
  FoodItem,
  IntervalPreset,
  MealTemplate,
  PlanState,
  Profile,
  Route,
  SetLog,
  WaterLog,
  WorkoutSession,
} from '../domain/types';
import type { ArenaProfileRow, CampaignRow, LeagueWeekRow, MatchRecord } from '../domain/arena/types';

export interface Draft {
  id: 'player' | 'run' | 'counter' | 'timer';
  updatedAt: number;
  data: unknown;
}

export interface Meta {
  key: string;
  value: unknown;
}

export interface QueuedBarcode {
  id: string;
  createdAt: number;
}

export type StahlDb = Dexie & {
  profile: EntityTable<Profile, 'id'>;
  plan: EntityTable<PlanState, 'id'>;
  sets: EntityTable<SetLog, 'id'>;
  sessions: EntityTable<WorkoutSession, 'id'>;
  cardio: EntityTable<CardioLog, 'id'>;
  routes: EntityTable<Route, 'id'>;
  foods: EntityTable<FoodItem, 'id'>;
  entries: EntityTable<FoodEntry, 'id'>;
  templates: EntityTable<MealTemplate, 'id'>;
  body: EntityTable<BodyMetric, 'id'>;
  water: EntityTable<WaterLog, 'id'>;
  checkins: EntityTable<Checkin, 'id'>;
  badges: EntityTable<BadgeUnlock, 'id'>;
  presets: EntityTable<IntervalPreset, 'id'>;
  drafts: EntityTable<Draft, 'id'>;
  meta: EntityTable<Meta, 'key'>;
  offQueue: EntityTable<QueuedBarcode, 'id'>;
  arenaProfile: EntityTable<ArenaProfileRow, 'id'>;
  arenaMatches: EntityTable<MatchRecord, 'id'>;
  arenaCampaign: EntityTable<CampaignRow, 'id'>;
  arenaLeague: EntityTable<LeagueWeekRow, 'id'>;
};

/**
 * Version 2 has its own database; the one of Version 1.x (`stahlkoerper`) is copied into it once and then left alone
 * (see migrate-v2.ts). The beta has yet another one (same web address, same browser storage).
 */
export const DB_NAME = IS_BETA ? 'stahlkoerper-beta' : 'stahlkoerper-v2';

/**
 * Schema versions. Never edit a released version; add a new `version(n)` with an
 * `upgrade` function instead (see docs/architecture.md).
 */
export function createDb(name = DB_NAME): StahlDb {
  const db = new Dexie(name) as StahlDb;
  db.version(1).stores({
    profile: 'id',
    plan: 'id',
    sets: 'id, day, at, sessionId, exerciseId',
    sessions: 'id, day, startedAt',
    cardio: 'id, day, startedAt',
    routes: 'id',
    foods: 'id, name, barcode, source',
    entries: 'id, day, foodId',
    templates: 'id',
    body: 'id, day',
    water: 'id, day',
    checkins: 'id, day',
    badges: 'id, badgeId',
    presets: 'id',
    drafts: 'id',
    meta: 'key',
    offQueue: 'id',
  });
  // Arena: settings, match history, campaign progress and league weeks. Nothing to convert, the tables start empty.
  db.version(2).stores({
    arenaProfile: 'id',
    arenaMatches: 'id, at, day',
    arenaCampaign: 'id',
    arenaLeague: 'id',
  });
  return db;
}

export const db = createDb();

export function newId(): string {
  const source: Crypto = globalThis.crypto;
  // randomUUID is missing on plain http (testing on the phone in the home network).
  if (typeof source.randomUUID === 'function') return source.randomUUID();
  const bytes = source.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b: number) => b.toString(16).padStart(2, '0')).join('');
}
