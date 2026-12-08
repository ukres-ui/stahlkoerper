/** Badge definitions (chapter 9.5). Only real entries count, never self reported onboarding values. */
import { GAME } from './gamification.config';

export type Tier = 'bronze' | 'silver' | 'gold';

export type BadgeGroup =
  | 'record'
  | 'milestone'
  | 'volume'
  | 'streak'
  | 'workouts'
  | 'core'
  | 'endurance'
  | 'nutrition'
  | 'consistency'
  | 'technique'
  | 'explorer';

export type Metric =
  | 'record'
  | 'dayPushups'
  | 'totalPushups'
  | 'longestStreak'
  | 'workouts'
  | 'coreWorkouts'
  | 'plankSec'
  | 'cardioKm'
  | 'longestRunKm'
  | 'cardioMinutes'
  | 'foodDays'
  | 'proteinDays'
  | 'waterDays'
  | 'weeks3'
  | 'qualitySets'
  | 'cameraReps'
  | 'variants'
  | 'earlySessions'
  | 'restCheckins'
  | 'usedScanner'
  | 'usedGps'
  | 'usedBackup';

export type MetricValues = Record<Metric, number>;

export interface BadgeDef {
  id: string;
  group: BadgeGroup;
  family: string;
  tier: Tier;
  metric: Metric;
  threshold: number;
}

const TIERS: Tier[] = ['bronze', 'silver', 'gold'];

const family = (name: string, group: BadgeGroup, metric: Metric, thresholds: [number, number, number]): BadgeDef[] =>
  thresholds.map((threshold, i) => ({ id: `${name}_${i + 1}`, family: name, group, tier: TIERS[i]!, metric, threshold }));

const milestones: BadgeDef[] = GAME.milestones.map((value) => ({
  id: `mile_${value}`,
  family: 'mile',
  group: 'milestone',
  tier: value < 30 ? 'bronze' : value < 75 ? 'silver' : 'gold',
  metric: 'record',
  threshold: value,
}));

export const BADGES: readonly BadgeDef[] = [
  ...family('record', 'record', 'record', [5, 35, 70]),
  ...family('daypush', 'record', 'dayPushups', [50, 150, 300]),
  ...milestones,
  ...family('total', 'volume', 'totalPushups', [100, 1000, 10000]),
  ...family('total_big', 'volume', 'totalPushups', [500, 5000, 25000]),
  ...family('streak', 'streak', 'longestStreak', [3, 14, 50]),
  ...family('streak_long', 'streak', 'longestStreak', [7, 30, 100]),
  ...family('workouts', 'workouts', 'workouts', [1, 25, 100]),
  ...family('core', 'core', 'coreWorkouts', [1, 15, 60]),
  ...family('plank', 'core', 'plankSec', [60, 120, 180]),
  ...family('distance', 'endurance', 'cardioKm', [5, 50, 250]),
  ...family('longrun', 'endurance', 'longestRunKm', [2, 5, 10]),
  ...family('cardiotime', 'endurance', 'cardioMinutes', [60, 600, 3000]),
  ...family('food', 'nutrition', 'foodDays', [3, 30, 100]),
  ...family('protein', 'nutrition', 'proteinDays', [3, 20, 75]),
  ...family('water', 'nutrition', 'waterDays', [3, 20, 75]),
  ...family('weeks', 'consistency', 'weeks3', [2, 12, 40]),
  ...family('early', 'consistency', 'earlySessions', [1, 10, 40]),
  ...family('rest', 'consistency', 'restCheckins', [1, 10, 30]),
  ...family('quality', 'technique', 'qualitySets', [1, 15, 60]),
  ...family('camreps', 'technique', 'cameraReps', [50, 500, 3000]),
  ...family('variants', 'explorer', 'variants', [2, 4, 7]),
  { id: 'explore_scan', family: 'explore_scan', group: 'explorer', tier: 'bronze', metric: 'usedScanner', threshold: 1 },
  { id: 'explore_gps', family: 'explore_gps', group: 'explorer', tier: 'bronze', metric: 'usedGps', threshold: 1 },
  { id: 'explore_backup', family: 'explore_backup', group: 'explorer', tier: 'silver', metric: 'usedBackup', threshold: 1 },
];

export const badgeById = (id: string) => BADGES.find((b) => b.id === id);

export const badgeXp = (tier: Tier) => GAME.xp.badge[tier];

export const isUnlocked = (badge: BadgeDef, values: MetricValues) => values[badge.metric] >= badge.threshold;

export const badgeProgress = (badge: BadgeDef, values: MetricValues) => Math.min(1, values[badge.metric] / badge.threshold);
