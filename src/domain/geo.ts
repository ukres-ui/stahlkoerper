/** GPS processing (chapter 7.2). Pure functions: points in, numbers out. */
import type { RoutePoint } from './types';

export const GPS = {
  earthRadiusM: 6_371_000,
  maxAccuracyM: 25,
  readyAccuracyM: 20,
  minStepM: 3,
  maxSpeed: { run: 12, walk: 12, bike: 25 } as const,
  gapSec: 15,
  autoPauseSpeed: 0.5,
  autoPauseSec: 8,
  elevationThresholdM: 3,
  simplifyToleranceM: 5,
} as const;

export type GpsKind = keyof typeof GPS.maxSpeed;

const rad = (deg: number) => (deg * Math.PI) / 180;

/** Haversine distance in metres (appendix B). */
export function distanceM(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * GPS.earthRadiusM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** One dimensional Kalman filter per coordinate, weighted by the reported accuracy. */
class Smoother {
  private lat = 0;
  private lon = 0;
  private variance = -1;
  private time = 0;
  /** Expected movement noise in metres per second. */
  private readonly q: number;

  constructor(q: number) {
    this.q = q;
  }

  reset() {
    this.variance = -1;
  }

  /** The state before a position, so that a position that is thrown away afterwards leaves no trace. */
  save() {
    return { lat: this.lat, lon: this.lon, variance: this.variance, time: this.time };
  }

  load(state: ReturnType<Smoother['save']>) {
    this.lat = state.lat;
    this.lon = state.lon;
    this.variance = state.variance;
    this.time = state.time;
  }

  next(p: { lat: number; lon: number; acc: number; t: number }) {
    const acc = Math.max(1, p.acc);
    if (this.variance < 0) {
      this.lat = p.lat;
      this.lon = p.lon;
      this.variance = acc * acc;
    } else {
      this.variance += (Math.max(0, p.t - this.time) / 1000) * this.q * this.q;
      const k = this.variance / (this.variance + acc * acc);
      this.lat += k * (p.lat - this.lat);
      this.lon += k * (p.lon - this.lon);
      this.variance *= 1 - k;
    }
    this.time = p.t;
    return { lat: this.lat, lon: this.lon };
  }
}

export type RejectReason = 'accuracy' | 'stale' | 'speed' | 'jitter';

export interface TrackState {
  points: RoutePoint[];
  distanceM: number;
  movingMs: number;
  /** Seconds for each completed kilometre. */
  splitsSec: number[];
  /** Distance marks (m) of manual laps. */
  lapMarks: number[];
  lapTimesSec: number[];
  elevationGainM: number;
  autoPaused: boolean;
  gaps: number;
}

export interface TrackEvent {
  type: 'point' | 'split' | 'autoPause' | 'autoResume' | 'gap' | 'rejected';
  km?: number;
  splitSec?: number;
  reason?: RejectReason;
}

/**
 * Collects a recording. Feed it raw positions with `add`; it filters, smooths and measures.
 * Manual pauses are handled with `pause` and `resume`.
 */
export class Tracker {
  readonly state: TrackState = {
    points: [],
    distanceM: 0,
    movingMs: 0,
    splitsSec: [],
    lapMarks: [],
    lapTimesSec: [],
    elevationGainM: 0,
    autoPaused: false,
    gaps: 0,
  };

  private readonly smoother: Smoother;
  private readonly kind: GpsKind;
  private readonly autoPause: boolean;
  private last?: RoutePoint;
  private lastRawTime = 0;
  private stillSince = 0;
  private paused = false;
  private resumeBreak = false;
  private splitStartMs = 0;
  private lapStartMs = 0;
  private altRef?: number;
  private altSmooth: number[] = [];

  constructor(kind: GpsKind, options: { autoPause?: boolean } = {}) {
    this.kind = kind;
    this.autoPause = options.autoPause ?? kind !== 'bike';
    this.smoother = new Smoother(kind === 'bike' ? 8 : kind === 'run' ? 4 : 2);
  }

  pause() {
    this.paused = true;
  }

  resume() {
    this.paused = false;
    this.resumeBreak = true;
    this.state.autoPaused = false;
    this.stillSince = 0;
    this.smoother.reset();
  }

  get isPaused() {
    return this.paused;
  }

  add(raw: { lat: number; lon: number; acc: number; t: number; alt?: number }): TrackEvent[] {
    if (this.paused) return [];
    if (raw.acc > GPS.maxAccuracyM) return [{ type: 'rejected', reason: 'accuracy' }];
    if (raw.t <= this.lastRawTime) return [{ type: 'rejected', reason: 'stale' }];

    const events: TrackEvent[] = [];
    const gap = this.last !== undefined && !this.resumeBreak && raw.t - this.lastRawTime > GPS.gapSec * 1000;
    const smootherBefore = this.smoother.save();
    if (gap) this.smoother.reset();
    this.lastRawTime = raw.t;
    const smooth = this.smoother.next(raw);
    const point: RoutePoint = { t: raw.t, lat: smooth.lat, lon: smooth.lon, acc: raw.acc, alt: raw.alt };

    if (!this.last || this.resumeBreak) {
      if (this.resumeBreak) point.gap = true;
      this.resumeBreak = false;
      this.push(point, events);
      return events;
    }

    const step = distanceM(this.last, point);
    const dt = (point.t - this.last.t) / 1000;
    const speed = dt > 0 ? step / dt : 0;

    if (speed > GPS.maxSpeed[this.kind]) {
      // A jump is thrown away. It must not pull the smoothing along, or the good points after it start off the path.
      this.smoother.load(smootherBefore);
      return [{ type: 'rejected', reason: 'speed' }];
    }

    if (gap) {
      // Distance across a gap is the straight line; the time is counted, the gap is marked.
      point.gap = true;
      this.state.gaps++;
      events.push({ type: 'gap' });
    }

    if (step < GPS.minStepM) {
      // Standing still: after a while the clock stops.
      this.stillSince ||= this.last.t;
      if (this.autoPause && !this.state.autoPaused && (point.t - this.stillSince) / 1000 > GPS.autoPauseSec && speed < GPS.autoPauseSpeed) {
        this.state.autoPaused = true;
        events.push({ type: 'autoPause' });
      }
      events.push({ type: 'rejected', reason: 'jitter' });
      return events;
    }

    let moving = dt;
    if (this.state.autoPaused) {
      this.state.autoPaused = false;
      events.push({ type: 'autoResume' });
      moving = Math.min(dt, step / Math.max(1, speed || 1));
    } else if (this.autoPause && speed < GPS.autoPauseSpeed && dt > GPS.autoPauseSec) {
      moving = 0;
    }
    this.stillSince = 0;
    this.state.movingMs += moving * 1000;

    const before = this.state.distanceM;
    this.state.distanceM += step;
    this.push(point, events);

    const kmBefore = Math.floor(before / 1000);
    const kmNow = Math.floor(this.state.distanceM / 1000);
    for (let km = kmBefore + 1; km <= kmNow; km++) {
      // Interpolate the moment the kilometre was crossed.
      const share = step > 0 ? (km * 1000 - before) / step : 1;
      const atMs = this.state.movingMs - moving * 1000 * (1 - share);
      const splitSec = (atMs - this.splitStartMs) / 1000;
      this.splitStartMs = atMs;
      this.state.splitsSec.push(splitSec);
      events.push({ type: 'split', km, splitSec });
    }
    return events;
  }

  lap() {
    this.state.lapMarks.push(this.state.distanceM);
    this.state.lapTimesSec.push((this.state.movingMs - this.lapStartMs) / 1000);
    this.lapStartMs = this.state.movingMs;
  }

  /** Puts stored laps back after a recording was rebuilt from its raw points. */
  restoreLaps(marks: number[], timesSec: number[]) {
    this.state.lapMarks.push(...marks);
    this.state.lapTimesSec.push(...timesSec);
    this.lapStartMs = timesSec.reduce((a, b) => a + b, 0) * 1000;
  }

  /** Pace over roughly the last 30 seconds in seconds per kilometre. */
  currentPace(now: number): number | undefined {
    const pts = this.state.points;
    const end = pts[pts.length - 1];
    if (!end || now - end.t > 10_000 || this.state.autoPaused) return undefined;
    let dist = 0;
    let i = pts.length - 1;
    while (i > 0 && end.t - pts[i - 1]!.t <= 30_000 && !pts[i]!.gap) {
      dist += distanceM(pts[i - 1]!, pts[i]!);
      i--;
    }
    const seconds = (end.t - pts[i]!.t) / 1000;
    if (dist < 15 || seconds < 5) return undefined;
    return seconds / (dist / 1000);
  }

  private push(point: RoutePoint, events: TrackEvent[]) {
    if (point.alt !== undefined) {
      this.altSmooth.push(point.alt);
      if (this.altSmooth.length > 5) this.altSmooth.shift();
      const alt = this.altSmooth.reduce((a, b) => a + b, 0) / this.altSmooth.length;
      if (this.altRef === undefined) this.altRef = alt;
      else if (alt - this.altRef >= GPS.elevationThresholdM) {
        this.state.elevationGainM += alt - this.altRef;
        this.altRef = alt;
      } else if (this.altRef - alt >= GPS.elevationThresholdM) {
        this.altRef = alt;
      }
    }
    this.last = point;
    this.state.points.push(point);
    events.push({ type: 'point' });
  }
}

/** Douglas-Peucker simplification with the tolerance in metres. */
export function simplify(points: { lat: number; lon: number }[], toleranceM: number = GPS.simplifyToleranceM): [number, number][] {
  if (points.length <= 2) return points.map((p) => [p.lat, p.lon]);
  const ref = points[0]!;
  const kx = Math.cos(rad(ref.lat)) * rad(1) * GPS.earthRadiusM;
  const ky = rad(1) * GPS.earthRadiusM;
  const xy = points.map((p) => [(p.lon - ref.lon) * kx, (p.lat - ref.lat) * ky] as const);
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length) {
    const [from, to] = stack.pop()!;
    const [ax, ay] = xy[from]!;
    const [bx, by] = xy[to]!;
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy);
    let max = 0;
    let index = -1;
    for (let i = from + 1; i < to; i++) {
      const [px, py] = xy[i]!;
      const d = len > 0 ? Math.abs(dy * px - dx * py + bx * ay - by * ax) / len : Math.hypot(px - ax, py - ay);
      if (d > max) {
        max = d;
        index = i;
      }
    }
    if (index > 0 && max > toleranceM) {
      keep[index] = 1;
      stack.push([from, index], [index, to]);
    }
  }
  return points.filter((_, i) => keep[i]).map((p) => [p.lat, p.lon]);
}

/** Fastest continuous kilometre of a recording in seconds. */
export function bestKilometre(points: RoutePoint[]): number | undefined {
  if (points.length < 2) return undefined;
  const dist = [0];
  for (let i = 1; i < points.length; i++) dist.push(dist[i - 1]! + distanceM(points[i - 1]!, points[i]!));
  let best: number | undefined;
  let start = 0;
  let lastGap = 0;
  for (let end = 1; end < points.length; end++) {
    if (points[end]!.gap) lastGap = end;
    if (start < lastGap) start = lastGap;
    while (start + 1 < end && dist[end]! - dist[start + 1]! >= 1000) start++;
    const covered = dist[end]! - dist[start]!;
    if (covered >= 1000) {
      const sec = ((points[end]!.t - points[start]!.t) / 1000) * (1000 / covered);
      if (best === undefined || sec < best) best = sec;
    }
  }
  return best;
}

export interface RouteStats {
  distanceM: number;
  seconds: number;
  splitsSec: number[];
}

/** Recomputes distance and kilometre splits of stored points (used for GPX imports). */
export function replay(points: RoutePoint[], kind: GpsKind): TrackState {
  const tracker = new Tracker(kind);
  for (const p of points) tracker.add(p);
  return tracker.state;
}
