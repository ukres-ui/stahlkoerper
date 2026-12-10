import type { CalorieMode, Per100, Profile, Sex } from './types';
import { clamp, round } from './util';

export const NUTRITION = {
  sexConstant: { m: 5, w: -161, x: -78 } as Record<Sex, number>,
  kcalPerKgFat: 7700,
  /** Daily deficit cap per kg body weight, about 0.5 percent of body weight per week. */
  maxDeficitPerKg: 5.5,
  maxDeficit: 500,
  maxSurplus: 400,
  cutShare: 0.15,
  buildShare: 0.075,
  minAdultKcal: 1500,
  proteinDefault: 1.8,
  proteinMin: 1.6,
  proteinMax: 2.2,
  fatPerKg: 0.7,
  fallbackKcal: 2200,
  fallbackProtein: 110,
  adultAge: 18,
  plausibilityTolerance: 0.25,
  kjPerKcal: 4.184,
  waterStepMl: 250,
} as const;

export const ageFrom = (birthYear: number | undefined, year: number) => (birthYear ? year - birthYear : undefined);

export const isMinor = (profile: Pick<Profile, 'birthYear'>, year = new Date().getFullYear()) => {
  const age = ageFrom(profile.birthYear, year);
  // Only the birth year is known: in the year of the 18th birthday the person may still be 17.
  return age !== undefined && age <= NUTRITION.adultAge;
};

/** Basal metabolic rate after Mifflin-St Jeor. */
export function bmr(weightKg: number, heightCm: number, ageYears: number, sex: Sex): number {
  return 10 * weightKg + 6.25 * heightCm - 5 * ageYears + NUTRITION.sexConstant[sex];
}

export function activityFactor(trainingDaysPerWeek: number): number {
  if (trainingDaysPerWeek <= 0) return 1.2;
  if (trainingDaysPerWeek <= 2) return 1.375;
  if (trainingDaysPerWeek <= 5) return 1.55;
  return 1.725;
}

export interface EnergyTargets {
  /** True when targets come from body data, false when generic defaults are used. */
  personal: boolean;
  /** Undefined for minors: the app gives no calorie targets then. */
  kcal?: number;
  protein: number;
  carbs?: number;
  fat?: number;
  bmr?: number;
  tdee?: number;
  mode: CalorieMode;
  belowBmr: boolean;
  /** The calculated value was raised to the safety floor. */
  floored: boolean;
  belowFloor: boolean;
  minor: boolean;
}

export function proteinTarget(profile: Profile, weightKg = profile.weightKg): number {
  if (profile.proteinTargetOverride) return Math.round(profile.proteinTargetOverride);
  if (!weightKg) return NUTRITION.fallbackProtein;
  return Math.round(weightKg * clamp(profile.proteinPerKg, NUTRITION.proteinMin, NUTRITION.proteinMax));
}

/** Values from the automatic goals (domain/goals.ts): measured activity and the protein goal that grew with the user. */
export interface AutoEnergy {
  activity: number;
  protein: number;
}

/**
 * Reference energy for growing bodies at light activity (rounded from the D-A-CH reference values). Minors never get
 * less than this and never a deficit: the number is an orientation, not a budget.
 */
export function minorFloorKcal(age: number | undefined, sex: Sex | undefined): number {
  const older = age !== undefined && age >= 15;
  if (sex === 'm') return older ? 2600 : 2300;
  if (sex === 'w') return older ? 2000 : 1900;
  return older ? 2300 : 2100;
}

export function energyTargets(profile: Profile, weightKg = profile.weightKg, year = new Date().getFullYear(), auto?: AutoEnergy): EnergyTargets {
  const minor = isMinor(profile, year);
  const age = ageFrom(profile.birthYear, year);
  const protein = auto && !profile.proteinTargetOverride ? auto.protein : proteinTarget(profile, weightKg);
  const mode: CalorieMode = minor ? 'maintain' : profile.calorieMode;

  if (minor && !auto) {
    return { personal: false, protein, mode, belowBmr: false, floored: false, belowFloor: false, minor };
  }

  let base: number | undefined;
  let total: number | undefined;
  if (weightKg && profile.heightCm && age) {
    base = bmr(weightKg, profile.heightCm, age, profile.sex ?? 'x');
    total = base * (auto ? auto.activity : activityFactor(profile.trainingDays.length));
  }

  if (minor) {
    // Never below the reference for the age, never a deficit, no manual override.
    const floor = minorFloorKcal(age, profile.sex);
    const kcal = Math.round(Math.max(floor, total ?? floor) / 50) * 50;
    const fat = Math.round((kcal * 0.3) / 9);
    return {
      personal: total !== undefined,
      kcal,
      protein,
      carbs: Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4)),
      fat,
      bmr: base ? Math.round(base) : undefined,
      tdee: total ? Math.round(total) : undefined,
      mode,
      belowBmr: false,
      floored: false,
      belowFloor: false,
      minor,
    };
  }

  let kcal: number;
  let floored = false;
  if (total === undefined) {
    kcal = NUTRITION.fallbackKcal;
  } else if (mode === 'build') {
    kcal = total + Math.min(NUTRITION.maxSurplus, total * NUTRITION.buildShare);
  } else if (mode === 'cut') {
    const deficit = Math.min(NUTRITION.maxDeficit, total * NUTRITION.cutShare, (weightKg ?? 0) * NUTRITION.maxDeficitPerKg);
    kcal = total - deficit;
  } else {
    kcal = total;
  }
  if (kcal < NUTRITION.minAdultKcal) {
    kcal = NUTRITION.minAdultKcal;
    floored = true;
  }
  kcal = Math.round(kcal / 10) * 10;

  const override = profile.kcalTargetOverride;
  if (override) {
    kcal = Math.round(override);
    floored = false;
  }

  const fat = weightKg ? Math.round(Math.max(weightKg * NUTRITION.fatPerKg, (kcal * 0.27) / 9)) : Math.round((kcal * 0.3) / 9);
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));

  return {
    personal: total !== undefined,
    kcal,
    protein,
    carbs,
    fat,
    bmr: base ? Math.round(base) : undefined,
    tdee: total ? Math.round(total) : undefined,
    mode,
    belowBmr: base !== undefined && kcal < base,
    floored,
    belowFloor: kcal < NUTRITION.minAdultKcal,
    minor,
  };
}

/** Calories of a training day that are added to the daily budget. */
export function trainingBonus(burned: number, credit: Profile['trainingCredit']): number {
  if (credit === 'none') return 0;
  return Math.round(credit === 'half' ? burned / 2 : burned);
}

export const kjToKcal = (kj: number) => kj / NUTRITION.kjPerKcal;

export const emptyPer100 = (): Per100 => ({ kcal: 0, protein: 0, carbs: 0, fat: 0 });

export interface Macros {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

export function portion(per100: Per100, grams: number): Macros {
  const f = grams / 100;
  return {
    kcal: per100.kcal * f,
    protein: per100.protein * f,
    carbs: per100.carbs * f,
    fat: per100.fat * f,
  };
}

export function sumEntries(entries: { snapshot: Per100; grams: number }[]): Macros {
  const total: Macros = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
  for (const entry of entries) {
    const p = portion(entry.snapshot, entry.grams);
    total.kcal += p.kcal;
    total.protein += p.protein;
    total.carbs += p.carbs;
    total.fat += p.fat;
  }
  return total;
}

/** True when the stated energy differs more than 25 percent from the energy of the macros. */
export function isImplausibleFood(per100: Per100): boolean {
  if (per100.protein + per100.carbs + per100.fat > 105 || per100.kcal > 950) return true;
  const fromMacros = per100.protein * 4 + per100.carbs * 4 + per100.fat * 9 + (per100.fiber ?? 0) * 2;
  const withoutFiber = fromMacros - (per100.fiber ?? 0) * 2;
  if (Math.max(per100.kcal, fromMacros) < 25) return false;
  const off = (expected: number) => Math.abs(per100.kcal - expected) / Math.max(expected, per100.kcal);
  return Math.min(off(fromMacros), off(withoutFiber)) > NUTRITION.plausibilityTolerance;
}

/** Per 100 g values from values given for one serving. */
export function per100FromServing(values: Per100, servingG: number): Per100 {
  const f = 100 / Math.max(1, servingG);
  const scale = (v: number | undefined) => (v === undefined ? undefined : round(v * f, 1));
  return {
    kcal: round(values.kcal * f),
    protein: round(values.protein * f, 1),
    carbs: round(values.carbs * f, 1),
    fat: round(values.fat * f, 1),
    sugar: scale(values.sugar),
    fiber: scale(values.fiber),
    salt: scale(values.salt),
  };
}

type Portion = { foodId: string; name: string; grams: number; snapshot: Per100 };
const portionKey = (p: Portion) => `${p.foodId === 'quick' ? p.name : p.foodId}|${Math.round(p.grams)}|${Math.round(p.snapshot.kcal)}`;

/** The same food in the same amounts, in any order: such a meal needs no second template. */
export function sameMeal(a: readonly Portion[], b: readonly Portion[]): boolean {
  if (a.length !== b.length) return false;
  const left = a.map(portionKey).sort();
  return b.map(portionKey).sort().every((k, i) => k === left[i]);
}
