/**
 * Loot chests. Which chests exist follows from the training history, what is inside follows from the chest id alone,
 * so nothing can be rerolled and every device shows the same. Only "opened" is stored: a free line in the shop log,
 * which backup and account sync already carry.
 */
import type { DayKey, ShopEntry } from './types';
import type { XpEntry } from './xp';
import { weekStart } from './dates';
import { hashString, seededRandom } from './util';

export type ChestKind = 'welcome' | 'training' | 'quest' | 'week';

export interface Chest {
  id: string;
  kind: ChestKind;
  day: DayKey;
}

/** Chests count from the week the feature arrived, so old history does not dump hundreds of them. */
export const LOOT_SINCE: DayKey = '2026-12-07';
/** XP from training on one day that is enough for a chest (a short workout or 20 push-ups). */
export const TRAINING_XP_FOR_CHEST = 20;
export const QUESTS_FOR_CHEST = 3;
/** Paid instead of a shield or title that cannot be taken. */
export const SWAP_FUNKEN = 15;
export const CHEST_TITLES = ['title-smith', 'title-ironfist', 'title-unstoppable'] as const;
const WELCOME_TITLE = CHEST_TITLES[0];

export const CHEST_TABLE: Record<ChestKind, { min: number; max: number; shield: number; title: number }> = {
  welcome: { min: 25, max: 25, shield: 0, title: 1 },
  training: { min: 6, max: 14, shield: 0.08, title: 0.02 },
  quest: { min: 8, max: 16, shield: 0.1, title: 0.03 },
  week: { min: 30, max: 50, shield: 0.3, title: 0.2 },
};

const TRAINING = new Set<XpEntry['reason']>(['reps', 'workout', 'cardio']);
const ORDER: ChestKind[] = ['welcome', 'training', 'quest', 'week'];

export const trainingXpByDay = (entries: readonly XpEntry[]) => {
  const map = new Map<DayKey, number>();
  for (const e of entries) if (TRAINING.has(e.reason)) map.set(e.day, (map.get(e.day) ?? 0) + e.amount);
  return map;
};

/** Every chest the history has earned, oldest first, opened or not. */
export function earnedChests(entries: readonly XpEntry[], today: DayKey, since: DayKey = LOOT_SINCE): Chest[] {
  const chests = new Map<string, Chest>();
  const add = (kind: ChestKind, id: string, day: DayKey) => chests.set(id, { id, kind, day });
  const training = trainingXpByDay(entries);
  // One greeting for whoever has trained at all.
  if (training.size) add('welcome', 'welcome', since);
  for (const [day, xp] of training) {
    if (day >= since && day <= today && xp >= TRAINING_XP_FOR_CHEST) add('training', `t:${day}`, day);
  }
  const quests = new Map<DayKey, number>();
  for (const e of entries) {
    if (e.reason === 'quest') quests.set(e.day, (quests.get(e.day) ?? 0) + 1);
    // The challenge is booked on the first day of its week that has entries.
    if (e.reason === 'challenge' && weekStart(e.day) >= since) add('week', `w:${weekStart(e.day)}`, e.day);
  }
  for (const [day, done] of quests) if (day >= since && day <= today && done >= QUESTS_FOR_CHEST) add('quest', `q:${day}`, day);
  return [...chests.values()].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind)));
}

export type Bonus = { type: 'shield' } | { type: 'title'; id: string };

export interface Loot {
  funken: number;
  bonus?: Bonus;
}

export const kindOf = (id: string): ChestKind => (id === 'welcome' ? 'welcome' : id.startsWith('t:') ? 'training' : id.startsWith('q:') ? 'quest' : 'week');

/** Content of a chest, fixed by its id. */
export function rollChest(id: string): Loot {
  const kind = kindOf(id);
  const row = CHEST_TABLE[kind];
  const rand = seededRandom(hashString(`glut:${id}`));
  const funken = row.min + Math.floor(rand() * (row.max - row.min + 1));
  if (kind === 'welcome') return { funken, bonus: { type: 'title', id: WELCOME_TITLE } };
  const draw = rand();
  if (draw < row.shield) return { funken, bonus: { type: 'shield' } };
  if (draw < row.shield + row.title) return { funken, bonus: { type: 'title', id: CHEST_TITLES[Math.floor(rand() * CHEST_TITLES.length)]! } };
  return { funken };
}

const PREFIX = 'chest:';

export interface Opened {
  chestId: string;
  day: DayKey;
  at: number;
  /** The bonus could not be taken (shields full, title owned) and was paid in Funken. */
  swapped: boolean;
}

export const openMarker = (chestId: string, swapped: boolean, day: DayKey, at: number): ShopEntry => ({
  id: `${PREFIX}${chestId}${swapped ? '!' : ''}`,
  day,
  at,
});

/** Opened chests. Opened on two devices before a sync, the earlier opening counts. */
export function openedChests(log: readonly ShopEntry[]): Map<string, Opened> {
  const map = new Map<string, Opened>();
  for (const e of log) {
    if (!e.id.startsWith(PREFIX)) continue;
    const swapped = e.id.endsWith('!');
    const chestId = e.id.slice(PREFIX.length, swapped ? -1 : undefined);
    const seen = map.get(chestId);
    if (!seen || e.at < seen.at) map.set(chestId, { chestId, day: e.day, at: e.at, swapped });
  }
  return map;
}

export const needsSwap = (loot: Loot, shieldsHeld: number, maxShields: number, owned: ReadonlySet<string>): boolean =>
  loot.bonus?.type === 'shield' ? shieldsHeld >= maxShields : loot.bonus ? owned.has(loot.bonus.id) : false;

/** What an opened chest really paid out. */
export function payout(chestId: string, swapped: boolean): Loot {
  const loot = rollChest(chestId);
  return swapped ? { funken: loot.funken + SWAP_FUNKEN } : loot;
}

export function openedFunken(log: readonly ShopEntry[]): number {
  let sum = 0;
  for (const o of openedChests(log).values()) sum += payout(o.chestId, o.swapped).funken;
  return sum;
}

export function openedShieldDays(log: readonly ShopEntry[]): DayKey[] {
  return [...openedChests(log).values()].filter((o) => payout(o.chestId, o.swapped).bonus?.type === 'shield').map((o) => o.day);
}

export function openedTitles(log: readonly ShopEntry[]): string[] {
  const titles: string[] = [];
  for (const o of openedChests(log).values()) {
    const bonus = payout(o.chestId, o.swapped).bonus;
    if (bonus?.type === 'title') titles.push(bonus.id);
  }
  return titles;
}
