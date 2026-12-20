/**
 * "Vom Meer zum Gipfel": every recorded kilometre moves one marker from the Danish border to the
 * Zugspitze. Pure display on top of the stored distances; nothing about counting changes.
 */
import { distanceM } from './geo';

/** Rough road kilometres from the start. */
export const STOPS = [
  { id: 'flensburg', km: 0 },
  { id: 'handewitt', km: 7 },
  { id: 'tarp', km: 18 },
  { id: 'schleswig', km: 38 },
  { id: 'rendsburg', km: 68 },
  { id: 'kiel', km: 106 },
  { id: 'neumuenster', km: 140 },
  { id: 'hamburg', km: 208 },
  { id: 'lueneburg', km: 262 },
  { id: 'celle', km: 346 },
  { id: 'hannover', km: 388 },
  { id: 'goettingen', km: 511 },
  { id: 'kassel', km: 558 },
  { id: 'fulda', km: 662 },
  { id: 'wuerzburg', km: 768 },
  { id: 'nuernberg', km: 878 },
  { id: 'ingolstadt', km: 970 },
  { id: 'muenchen', km: 1050 },
  { id: 'garmisch', km: 1139 },
  { id: 'zugspitze', km: 1160 },
] as const;

export type Stop = (typeof STOPS)[number];
export type StopId = Stop['id'];

export const JOURNEY_KM: number = STOPS[STOPS.length - 1]!.km;

export const totalKm = (logs: readonly { distanceM?: number }[]) => logs.reduce((a, c) => a + (c.distanceM ?? 0), 0) / 1000;

export function journeyAt(km: number) {
  let index = 0;
  while (index + 1 < STOPS.length && STOPS[index + 1]!.km <= km) index++;
  const last = STOPS[index]!;
  const next: Stop | undefined = STOPS[index + 1];
  return {
    km,
    index,
    last,
    next,
    toNext: next ? next.km - km : 0,
    /** Share of the current leg, 0..1. */
    share: next ? Math.max(0, km - last.km) / (next.km - last.km) : 1,
  };
}

/** Places reached when the total grows from one value to another. */
export const stopsPassed = (fromKm: number, toKm: number): Stop[] => STOPS.filter((s) => s.km > fromKm && s.km <= toKm);

/*
 * "Meine Reise": a trip from his own town to a place he picks. Pure logic only; the requests live in
 * ui/cardio/trip-api.ts. Nothing is counted differently: the stored distances are simply added up.
 */

export type TripGroup = 'foot' | 'bike';
export type LatLonPair = [number, number];

export interface Place {
  name: string;
  /** State or country, to tell places with the same name apart. */
  info?: string;
  lat: number;
  lon: number;
}

export interface Trip {
  from: Place;
  to: Place;
  startedAt: number;
  /** Length of the way in metres. */
  metres: number;
  line: LatLonPair[];
  /** The router was not reachable: straight line times DETOUR. */
  estimated: boolean;
  celebrated?: boolean;
}

export interface DoneTrip {
  group: TripGroup;
  from: string;
  to: string;
  metres: number;
  startedAt: number;
  arrivedAt: number;
  /** A coarse copy of the way, kept for the year map. Trips finished before this existed have none. */
  line?: LatLonPair[];
}

export interface Trips {
  foot?: Trip;
  bike?: Trip;
  /** Last start, offered again for the next trip. */
  home?: Place;
  done: DoneTrip[];
}

interface Outing {
  kind: string;
  distanceM?: number;
  endedAt: number;
}

export const TRIP_KINDS: Record<TripGroup, readonly string[]> = { foot: ['run', 'walk'], bike: ['bike'] };
/** Roads are longer than the straight line; used without a router. */
export const DETOUR = 1.3;
export const MIN_TRIP_M = 1000;

const outings = <T extends Outing>(logs: readonly T[], group: TripGroup, since: number): T[] =>
  logs.filter((l) => TRIP_KINDS[group].includes(l.kind) && l.endedAt > since && (l.distanceM ?? 0) > 0);

/** What counts for a trip: this group's distances that ended after the start. */
export function tripProgress(logs: readonly Outing[], trip: Pick<Trip, 'startedAt' | 'metres'>, group: TripGroup) {
  const list = outings(logs, group, trip.startedAt).sort((a, b) => a.endedAt - b.endedAt);
  let done = 0;
  let arrivedAt: number | undefined;
  for (const l of list) {
    done += l.distanceM!;
    if (arrivedAt === undefined && done >= trip.metres) arrivedAt = l.endedAt;
  }
  const covered = Math.min(done, trip.metres);
  return { done, covered, left: trip.metres - covered, share: trip.metres > 0 ? covered / trip.metres : 0, arrivedAt, count: list.length };
}

/**
 * Average metres per week over the last four weeks, 0 without any outing. Weeks before his very first
 * outing do not count, so a beginner is not told that it will take four times as long.
 */
export function weeklyMetres(logs: readonly Outing[], group: TripGroup, now: number): number {
  const all = outings(logs, group, -Infinity);
  const first = all.reduce((a, l) => Math.min(a, l.endedAt), now);
  const weeks = Math.min(4, Math.max(1, (now - first) / (7 * 86_400_000)));
  return all.filter((l) => l.endedAt > now - 28 * 86_400_000).reduce((a, l) => a + l.distanceM!, 0) / weeks;
}

/** Share of the way as a number for the screen: one decimal while it is small, never 100 before arrival. */
export function tripPercent(share: number): number {
  // Rounded to six decimals first: 0.29 * 100 is 28.999999999999996 and would show 28 instead of 29.
  const percent = Math.round(Math.min(1, Math.max(0, share)) * 100 * 1e6) / 1e6;
  return percent < 10 ? Math.floor(percent * 10) / 10 : Math.floor(percent);
}

/** About 1 km: enough for a trip, too coarse to find a house. */
export const roundCoord = (value: number) => Math.round(value * 100) / 100;

/** A postcode or a town name. Anything with a house number is refused before it leaves the phone. */
export type PlaceQuery = { postcode: string } | { town: string };
export function placeQuery(input: string): PlaceQuery | 'short' | 'address' {
  const text = input.trim().replace(/\s+/g, ' ');
  if (text.length < 2) return 'short';
  if (/^\d{5}( \D*)?$/.test(text)) return { postcode: text.slice(0, 5) };
  if (/\d/.test(text) || /(straße|strasse|str\.) ?,/i.test(text)) return 'address';
  return { town: text };
}

const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined);

/** Reads a Nominatim jsonv2 answer. For a postcode the town matters, not the number. */
export function parsePlaces(json: unknown, byPostcode = false): Place[] {
  if (!Array.isArray(json)) return [];
  const places: Place[] = [];
  for (const item of json as Record<string, unknown>[]) {
    const a = (item.address ?? {}) as Record<string, unknown>;
    const lat = Number(item.lat);
    const lon = Number(item.lon);
    const town = str(a.city) ?? str(a.town) ?? str(a.village) ?? str(a.municipality) ?? str(a.suburb) ?? str(a.county);
    const name = (byPostcode ? town : str(item.name)) ?? town ?? str(item.display_name)?.split(',')[0];
    if (!name || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const country = a.country_code === 'de' ? undefined : str(a.country);
    // City states come without county and state: then at least the country is named.
    const info = [str(a.county) === name ? undefined : str(a.county), str(a.state), country].filter(Boolean).join(', ') || str(a.country);
    if (places.some((p) => p.name === name && p.info === info)) continue;
    places.push({ name, info, lat, lon });
  }
  return places;
}

const round4 = (v: number) => Math.round(v * 10_000) / 10_000;

/** Reads an OSRM answer with GeoJSON geometry. */
export function parseRoute(json: unknown): { metres: number; line: LatLonPair[] } | undefined {
  const route = (json as { routes?: { distance?: number; geometry?: { coordinates?: [number, number][] } }[] } | undefined)?.routes?.[0];
  const points = route?.geometry?.coordinates;
  if (!route?.distance || !points || points.length < 2) return undefined;
  return { metres: Math.round(route.distance), line: points.map(([lon, lat]) => [round4(lat), round4(lon)]) };
}

/** The stand-in without a router: a straight line, counted longer. */
export function straightRoute(from: Place, to: Place): { metres: number; line: LatLonPair[] } {
  const steps = 48;
  return {
    metres: Math.round(distanceM(from, to) * DETOUR),
    line: Array.from({ length: steps + 1 }, (_, i) => [round4(from.lat + ((to.lat - from.lat) * i) / steps), round4(from.lon + ((to.lon - from.lon) * i) / steps)]),
  };
}

function lengths(line: readonly LatLonPair[]): number[] {
  const along = [0];
  for (let i = 1; i < line.length; i++) {
    const [aLat, aLon] = line[i - 1]!;
    const [bLat, bLon] = line[i]!;
    along.push(along[i - 1]! + distanceM({ lat: aLat, lon: aLon }, { lat: bLat, lon: bLon }));
  }
  return along;
}

/** The part of the way already covered; its last point is where he "is". */
export function lineUpTo(line: readonly LatLonPair[], share: number): LatLonPair[] {
  if (line.length < 2) return [...line];
  const along = lengths(line);
  const target = Math.min(1, Math.max(0, share)) * along[along.length - 1]!;
  let i = 1;
  while (i < line.length - 1 && along[i]! < target) i++;
  const part = (target - along[i - 1]!) / (along[i]! - along[i - 1]! || 1);
  const a = line[i - 1]!;
  const b = line[i]!;
  return [...line.slice(0, i), [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part]];
}

export type Town = readonly [name: string, lat: number, lon: number];
export interface Milestone {
  name: string;
  /** Metres from the start, on the scale of the route length. */
  at: number;
  lat: number;
  lon: number;
}

/** Wished distance between two stations of a long trip. */
export const STATION_GAP_M = 40_000;
/** A trip shorter than this gets no town, only the "Halbzeit" station. */
export const SHORT_TRIP_M = 40_000;
const FEWEST_STATIONS = 8;
const MOST_STATIONS = 60;

/** How many stations a way may have: about one every 40 km, from 8 (as before) up to 60. */
export const stationCount = (metres: number): number => Math.min(MOST_STATIONS, Math.max(FEWEST_STATIONS, Math.round(metres / STATION_GAP_M)));

/**
 * Towns the way passes, picked from a built-in list (no extra requests). The list is ordered by
 * importance; picks keep a distance so they spread along the whole trip. Towns close to the way come first;
 * if that leaves too few stops, towns up to twice as far away fill the holes. The stations are worked out
 * again every time and never stored, so a longer list or a new maximum only changes what is shown.
 */
export function milestones(trip: Pick<Trip, 'line' | 'metres' | 'from' | 'to'>, towns: readonly Town[], max?: number): Milestone[] {
  const { line, metres } = trip;
  if (line.length < 2) return [];
  const limit = max ?? stationCount(metres);
  const along = lengths(line);
  const scale = metres / (along[along.length - 1]! || 1);
  const reach = Math.min(9000, Math.max(3000, metres * 0.015));
  const farReach = reach * 2;
  const gap = metres / (limit + 1);
  const margin = Math.max(3000, gap * 0.5);
  // A town outside the box of the way (plus its reach) can never be on it: skipped without measuring.
  const lats = line.map((p) => p[0]);
  const lons = line.map((p) => p[1]);
  const padLat = farReach / 110_574;
  const minLat = Math.min(...lats) - padLat;
  const maxLat = Math.max(...lats) + padLat;
  const padLon = farReach / (Math.cos((Math.max(Math.abs(minLat), Math.abs(maxLat)) * Math.PI) / 180) * 111_320 || 1);
  const minLon = Math.min(...lons) - padLon;
  const maxLon = Math.max(...lons) + padLon;

  const near: { name: string; lat: number; lon: number; at: number; off: number }[] = [];
  for (const [name, lat, lon] of towns) {
    if (name === trip.from.name || name === trip.to.name) continue;
    if (lat < minLat || lat > maxLat || lon < minLon || lon > maxLon) continue;
    const kx = Math.cos((lat * Math.PI) / 180) * 111_320;
    let best = Infinity;
    let at = 0;
    for (let i = 1; i < line.length; i++) {
      const ax = (line[i - 1]![1] - lon) * kx;
      const ay = (line[i - 1]![0] - lat) * 110_574;
      const dx = (line[i]![1] - lon) * kx - ax;
      const dy = (line[i]![0] - lat) * 110_574 - ay;
      const u = Math.min(1, Math.max(0, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
      const d = Math.hypot(ax + u * dx, ay + u * dy);
      if (d < best) {
        best = d;
        at = (along[i - 1]! + u * (along[i]! - along[i - 1]!)) * scale;
      }
    }
    if (best <= farReach && at >= margin && at <= metres - margin) near.push({ name, lat, lon, at, off: best });
  }

  const picked: Milestone[] = [];
  for (const distance of [reach, farReach]) {
    for (const t of near) {
      if (picked.length === limit) break;
      if (t.off > distance || picked.some((p) => p.name === t.name || Math.abs(p.at - t.at) < gap * 0.7)) continue;
      picked.push({ name: t.name, at: Math.round(t.at), lat: t.lat, lon: t.lon });
    }
  }
  return picked.sort((a, b) => a.at - b.at);
}

/*
 * The year map: how far a trip got within one calendar year. Counting is the same as `tripProgress`,
 * only cut off at the edges of the year, so nothing new is stored.
 */

/** Metres of a trip covered by a moment: this group's distances that ended after the start and by then. */
export function coveredAt(logs: readonly Outing[], trip: Pick<Trip, 'startedAt' | 'metres'>, group: TripGroup, at: number): number {
  let done = 0;
  for (const l of outings(logs, group, trip.startedAt)) if (l.endedAt <= at) done += l.distanceM!;
  return Math.min(done, trip.metres);
}

export interface YearLeg {
  group: TripGroup;
  from: Place;
  to: Place;
  metres: number;
  /** Without a line (trips finished before it was kept) the leg counts in the total but cannot be drawn. */
  line?: LatLonPair[];
  /** Metres covered before the year began, and by the end of it (or by now in the current year). */
  before: number;
  upto: number;
  /** Still on the way at the end of the year (or today): the goal is not reached yet. */
  open: boolean;
}

/** Every trip that moved on during the year, the ones he still travels and the ones he finished. */
export function yearLegs(data: Trips, logs: readonly Outing[], year: number, now: number): YearLeg[] {
  const begin = new Date(year, 0, 1).getTime();
  const end = Math.min(new Date(year + 1, 0, 1).getTime() - 1, now);
  const legs: YearLeg[] = [];
  const add = (group: TripGroup, trip: Pick<Trip, 'startedAt' | 'metres'>, from: Place, to: Place, line: LatLonPair[] | undefined) => {
    const before = coveredAt(logs, trip, group, begin - 1);
    const upto = coveredAt(logs, trip, group, end);
    if (upto - before >= 1) legs.push({ group, from, to, metres: trip.metres, line, before, upto, open: upto < trip.metres });
  };
  for (const d of data.done) {
    const first = d.line?.[0];
    const last = d.line?.at(-1);
    const place = (name: string, at?: LatLonPair): Place => ({ name, lat: at?.[0] ?? 0, lon: at?.[1] ?? 0 });
    add(d.group, d, place(d.from, first), place(d.to, last), d.line && d.line.length > 1 ? d.line : undefined);
  }
  for (const group of ['foot', 'bike'] as const) {
    const trip = data[group];
    if (trip) add(group, trip, trip.from, trip.to, trip.line);
  }
  return legs;
}
