/** The places a trip passes: towns from the built-in list, or half way on a short one. */
import { lineUpTo, milestones, type Milestone, type Trip } from '../../domain/journey';
import { tripText as text } from '../../i18n/cardio.de';
import { km, num } from '../../i18n/format';
import { TOWNS } from './towns';

/** Up to 100 km with one decimal, above that whole kilometres. */
export const far = (metres: number) => (metres <= 0 ? '0 km' : metres < 100_000 ? km(metres, 1) : `${num(Math.round(metres / 1000))} km`);

export function tripStops(trip: Trip): Milestone[] {
  const towns = milestones(trip, TOWNS);
  if (towns.length) return towns;
  // A short trip passes no town on the list: half way is the stop then.
  const [lat, lon] = lineUpTo(trip.line, 0.5).at(-1)!;
  return [{ name: text.halfwayName, at: trip.metres / 2, lat, lon }];
}
