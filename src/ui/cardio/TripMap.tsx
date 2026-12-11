/** The way of a trip: what is still ahead dashed, what is covered in orange, and a marker where he "is". */
import { useEffect, useRef, useState } from 'preact/hooks';
import { profile } from '../../data/store';
import { lineUpTo, type LatLonPair, type Milestone, type Trip, type TripGroup } from '../../domain/journey';
import { tripText as text } from '../../i18n/cardio.de';
import { calm, loadLeaflet, osmTiles } from './leaflet';
import '../design/map.css';

const ICONS: Record<TripGroup, string> = {
  foot: '<circle cx="14.5" cy="4" r="2"/><path d="M13 8l-2.5 5.5 4 2.5.5 5M10.5 13.5L8 18H4.5M13 8l2.5 3.500H19M13 8l-4 .5-2 3"/>',
  bike: '<circle cx="5.5" cy="16.5" r="3.8"/><circle cx="18.5" cy="16.5" r="3.8"/><path d="M5.5 16.5l4-7h6l3 7M9.5 9.5l3 7h-7M8 7h3M15.5 9.5l-1-3.5h2.5"/>',
};

interface Props {
  trip: Trip;
  group: TripGroup;
  share: number;
  stops: readonly Milestone[];
  height: number;
  /** Can be dragged and zoomed, with the town names written on it. */
  free?: boolean;
}

/** With map tiles switched off: the same way as a plain drawing. */
function Sketch({ trip, share, height }: Pick<Props, 'trip' | 'share' | 'height'>) {
  const kx = Math.cos((trip.from.lat * Math.PI) / 180);
  const xy = ([lat, lon]: LatLonPair) => [lon * kx, -lat] as const;
  const xs = trip.line.map((p) => xy(p)[0]);
  const ys = trip.line.map((p) => xy(p)[1]);
  const width = Math.max(...xs) - Math.min(...xs);
  const tall = Math.max(...ys) - Math.min(...ys);
  const size = Math.max(width, tall) || 1;
  const pad = size * 0.1;
  const points = (line: LatLonPair[]) => line.map((p) => xy(p).join(',')).join(' ');
  const covered = lineUpTo(trip.line, share);
  const here = xy(covered.at(-1)!);
  const goal = xy(trip.line.at(-1)!);
  return (
    <svg class="trip-sketch" style={{ height }} viewBox={`${Math.min(...xs) - pad} ${Math.min(...ys) - pad} ${width + 2 * pad} ${tall + 2 * pad}`} aria-hidden="true">
      <polyline class="ahead" points={points(trip.line)} />
      <polyline class="gone" points={points(covered)} />
      <circle class="goal" cx={goal[0]} cy={goal[1]} r={size * 0.025} />
      <circle cx={here[0]} cy={here[1]} r={size * 0.025} />
    </svg>
  );
}

export function TripMap({ trip, group, share, stops, height, free }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const off = profile.value.mapOff || failed;
  const key = `${trip.startedAt}:${trip.metres}:${trip.line.length}:${share}:${stops.length}`;

  useEffect(() => {
    if (off) return;
    let cancelled = false;
    let stop = () => {};
    void (async () => {
      const L = await loadLeaflet();
      if (cancelled || !box.current) return;
      const map = L.map(box.current, {
        attributionControl: false,
        zoomControl: false,
        dragging: !!free,
        touchZoom: !!free,
        doubleClickZoom: !!free,
        scrollWheelZoom: !!free,
        boxZoom: false,
        keyboard: !!free,
        zoomSnap: 0.25,
        minZoom: 3,
      });
      osmTiles(L, map);
      const bounds = L.latLngBounds(trip.line);
      const fit = () => map.fitBounds(bounds, { paddingTopLeft: [28, 28], paddingBottomRight: [28, 36], animate: false });
      fit();
      const quiet = { interactive: false };
      L.polyline(trip.line, { ...quiet, className: 'rmap-casing', weight: 8 }).addTo(map);
      L.polyline(trip.line, { ...quiet, className: 'trip-ahead', weight: 3 }).addTo(map);
      // What he has covered is the thickest line on the map, with its own dark edge.
      const edge = L.polyline([trip.line[0]!], { ...quiet, className: 'rmap-casing', weight: 11 }).addTo(map);
      const covered = L.polyline([trip.line[0]!], { ...quiet, className: 'rmap-line solid', weight: 7 }).addTo(map);
      const pin = (at: LatLonPair, className: string, size: number, html = '', z = 0) =>
        L.marker(at, { icon: L.divIcon({ className, html, iconSize: [size, size] }), interactive: false, keyboard: false, zIndexOffset: z }).addTo(map);
      for (const s of stops) {
        const marker = pin([s.lat, s.lon], `trip-stop${s.at <= share * trip.metres ? ' passed' : ''}`, 12);
        if (free) marker.bindTooltip(s.name, { permanent: true, direction: 'right', offset: [6, 0], className: 'trip-label' });
      }
      pin(trip.line[0]!, 'rmap-pin start', 16);
      pin(trip.line.at(-1)!, 'rmap-pin finish', 24);
      const you = pin(trip.line[0]!, 'trip-you', 36, `<i></i><svg viewBox="0 0 24 24">${ICONS[group]}</svg>`, 800);

      const draw = (part: number) => {
        const path = lineUpTo(trip.line, part);
        edge.setLatLngs(path);
        covered.setLatLngs(path);
        you.setLatLng(path.at(-1)!);
      };
      let frame = 0;
      let seen: IntersectionObserver | undefined;
      if (calm() || share <= 0) draw(share);
      else {
        // The one moment of this card: once it is on screen, the way grows from home to here.
        draw(0);
        seen = new IntersectionObserver(
          ([entry]) => {
            if (!entry?.isIntersecting) return;
            seen?.disconnect();
            let began: number | undefined;
            const step = (now: number) => {
              began ??= now + 250;
              const t = Math.min(1, Math.max(0, (now - began) / 1400));
              draw(share * (1 - (1 - t) ** 3));
              if (t < 1) frame = requestAnimationFrame(step);
            };
            frame = requestAnimationFrame(step);
          },
          { threshold: 0.6 },
        );
        seen.observe(box.current);
      }
      const resize = new ResizeObserver(() => {
        map.invalidateSize({ pan: false });
        if (!free) fit();
      });
      resize.observe(box.current);
      stop = () => {
        seen?.disconnect();
        resize.disconnect();
        cancelAnimationFrame(frame);
        map.remove();
      };
    })().catch(() => setFailed(true));
    return () => {
      cancelled = true;
      stop();
    };
  }, [off, key, free, group]);

  return (
    <div class={`rmap trip-map${free ? ' free' : ''}`} style={{ height: `${height}px` }} role="group" aria-label={text.mapLabel(trip.from.name, trip.to.name, Math.round(share * 100))}>
      {off ? <Sketch trip={trip} share={share} height={height} /> : <div ref={box} class="rmap-canvas" />}
    </div>
  );
}
