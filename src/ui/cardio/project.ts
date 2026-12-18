/** Fits lines of latitude and longitude into a drawing of a given size (plain SVG maps, no tiles). */
import type { LatLonPair } from '../../domain/journey';

export interface Fit {
  /** Position in the drawing for a point on the earth. */
  at: (lat: number, lon: number) => [number, number];
  /** Metres per drawing unit, roughly: how much ground one unit covers. */
  scale: number;
}

export function fitLines(lines: readonly (readonly LatLonPair[])[], width: number, height: number, pad: number): Fit {
  const points = lines.flat();
  const lats = points.map((p) => p[0]);
  const lons = points.map((p) => p[1]);
  const midLat = (Math.min(...lats) + Math.max(...lats)) / 2;
  // East-west degrees are shorter the further north you are.
  const kx = Math.cos((midLat * Math.PI) / 180);
  const minX = Math.min(...lons) * kx;
  const minY = -Math.max(...lats);
  const w = Math.max(Math.max(...lons) * kx - minX, 1e-4);
  const h = Math.max(-Math.min(...lats) - minY, 1e-4);
  const scale = Math.min((width - 2 * pad) / w, (height - 2 * pad) / h);
  const offX = pad + (width - 2 * pad - w * scale) / 2;
  const offY = pad + (height - 2 * pad - h * scale) / 2;
  return {
    at: (lat, lon) => [(lon * kx - minX) * scale + offX, (-lat - minY) * scale + offY],
    scale: 111_320 / scale,
  };
}

/** A line as an SVG path, to one decimal. */
export function pathOf(line: readonly LatLonPair[], fit: Fit): string {
  return line.length < 2 ? '' : `M${line.map(([lat, lon]) => fit.at(lat, lon).map((v) => Math.round(v * 10) / 10).join(' ')).join('L')}`;
}
