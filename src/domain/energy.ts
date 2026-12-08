import type { CardioKind } from './types';

export const DEFAULT_WEIGHT_KG = 75;

/** kcal = MET x weight x hours (appendix B). */
export const metKcal = (met: number, weightKg: number, seconds: number) => (met * weightKg * seconds) / 3600;

const MET_BY_KIND: Record<CardioKind, number> = {
  run: 8.3,
  walk: 4.3,
  bike: 7.5,
  rope: 11,
  swim: 7,
  other: 6,
  interval: 8,
};

const KCAL_PER_KG_KM: Partial<Record<CardioKind, number>> = { run: 1.0, walk: 0.5 };

/** Estimated energy of an endurance activity. Running and walking use distance when known. */
export function cardioKcal(kind: CardioKind, seconds: number, distanceM: number | undefined, weightKg = DEFAULT_WEIGHT_KG): number {
  const perKm = KCAL_PER_KG_KM[kind];
  if (perKm && distanceM && distanceM > 0) return Math.round(perKm * weightKg * (distanceM / 1000));
  let met = MET_BY_KIND[kind];
  if (kind === 'bike' && distanceM && seconds > 0) {
    const kmh = (distanceM / seconds) * 3.6;
    met = kmh < 16 ? 4 : kmh < 19 ? 6.8 : kmh < 22 ? 8 : kmh < 26 ? 10 : 12;
  }
  return Math.round(metKcal(met, weightKg, seconds));
}

/** Pace in seconds per kilometre, undefined when the distance is too short to be meaningful. */
export function paceSecPerKm(seconds: number, distanceM: number | undefined): number | undefined {
  if (!distanceM || distanceM < 50 || seconds <= 0) return undefined;
  return seconds / (distanceM / 1000);
}

export const speedKmh = (seconds: number, distanceM: number | undefined) =>
  distanceM && seconds > 0 ? (distanceM / seconds) * 3.6 : undefined;
