/**
 * Funken (sparks) and the Schmiede (forge shop). Like XP, Funken are never stored: they are computed from the history,
 * so deleting an entry removes its Funken, and two devices always agree. Only the purchases are stored (profile.shop).
 */
import type { DayKey, PlanState, ShopEntry, ShopSlot, ShopState } from './types';
import { addDays, weekStart } from './dates';
import { isVacation, plannedWeekdays } from './streak';
import { openedFunken, openedShieldDays, openedTitles } from './loot';

export type TierId = 'ember' | 'flame' | 'fire' | 'blaze' | 'whitehot' | 'forge';

export interface Tier {
  id: TierId;
  /** Streak days from which the tier applies. */
  from: number;
  /** Funken multiplier on that day. */
  mult: number;
}

/** Flame levels of the streak: the longer the streak, the more Funken the same effort pays. */
export const TIERS: readonly Tier[] = [
  { id: 'ember', from: 0, mult: 1 },
  { id: 'flame', from: 3, mult: 1.1 },
  { id: 'fire', from: 7, mult: 1.25 },
  { id: 'blaze', from: 14, mult: 1.5 },
  { id: 'whitehot', from: 30, mult: 1.75 },
  { id: 'forge', from: 60, mult: 2 },
];

export const XP_PER_FUNKE = 8;

/** One-time bonus when the longest streak reaches a milestone. */
export const MILESTONE_BONUS: readonly (readonly [days: number, funken: number])[] = [
  [3, 10],
  [7, 25],
  [14, 50],
  [30, 120],
  [60, 250],
  [100, 500],
  [200, 1000],
  [365, 2000],
];

/** At most this many shields can be held at once (the shop does not sell more). */
export const MAX_SHIELDS_HELD = 3;

export const tierIndex = (streakDays: number) => {
  let index = 0;
  TIERS.forEach((t, i) => {
    if (streakDays >= t.from) index = i;
  });
  return index;
};

export const tierFor = (streakDays: number): Tier => TIERS[tierIndex(streakDays)]!;
export const nextTier = (streakDays: number): Tier | undefined => TIERS[tierIndex(streakDays) + 1];

export interface ShopItem {
  id: string;
  /** Items without a slot are consumables (the shield). */
  slot?: ShopSlot;
  price: number;
  /**
   * Recipe of the Schmiede: ids of things that must already be owned before this one can be forged. The ingredients are
   * kept, only the price is paid. A forged thing is stored like any purchase (a log line with its own id).
   */
  requires?: readonly string[];
}

/**
 * Everything the Schmiede knows. The first 21 entries are the shop of the first version: their ids and prices must never
 * change, because the balance is computed from the prices of the stored purchases (simulate:shop keeps a frozen table).
 */
export const ITEMS: readonly ShopItem[] = [
  { id: 'shield', price: 60 },
  { id: 'accent-steel', slot: 'accent', price: 120 },
  { id: 'accent-mint', slot: 'accent', price: 120 },
  { id: 'accent-violet', slot: 'accent', price: 120 },
  { id: 'accent-rose', slot: 'accent', price: 120 },
  { id: 'accent-gold', slot: 'accent', price: 300 },
  { id: 'flame-blue', slot: 'flame', price: 200 },
  { id: 'flame-green', slot: 'flame', price: 200 },
  { id: 'flame-violet', slot: 'flame', price: 200 },
  { id: 'flame-white', slot: 'flame', price: 350 },
  { id: 'confetti-sparks', slot: 'confetti', price: 100 },
  { id: 'confetti-stars', slot: 'confetti', price: 150 },
  { id: 'confetti-hearts', slot: 'confetti', price: 150 },
  { id: 'confetti-gold', slot: 'confetti', price: 250 },
  { id: 'title-smith', slot: 'title', price: 80 },
  { id: 'title-ironfist', slot: 'title', price: 150 },
  { id: 'title-unstoppable', slot: 'title', price: 300 },
  { id: 'title-legend', slot: 'title', price: 600 },
  { id: 'sound-arcade', slot: 'sound', price: 150 },
  { id: 'sound-soft', slot: 'sound', price: 150 },
  { id: 'sound-forge', slot: 'sound', price: 200 },
  // New in Version 2: more to choose from ...
  { id: 'accent-coral', slot: 'accent', price: 120 },
  { id: 'accent-lime', slot: 'accent', price: 120 },
  { id: 'accent-ice', slot: 'accent', price: 120 },
  { id: 'flame-gold', slot: 'flame', price: 250 },
  { id: 'flame-ice', slot: 'flame', price: 200 },
  { id: 'title-rookie', slot: 'title', price: 50 },
  { id: 'title-grinder', slot: 'title', price: 120 },
  { id: 'title-steelbody', slot: 'title', price: 250 },
  { id: 'title-machine', slot: 'title', price: 450 },
  // ... and things that only the Schmiede makes, from two things you already own (colours are real mixtures).
  { id: 'accent-indigo', slot: 'accent', price: 80, requires: ['accent-steel', 'accent-violet'] },
  { id: 'accent-spring', slot: 'accent', price: 80, requires: ['accent-mint', 'accent-lime'] },
  { id: 'accent-berry', slot: 'accent', price: 80, requires: ['accent-coral', 'accent-rose'] },
  { id: 'accent-sunrise', slot: 'accent', price: 100, requires: ['accent-gold', 'accent-coral'] },
  { id: 'flame-aurora', slot: 'flame', price: 120, requires: ['flame-blue', 'flame-green'] },
  { id: 'flame-royal', slot: 'flame', price: 150, requires: ['flame-violet', 'flame-gold'] },
  { id: 'title-master', slot: 'title', price: 150, requires: ['title-smith', 'title-ironfist'] },
  { id: 'title-myth', slot: 'title', price: 300, requires: ['title-unstoppable', 'title-legend'] },
];

export const DEFAULT_EQUIPPED: Record<ShopSlot, string> = {
  accent: 'default',
  flame: 'default',
  confetti: 'default',
  title: 'default',
  sound: 'default',
};

export const itemById = (id: string) => ITEMS.find((i) => i.id === id);

export interface Funken {
  earned: number;
  spent: number;
  balance: number;
  /** Funken earned per day, for the summary after a workout. */
  byDay: Map<DayKey, number>;
  milestoneBonus: number;
  tier: Tier;
  next?: Tier;
}

export function computeFunken(
  xpByDay: ReadonlyMap<DayKey, number>,
  streakByDay: ReadonlyMap<DayKey, number>,
  currentStreak: number,
  longestStreak: number,
  log: readonly ShopEntry[],
  /** Funken earned outside of XP (arena rewards, see domain/arena/rewards.ts). */
  extra = 0,
): Funken {
  const byDay = new Map<DayKey, number>();
  let earned = 0;
  for (const [day, xp] of xpByDay) {
    const funken = Math.floor((xp / XP_PER_FUNKE) * tierFor(streakByDay.get(day) ?? 0).mult);
    if (funken <= 0) continue;
    byDay.set(day, funken);
    earned += funken;
  }
  let milestoneBonus = 0;
  for (const [days, bonus] of MILESTONE_BONUS) if (longestStreak >= days) milestoneBonus += bonus;
  // Opened loot chests (domain/loot.ts) pay on top; they are not part of `byDay`, which stands for training itself.
  earned += milestoneBonus + Math.max(0, Math.round(extra)) + openedFunken(log);
  // A look can be owned only once. The same look bought on two phones before they met (two lines with different times)
  // is paid once; shields are bought again and again, so each of them counts.
  const paidLooks = new Set<string>();
  let spent = 0;
  for (const e of log) {
    const item = itemById(e.id);
    if (!item) continue;
    if (item.slot) {
      if (paidLooks.has(item.id)) continue;
      paidLooks.add(item.id);
    }
    spent += item.price;
  }
  return {
    earned,
    spent,
    balance: Math.max(0, earned - spent),
    byDay,
    milestoneBonus,
    tier: tierFor(currentStreak),
    next: nextTier(currentStreak),
  };
}

/** Shields bought per day, as the streak calculation wants them. */
export function boughtShieldsByDay(log: readonly ShopEntry[]): Map<DayKey, number> {
  const map = new Map<DayKey, number>();
  const days = [...log.filter((e) => e.id === 'shield').map((e) => e.day), ...openedShieldDays(log)];
  for (const day of days) map.set(day, (map.get(day) ?? 0) + 1);
  return map;
}

/** Everything bought, plus the titles found in loot chests. */
export const ownedIds = (shop: ShopState | undefined) =>
  new Set([...(shop?.log ?? []).map((e) => e.id), ...openedTitles(shop?.log ?? [])]);

/** The equipped item of a slot, falling back to the default when it is not owned (after a restore, say). */
export function equippedId(shop: ShopState | undefined, slot: ShopSlot): string {
  const id = shop?.equipped[slot];
  if (!id || id === 'default') return 'default';
  return ownedIds(shop).has(id) ? id : 'default';
}

/** `locked`: a forged thing whose ingredients are not owned yet. */
export type BuyResult = 'ok' | 'poor' | 'owned' | 'maxShields' | 'unknown' | 'locked';

export function canBuy(shop: ShopState | undefined, id: string, balance: number, shieldsHeld: number): BuyResult {
  const item = itemById(id);
  if (!item) return 'unknown';
  const owned = ownedIds(shop);
  if (item.slot && owned.has(id)) return 'owned';
  if (item.requires?.some((part) => !owned.has(part))) return 'locked';
  if (!item.slot && shieldsHeld >= MAX_SHIELDS_HELD) return 'maxShields';
  return balance >= item.price ? 'ok' : 'poor';
}

/** Merges the purchases of two devices: nothing bought is ever lost, the newer equipment choice wins. */
export function mergeShop(newer: ShopState | undefined, older: ShopState | undefined): ShopState | undefined {
  if (!newer && !older) return undefined;
  const log = new Map<string, ShopEntry>();
  for (const e of [...(older?.log ?? []), ...(newer?.log ?? [])]) log.set(`${e.id}@${e.at}`, e);
  return { log: [...log.values()].sort((a, b) => a.at - b.at), equipped: { ...older?.equipped, ...newer?.equipped } };
}

export interface WeekStreak {
  current: number;
  longest: number;
  /** Training days in the running week and what counts as a good week. */
  thisWeek: number;
  target: number;
}

/**
 * Weeks in a row with enough training: as many days as planned, at least two and at most three. A week fully on
 * vacation neither counts nor breaks, and the running week never breaks the chain.
 */
export function computeWeekStreak(
  trainingDays: ReadonlySet<DayKey>,
  plan: Pick<PlanState, 'trainingDaysHistory' | 'vacations'>,
  today: DayKey,
): WeekStreak {
  const days = [...trainingDays].filter((d) => d <= today).sort();
  const first = days[0];
  const thisStart = weekStart(today);
  const targetOf = (start: DayKey) => Math.min(3, Math.max(2, plannedWeekdays(plan.trainingDaysHistory, start).length));
  const countIn = (start: DayKey) => {
    let n = 0;
    for (let i = 0; i < 7; i++) if (trainingDays.has(addDays(start, i))) n++;
    return n;
  };
  const result: WeekStreak = { current: 0, longest: 0, thisWeek: countIn(thisStart), target: targetOf(thisStart) };
  if (!first) return result;
  let current = 0;
  for (let start = weekStart(first); start <= thisStart; start = addDays(start, 7)) {
    const good = countIn(start) >= targetOf(start);
    const vacation = Array.from({ length: 7 }, (_, i) => isVacation(plan, addDays(start, i))).every(Boolean);
    if (good) current++;
    else if (vacation) continue;
    else if (start < thisStart) current = 0;
    result.longest = Math.max(result.longest, current);
  }
  result.current = current;
  return result;
}

/** The most valuable look the balance is enough for and that is not owned yet (shields are no look, forged things need their ingredients). */
export function bestAffordable(shop: ShopState | undefined, balance: number): ShopItem | undefined {
  const owned = ownedIds(shop);
  let best: ShopItem | undefined;
  for (const item of ITEMS) {
    if (!item.slot || owned.has(item.id) || item.price > balance) continue;
    if (item.requires?.some((part) => !owned.has(part))) continue;
    if (!best || item.price > best.price) best = item;
  }
  return best;
}
