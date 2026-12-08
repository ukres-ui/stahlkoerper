/**
 * "Day of the hundred" (chapter 11.3): robust fit of max = a + b * sqrt(days) with the
 * Theil-Sen estimator. The band comes from the quartiles of all pairwise slopes.
 * See docs/forecast.md.
 */
import type { DayKey } from './types';
import { addDays, diffDays } from './dates';
import { median, quantile } from './util';

export const FORECAST = {
  minPoints: 4,
  minSpanDays: 28,
  maxHorizonDays: 365 * 5,
  goal: 100,
} as const;

export interface ForecastPoint {
  day: DayKey;
  max: number;
}

export type ForecastStatus = 'reached' | 'tooFewData' | 'noTrend' | 'tooFar' | 'stale' | 'ok';

export interface Forecast {
  status: ForecastStatus;
  /** Days from today: optimistic, middle, pessimistic. */
  early?: number;
  middle?: number;
  late?: number;
  earlyDay?: DayKey;
  lateDay?: DayKey;
  /** Curve samples for the chart: day offset from today with low, mid and high values. */
  band: { day: DayKey; low: number; mid: number; high: number }[];
  points: number;
  spanDays: number;
}

/** Without a test within this time there is no forecast. */
const MAX_AGE_DAYS = 60;

export function forecast(points: ForecastPoint[], today: DayKey, goal: number = FORECAST.goal): Forecast {
  const sorted = [...points].sort((a, b) => (a.day < b.day ? -1 : 1));
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const spanDays = first && last ? diffDays(first.day, last.day) : 0;
  const base: Forecast = { status: 'tooFewData', band: [], points: sorted.length, spanDays };

  if (last && Math.max(...sorted.map((p) => p.max)) >= goal) return { ...base, status: 'reached' };
  if (!first || !last || sorted.length < FORECAST.minPoints || spanDays < FORECAST.minSpanDays) return base;

  if (diffDays(last.day, today) > MAX_AGE_DAYS) return { ...base, status: 'stale' };

  const xs = sorted.map((p) => Math.sqrt(diffDays(first.day, p.day)));
  const ys = sorted.map((p) => p.max);
  const slopes: number[] = [];
  for (let i = 0; i < xs.length; i++) {
    for (let j = i + 1; j < xs.length; j++) {
      const dx = xs[j]! - xs[i]!;
      if (dx > 0) slopes.push((ys[j]! - ys[i]!) / dx);
    }
  }
  const slope = median(slopes);
  if (slope <= 0.05) return { ...base, status: 'noTrend' };

  const nowX = Math.sqrt(Math.max(0, diffDays(first.day, today)));
  const intercept = median(ys.map((y, i) => y - slope * xs[i]!));
  // Anchor the band at today's fitted value so it starts where the user is now.
  const nowValue = intercept + slope * nowX;
  const lowSlope = Math.max(0.02, quantile(slopes, 0.25));
  const highSlope = Math.max(slope, quantile(slopes, 0.75));

  const daysUntil = (s: number) => {
    const x = nowX + (goal - nowValue) / s;
    return Math.max(0, Math.round(x * x - nowX * nowX));
  };

  const middle = daysUntil(slope);
  const early = Math.min(middle, daysUntil(highSlope));
  const late = Math.max(middle, daysUntil(lowSlope));
  if (middle > FORECAST.maxHorizonDays) return { ...base, status: 'tooFar' };

  const horizon = Math.min(late, FORECAST.maxHorizonDays);
  const band = Array.from({ length: 25 }, (_, i) => {
    const offset = Math.round((horizon * i) / 24);
    const x = Math.sqrt(Math.max(0, diffDays(first.day, today) + offset));
    const at = (s: number) => Math.min(goal, nowValue + s * (x - nowX));
    return { day: addDays(today, offset), low: at(lowSlope), mid: at(slope), high: at(highSlope) };
  });

  return {
    ...base,
    status: 'ok',
    early,
    middle,
    late: Math.min(late, FORECAST.maxHorizonDays),
    earlyDay: addDays(today, early),
    lateDay: addDays(today, Math.min(late, FORECAST.maxHorizonDays)),
    band,
  };
}
