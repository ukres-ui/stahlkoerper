import type { PlanState, Profile, Weekday } from '../domain/types';
import { toDayKey } from '../domain/dates';

export const DEFAULT_DAYS: Weekday[] = [0, 2, 4];

export function defaultProfile(now = Date.now()): Profile {
  return {
    id: 'me',
    createdAt: now,
    updatedAt: now,
    name: '',
    startMaxPushups: 0,
    goalPushups: 100,
    trainingDays: [...DEFAULT_DAYS],
    equipment: [],
    calorieMode: 'maintain',
    proteinPerKg: 1.8,
    trainingCredit: 'half',
    wristPain: 'none',
    waterGoalMl: 2500,
    foodEnabled: true,
    microSets: false,
    sound: true,
    speech: true,
    haptics: true,
    coach: true,
    theme: 'dark',
    reducedMotion: false,
    mapTiles: false,
    offLookup: true,
    reminderTime: '18:00',
    autoEndSet: true,
    depthAngle: 115,
    upAngle: 155,
    units: 'metric',
  };
}

export function defaultPlan(days: Weekday[] = DEFAULT_DAYS, now = Date.now()): PlanState {
  const today = toDayKey(now);
  return {
    id: 'plan',
    updatedAt: now,
    programStart: today,
    overrides: {},
    vacations: [],
    runWeek: 1,
    runSessionsDone: 0,
    trainingDaysHistory: [{ from: today, days: [...days] }],
  };
}
