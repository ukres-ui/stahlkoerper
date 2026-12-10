/** What the map draws on top of a route: kilometre marks, pace colours and the heading. Pure functions. */
import { distanceM } from './geo';

export interface LatLon {
  lat: number;
  lon: number;
}

export interface TimedPoint extends LatLon {
  t: number;
  /** A break (pause or lost signal) lies before this point. */
  gap?: boolean;
}

export interface KmMark extends LatLon {
  km: number;
}

/** Position of every full kilometre, interpolated on the line. Long routes get fewer marks. */
export function kmMarks(points: readonly LatLon[], maxMarks = 14): KmMark[] {
  const all: KmMark[] = [];
  let covered = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const step = distanceM(a, b);
    while (step > 0 && covered + step >= (all.length + 1) * 1000) {
      const share = ((all.length + 1) * 1000 - covered) / step;
      all.push({ km: all.length + 1, lat: a.lat + (b.lat - a.lat) * share, lon: a.lon + (b.lon - a.lon) * share });
    }
    covered += step;
  }
  if (all.length <= maxMarks) return all;
  const every = [2, 5, 10, 20, 50, 100].find((n) => all.length / n <= maxMarks) ?? 100;
  return all.filter((m) => m.km % every === 0);
}

export interface PacePiece {
  /** Index range into the points, both ends included. Neighbours share one point. */
  from: number;
  to: number;
  /** 0 = slowest part of this route, 1 = fastest. */
  heat: number;
}

/**
 * Cuts a recording into pieces of similar length and rates each by its speed.
 * The scale runs between the slow and the fast tenth, so one sprint does not flatten the rest.
 */
export function pacePieces(points: readonly TimedPoint[], maxPieces = 60, minPieceM = 40): PacePiece[] {
  if (points.length < 2) return [];
  const steps: number[] = [0];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const d = distanceM(points[i - 1]!, points[i]!);
    steps.push(d);
    total += d;
  }
  const target = Math.max(minPieceM, total / maxPieces);
  const raw: { from: number; to: number; speed?: number }[] = [];
  let from = 0;
  let dist = 0;
  let seconds = 0;
  for (let i = 1; i < points.length; i++) {
    // Time across a break is not running time, so that step counts for the line only.
    if (!points[i]!.gap) {
      dist += steps[i]!;
      seconds += Math.max(0, points[i]!.t - points[i - 1]!.t) / 1000;
    }
    if (dist >= target || i === points.length - 1) {
      raw.push({ from, to: i, speed: seconds > 0 && dist > 0 ? dist / seconds : undefined });
      from = i;
      dist = 0;
      seconds = 0;
    }
  }
  const speeds = raw.flatMap((p) => (p.speed === undefined ? [] : [p.speed])).sort((a, b) => a - b);
  if (speeds.length === 0) return raw.map((p) => ({ from: p.from, to: p.to, heat: 0.5 }));
  const low = speeds[Math.floor((speeds.length - 1) * 0.1)]!;
  const high = speeds[Math.ceil((speeds.length - 1) * 0.9)]!;
  return raw.map((p) => ({
    from: p.from,
    to: p.to,
    heat: p.speed === undefined || high - low < 0.05 ? 0.5 : Math.min(1, Math.max(0, (p.speed - low) / (high - low))),
  }));
}

/** Compass direction from a to b in degrees (0 = north, 90 = east). */
export function bearingDeg(a: LatLon, b: LatLon): number {
  const rad = Math.PI / 180;
  const dLon = (b.lon - a.lon) * rad;
  const y = Math.sin(dLon) * Math.cos(b.lat * rad);
  const x = Math.cos(a.lat * rad) * Math.sin(b.lat * rad) - Math.sin(a.lat * rad) * Math.cos(b.lat * rad) * Math.cos(dLon);
  return ((Math.atan2(y, x) / rad) % 360 + 360) % 360;
}

/** Direction of travel at the end of a route, looking back far enough to ignore GPS jitter. */
export function headingDeg(points: readonly LatLon[], lookBackM = 12): number | undefined {
  const end = points[points.length - 1];
  if (!end) return undefined;
  for (let i = points.length - 2; i >= 0; i--) {
    if (distanceM(points[i]!, end) >= lookBackM) return bearingDeg(points[i]!, end);
  }
  return undefined;
}

/** Colour for a pace value: steel blue (slow) over yellow to ember red (fast). */
export function heatColor(heat: number): string {
  const stops: [number, number, number][] = [
    [47, 127, 214],
    [246, 190, 58],
    [255, 77, 46],
  ];
  const x = Math.min(1, Math.max(0, heat)) * 2;
  const i = x >= 1 ? 1 : 0;
  const a = stops[i]!;
  const b = stops[i + 1]!;
  const f = x - i;
  return `rgb(${a.map((v, k) => Math.round(v + (b[k]! - v) * f)).join(',')})`;
}
