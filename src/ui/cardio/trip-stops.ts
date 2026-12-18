/** The places a trip passes: towns from the built-in list, or half way on a short one. */
import { lineUpTo, milestones, SHORT_TRIP_M, type Milestone, type Trip } from '../../domain/journey';
import { tripText as text } from '../../i18n/cardio.de';
import { km, num } from '../../i18n/format';
import { TOWNS } from './towns';

/** Up to 100 km with one decimal, above that whole kilometres. */
export const far = (metres: number) => (metres <= 0 ? '0 km' : metres < 100_000 ? km(metres, 1) : `${num(Math.round(metres / 1000))} km`);

const halfway = (trip: Pick<Trip, 'line' | 'metres'>): Milestone => {
  const [lat, lon] = lineUpTo(trip.line, 0.5).at(-1)!;
  return { name: text.halfwayName, at: trip.metres / 2, lat, lon };
};

/**
 * About one town every 40 km, worked out again each time. Nothing is stored, so a trip begun before the longer list
 * simply gets the new stops. A short trip, or one that passes no listed town, has half way as its only stop.
 */
export function tripStops(trip: Pick<Trip, 'line' | 'metres' | 'from' | 'to'>): Milestone[] {
  if (trip.line.length < 2) return [];
  if (trip.metres < SHORT_TRIP_M) return [halfway(trip)];
  const towns = milestones(trip, TOWNS);
  return towns.length ? towns : [halfway(trip)];
}
