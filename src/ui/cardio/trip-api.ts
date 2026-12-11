/**
 * The two OpenStreetMap services of a trip: Nominatim finds a place, the FOSSGIS router finds the way.
 * Usage policy: one request per submit, at most one per second, answers are kept.
 */
import { getMeta, setMeta } from '../../data/repo';
import { parsePlaces, parseRoute, roundCoord, straightRoute, type Place, type PlaceQuery, type Trip, type TripGroup } from '../../domain/journey';
import { simplify } from '../../domain/geo';

const SEARCH = 'https://nominatim.openstreetmap.org/search';
const ROUTER = 'https://routing.openstreetmap.de/routed-';
const CACHE_SIZE = 30;

let lastCall = 0;
async function politely(): Promise<void> {
  const wait = lastCall + 1100 - Date.now();
  lastCall = Math.max(Date.now(), lastCall + 1100);
  if (wait > 0) await new Promise((done) => setTimeout(done, wait));
}

/** The start is a German postcode or town and is kept coarse; a goal may be anything anywhere. */
export async function searchPlaces(query: PlaceQuery, purpose: 'start' | 'goal'): Promise<Place[]> {
  const params = new URLSearchParams({ format: 'jsonv2', addressdetails: '1', limit: '5', 'accept-language': 'de' });
  if ('postcode' in query) {
    params.set('postalcode', query.postcode);
    params.set('countrycodes', 'de');
  } else {
    params.set('q', query.town);
    if (purpose === 'start') {
      params.set('countrycodes', 'de');
      params.set('featureType', 'settlement');
    }
  }
  const key = `${purpose}:${('postcode' in query ? query.postcode : query.town).toLowerCase()}`;
  const cache = (await getMeta<Record<string, Place[]>>('geocache')) ?? {};
  if (cache[key]) return cache[key];

  await politely();
  const response = await fetch(`${SEARCH}?${params}`, { signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error(`search ${response.status}`);
  let places = parsePlaces(await response.json(), 'postcode' in query);
  if (purpose === 'start') places = places.map((p) => ({ ...p, lat: roundCoord(p.lat), lon: roundCoord(p.lon) }));
  if (places.length) {
    const entries = [...Object.entries(cache), [key, places] as const].slice(-CACHE_SIZE);
    await setMeta('geocache', Object.fromEntries(entries));
  }
  return places;
}

export type Way = Pick<Trip, 'metres' | 'line' | 'estimated'>;

/** The real way on paths or cycle ways; without an answer the straight line. */
export async function findWay(from: Place, to: Place, group: TripGroup): Promise<Way> {
  // The full way: the router's own short version is only a handful of straight pieces on a long trip.
  const url = `${ROUTER}${group === 'bike' ? 'bike' : 'foot'}/route/v1/driving/${from.lon},${from.lat};${to.lon},${to.lat}?overview=full&geometries=geojson`;
  try {
    await politely();
    const response = await fetch(url, { signal: AbortSignal.timeout(20_000) });
    const route = response.ok ? parseRoute(await response.json()) : undefined;
    if (route) {
      // Thousands of points come back; the map needs far fewer.
      const line = simplify(
        route.line.map(([lat, lon]) => ({ lat, lon })),
        Math.max(12, route.metres / 4000),
      );
      return { metres: route.metres, line, estimated: false };
    }
  } catch {
    /* offline or router down */
  }
  return { ...straightRoute(from, to), estimated: true };
}
