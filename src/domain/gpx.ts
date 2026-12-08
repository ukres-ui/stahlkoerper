/** Minimal GPX 1.1 export and import. */
import type { RoutePoint } from './types';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function toGpx(name: string, points: RoutePoint[]): string {
  const segments: RoutePoint[][] = [[]];
  for (const p of points) {
    if (p.gap && segments[segments.length - 1]!.length) segments.push([]);
    segments[segments.length - 1]!.push(p);
  }
  const body = segments
    .map(
      (seg) =>
        `    <trkseg>\n${seg
          .map(
            (p) =>
              `      <trkpt lat="${p.lat.toFixed(7)}" lon="${p.lon.toFixed(7)}">${
                p.alt !== undefined ? `<ele>${p.alt.toFixed(1)}</ele>` : ''
              }<time>${new Date(p.t).toISOString()}</time></trkpt>`,
          )
          .join('\n')}\n    </trkseg>`,
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Stahlkoerper" xmlns="http://www.topografix.com/GPX/1/1">
  <trk>
    <name>${esc(name)}</name>
${body}
  </trk>
</gpx>
`;
}

const attr = (tag: string, name: string) => new RegExp(`\\b${name}\\s*=\\s*["']([^"']+)["']`).exec(tag)?.[1];
const child = (body: string, name: string) => new RegExp(`<${name}[^>]*>\\s*([^<]+?)\\s*</${name}>`).exec(body)?.[1];

/** Reads track points. Throws when the file has no usable points. */
export function parseGpx(xml: string): RoutePoint[] {
  const points: RoutePoint[] = [];
  let segmentStart = false;
  const pattern = /<trkseg[\s>]|<trkpt\b([^>]*?)(\/>|>([\s\S]*?)<\/trkpt>)/g;
  for (const match of xml.matchAll(pattern)) {
    if (match[0].startsWith('<trkseg')) {
      segmentStart = points.length > 0;
      continue;
    }
    const lat = Number(attr(match[1] ?? '', 'lat'));
    const lon = Number(attr(match[1] ?? '', 'lon'));
    const inner = match[3] ?? '';
    const time = child(inner, 'time');
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) continue;
    const t = time ? Date.parse(time) : NaN;
    if (!Number.isFinite(t)) continue;
    const ele = Number(child(inner, 'ele'));
    points.push({ lat, lon, t, acc: 5, alt: Number.isFinite(ele) ? ele : undefined, gap: segmentStart || undefined });
    segmentStart = false;
  }
  if (points.length < 2) throw new Error('gpx-empty');
  return points.sort((a, b) => a.t - b.t);
}
