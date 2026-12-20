/** Checks "Meine Reise": input, answers of the two services, counting, the marker and the milestones. Run: npm run simulate:journey */
import { distanceM } from '../src/domain/geo';
import {
  coveredAt,
  DETOUR,
  lineUpTo,
  milestones,
  parsePlaces,
  parseRoute,
  placeQuery,
  roundCoord,
  SHORT_TRIP_M,
  stationCount,
  straightRoute,
  tripPercent,
  tripProgress,
  weeklyMetres,
  yearLegs,
  type Place,
  type Trips,
} from '../src/domain/journey';
import { tripStops } from '../src/ui/cardio/trip-stops';
import { TOWNS } from '../src/ui/cardio/towns';

let failed = 0;
const check = (name: string, ok: boolean, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? `  (${detail})` : ''}`);
};
const query = (input: string) => JSON.stringify(placeQuery(input));

check('a postcode is a postcode', query(' 80331 ') === '{"postcode":"80331"}');
check('the town after a postcode is not sent', query('80331 München') === '{"postcode":"80331"}');
check('a town is a town', query('Bad  Tölz') === '{"town":"Bad Tölz"}');
check('a town ending in -straße is allowed', query('Neustadt an der Weinstraße') === '{"town":"Neustadt an der Weinstraße"}');
check('a house number is refused', placeQuery('Musterweg 5, 80331 München') === 'address' && placeQuery('Ring 3') === 'address');
check('a street with a town is refused', placeQuery('Hauptstraße, Ulm') === 'address');
check('one letter is too short', placeQuery('a') === 'short');
check('coordinates are kept to about 1 km', roundCoord(48.137432) === 48.14 && roundCoord(11.575491) === 11.58);

const found = parsePlaces(
  [
    { lat: '48.1371', lon: '11.5754', name: '80331', address: { city: 'München', state: 'Bayern', country_code: 'de' } },
    { lat: '48.1372', lon: '11.5755', name: '80331', address: { city: 'München', state: 'Bayern', country_code: 'de' } },
  ],
  true,
);
check('a postcode answers with the town, once', found.length === 1 && found[0]!.name === 'München' && found[0]!.info === 'Bayern');
const abroad = parsePlaces([{ lat: '48.858', lon: '2.294', name: 'Eiffelturm', address: { city: 'Paris', country_code: 'fr', country: 'Frankreich' } }]);
check('a sight keeps its own name', abroad[0]?.name === 'Eiffelturm' && abroad[0].info === 'Frankreich');
const city = parsePlaces([{ lat: '53.55', lon: '10', name: 'Hamburg', address: { city: 'Hamburg', country_code: 'de', country: 'Deutschland' } }]);
check('a city state still says where it is', city[0]?.info === 'Deutschland');
check('nonsense gives no places', parsePlaces({ error: 'x' }).length === 0 && parsePlaces([{ lat: 'a' }]).length === 0);

const way = parseRoute({ code: 'Ok', routes: [{ distance: 1234.4, geometry: { coordinates: [[11.5, 48.1], [11.6, 48.2]] } }] });
check('the router answer is turned into lat/lon', way?.metres === 1234 && way.line[0]![0] === 48.1 && way.line[0]![1] === 11.5);
check('no route, no way', parseRoute({ code: 'NoRoute', routes: [] }) === undefined);

const munich: Place = { name: 'München', lat: 48.14, lon: 11.58 };
const hamburg: Place = { name: 'Hamburg', lat: 53.55, lon: 10.0 };
const air = distanceM(munich, hamburg);
const straight = straightRoute(munich, hamburg);
check('offline: straight line times 1.3', straight.metres === Math.round(air * DETOUR), `${Math.round(straight.metres / 1000)} km`);

const day = 86_400_000;
const start = 100 * day;
const log = (kind: string, km: number, endedAt: number) => ({ kind, distanceM: km * 1000, endedAt });
const logs = [log('run', 8, start - day), log('run', 5, start + day), log('walk', 3, start + 2 * day), log('bike', 20, start + 3 * day), log('swim', 1, start + 4 * day), { kind: 'run', endedAt: start + day }];
const trip = { startedAt: start, metres: 7_000 };
const foot = tripProgress(logs, trip, 'foot');
check('on foot: running and walking since the start', foot.done === 8_000 && foot.count === 2, `${foot.done}`);
check('arrival caps the way and names the day', foot.covered === 7_000 && foot.left === 0 && foot.share === 1 && foot.arrivedAt === start + 2 * day);
const bike = tripProgress(logs, { startedAt: start, metres: 100_000 }, 'bike');
check('by bike: only the rides', bike.done === 20_000 && bike.arrivedAt === undefined && Math.abs(bike.share - 0.2) < 1e-9);
const old = [...logs, log('run', 2, start - 60 * day)];
check('weekly average over four weeks', weeklyMetres(old, 'foot', start + 5 * day) === 4_000, `${weeklyMetres(old, 'foot', start + 5 * day)}`);
check('a beginner is not divided by four', weeklyMetres([log('run', 5, start)], 'foot', start + day) === 5_000);
check('after two weeks it is half', weeklyMetres([log('run', 6, start), log('run', 4, start + 10 * day)], 'foot', start + 14 * day) === 5_000);
check('no outing, no pace', weeklyMetres([], 'foot', start) === 0);
check('percent: one decimal while small', tripPercent(0.0123) === 1.2 && tripPercent(0.234) === 23);
check('percent: never 100 before arrival', tripPercent(0.9999) === 99 && tripPercent(1) === 100);
// 0.29 * 100 is 28.999999999999996 in floating point: exact shares must not lose a percent.
check('percent: 29 of 100 is 29', tripPercent(29 / 100) === 29 && tripPercent(58_000 / 100_000) === 58 && tripPercent(0.057) === 5.7);

const north = lineUpTo(
  [
    [48, 11],
    [49, 11],
    [49.5, 11],
  ],
  0.5,
);
check('the marker sits half way along the line', north.length === 2 && Math.abs(north[1]![0] - 48.75) < 0.01, `${north.at(-1)![0]}`);
check('at the start only the start', lineUpTo(straight.line, 0).at(-1)![0] === munich.lat);
check('at the end the goal', Math.abs(lineUpTo(straight.line, 1).at(-1)![0] - hamburg.lat) < 1e-6);

// A way along the A9 and A7: Ingolstadt, Nürnberg, Würzburg, Kassel, Hannover.
const road = {
  from: munich,
  to: hamburg,
  metres: 780_000,
  line: [
    [48.14, 11.58],
    [48.76, 11.42],
    [49.45, 11.08],
    [49.79, 9.95],
    [51.31, 9.49],
    [52.37, 9.73],
    [53.55, 10.0],
  ] as [number, number][],
};
const stops = milestones(road, TOWNS);
const names = stops.map((s) => s.name);
check('towns on the way become milestones', names.includes('Nürnberg') && names.includes('Kassel') && names.includes('Hannover'), names.join(', '));
check('start and goal are no milestones', !names.includes('München') && !names.includes('Hamburg'));
check('milestones are in order and within the maximum', stops.length <= stationCount(road.metres) && stops.every((s, i) => i === 0 || s.at > stops[i - 1]!.at));
check('no town far from the way', !names.includes('Berlin') && !names.includes('Köln'));
check('a short walk passes no listed town', milestones({ ...straightRoute(munich, { ...munich, name: 'x', lat: 48.2 }), from: munich, to: { ...munich, name: 'x' } }, TOWNS).length === 0);

// About one stop every 40 km: the number of stations follows the length.
check('stations: 8 for anything short', stationCount(5_000) === 8 && stationCount(150_000) === 8 && stationCount(320_000) === 8);
check('stations: one about every 40 km', stationCount(780_000) === 20 && stationCount(1_200_000) === 30);
check('stations: at most 60', stationCount(5_000_000) === 60);
const gaps = [0, ...stops.map((s) => s.at), road.metres].map((at, i, all) => (i ? at - all[i - 1]! : 0)).slice(1);
check('a long way has a stop every 30 to 60 km or so', stops.length >= 14 && Math.max(...gaps) <= 90_000 && Math.min(...gaps.slice(0, -1)) >= 25_000, `${stops.length} stops, longest stretch ${Math.round(Math.max(...gaps) / 1000)} km`);
// The first hundred or so towns come first in the list, so the stops he saw before are still there.
const before = milestones(road, TOWNS.slice(0, TOWNS.findIndex((t) => t[0] === 'Malmö') + 1), 8).map((s) => s.name);
check('the stops of the old list are kept', before.every((n) => names.includes(n)), before.join(', '));

// Nothing is stored: a trip saved by an older version (no later fields) gets its stops from the line alone.
const stored = JSON.parse(JSON.stringify({ from: munich, to: hamburg, startedAt: 1, metres: road.metres, line: road.line, estimated: false }));
check('an old stored trip gets the longer list', tripStops(stored).length === stops.length);
check('a short trip (under 40 km) keeps only half way', SHORT_TRIP_M === 40_000 && tripStops({ ...stored, metres: 30_000 }).map((s) => s.name).join() === 'Halbzeit');
check('a long way without a listed town falls back to half way', tripStops({ ...stored, metres: 60_000, line: [[0, 0], [0, 0.5]] }).map((s) => s.name).join() === 'Halbzeit');
check('a trip without a line has no stops and does not fail', tripStops({ ...stored, line: [] }).length === 0);

// The year map: how far a trip got within one calendar year.
const at = (y: number, m: number, d: number) => new Date(y, m, d, 12).getTime();
const ride = (km: number, when: number) => ({ kind: 'run', distanceM: km * 1000, endedAt: when });
const yearLogs = [ride(40, at(2025, 11, 20)), ride(30, at(2026, 0, 5)), ride(50, at(2026, 5, 1)), ride(20, at(2026, 11, 28)), ride(900, at(2027, 0, 2))];
const yearTrip = { from: munich, to: hamburg, startedAt: at(2025, 11, 1), metres: 780_000, line: road.line, estimated: false };
check('covered by a moment counts only what ended by then', coveredAt(yearLogs, yearTrip, 'foot', at(2025, 11, 31)) === 40_000 && coveredAt(yearLogs, yearTrip, 'foot', at(2026, 5, 30)) === 120_000);
const tripsNow: Trips = { foot: yearTrip, done: [] };
const legs = yearLegs(tripsNow, yearLogs, 2026, at(2026, 11, 31));
check('the year takes the distance of that year only', legs.length === 1 && legs[0]!.before === 40_000 && legs[0]!.upto === 140_000 && legs[0]!.open, legs.map((l) => `${l.before}-${l.upto}`).join());
check('the present year stops at today', yearLegs(tripsNow, yearLogs, 2026, at(2026, 2, 1))[0]!.upto === 70_000);
check('a year without progress has no leg', yearLegs(tripsNow, yearLogs, 2024, at(2026, 11, 31)).length === 0 && yearLegs({ done: [] }, yearLogs, 2026, at(2026, 11, 31)).length === 0);
check('the next year picks up from where it was', yearLegs(tripsNow, yearLogs, 2027, at(2027, 5, 1))[0]!.before === 140_000);
const finished: Trips = { done: [{ group: 'foot', from: 'München', to: 'Salzburg', metres: 100_000, startedAt: at(2026, 0, 1), arrivedAt: at(2026, 5, 1) }] };
const doneLegs = yearLegs(finished, yearLogs, 2026, at(2026, 11, 31));
check('a finished trip from before the line was kept still counts, without a line', doneLegs.length === 1 && doneLegs[0]!.line === undefined && !doneLegs[0]!.open && doneLegs[0]!.upto - doneLegs[0]!.before === 100_000, `${doneLegs[0]?.upto}`);
const withLine: Trips = { done: [{ ...finished.done[0]!, line: [[48.14, 11.58], [47.8, 13.04]] }] };
check('a finished trip with a line can be drawn', yearLegs(withLine, yearLogs, 2026, at(2026, 11, 31))[0]!.line?.length === 2);

if (failed) process.exitCode = 1;
console.log(failed ? `\n${failed} checks failed` : '\nall journey checks passed');
