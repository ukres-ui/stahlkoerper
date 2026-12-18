/**
 * The way of a trip. `TripLine` is a plain drawing in thin lines (works offline, used on the page); `TripMap` puts the
 * same way on street tiles (used where he wants to zoom and read the towns). What is ahead is dotted, what is covered
 * is solid, and a ring marks where he "is".
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { profile } from '../../data/store';
import { lineUpTo, type LatLonPair, type Milestone, type Trip } from '../../domain/journey';
import { tripText as text } from '../../i18n/cardio.de';
import { calm, loadLeaflet, osmTiles } from './leaflet';
import { fitLines, pathOf } from './project';
import { TOWNS } from './towns';
import '../design/map.css';

interface Props {
  trip: Pick<Trip, 'from' | 'to' | 'line' | 'metres' | 'startedAt'>;
  share: number;
  stops: readonly Milestone[];
  height: number;
  /** Can be dragged and zoomed, with the town names written on it. */
  free?: boolean;
}

const WIDTH = 340;

/** The way as a drawing: dotted ahead, solid behind, a dot for every stop, a ring where he is, a flag at the goal. */
export function TripLine({ trip, share, stops, height }: Pick<Props, 'trip' | 'share' | 'stops' | 'height'>) {
  const fit = fitLines([trip.line], WIDTH, height, 30);
  const covered = lineUpTo(trip.line, share);
  const [hx, hy] = fit.at(...covered.at(-1)!);
  const [sx, sy] = fit.at(...trip.line[0]!);
  const [gx, gy] = fit.at(...trip.line.at(-1)!);
  const done = share * trip.metres;
  const next = stops.find((s) => s.at > done);
  const label = (name: string, x: number, y: number, key: string) => (
    <text key={key} class="tl-label" x={x + (x > WIDTH / 2 ? -9 : 9)} y={y + 4} text-anchor={x > WIDTH / 2 ? 'end' : 'start'}>
      {name}
    </text>
  );
  return (
    <svg class="trip-line" viewBox={`0 0 ${WIDTH} ${height}`} role="img" aria-label={text.mapLabel(trip.from.name, trip.to.name, Math.round(share * 100))}>
      <path class="tl-ahead" d={pathOf(trip.line, fit)} />
      <path class="tl-gone" d={pathOf(covered, fit)} />
      {stops.map((s) => {
        const [x, y] = fit.at(s.lat, s.lon);
        return <circle key={s.name + s.at} class={`tl-stop${s.at <= done ? ' passed' : ''}`} cx={x} cy={y} r="3.2" />;
      })}
      <circle class="tl-start" cx={sx} cy={sy} r="4" />
      <g class="tl-goal" transform={`translate(${gx} ${gy})`}>
        <path d="M0 0V-17M0 -17l12 4.500-12 4.500" />
      </g>
      <g class="tl-here" transform={`translate(${hx} ${hy})`}>
        <circle r="8.500" />
        <circle r="3.200" />
      </g>
      {label(trip.from.name, sx, sy, 'from')}
      {label(trip.to.name, gx, gy - 8, 'to')}
      {next && next.at > done && next.name !== text.halfwayName && (() => {
        const [x, y] = fit.at(next.lat, next.lon);
        return label(next.name, x, y, 'next');
      })()}
    </svg>
  );
}

/** Bigger towns come first in the list; they win when two names would stand on top of each other. */
const RANK = new Map(TOWNS.map(([name], i) => [name, i]));

export function TripMap({ trip, share, stops, height, free }: Props) {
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
      L.polyline(trip.line, { ...quiet, className: 'rmap-casing', weight: 7 }).addTo(map);
      L.polyline(trip.line, { ...quiet, className: 'trip-ahead', weight: 2 }).addTo(map);
      // What he has covered is the thickest line on the map, with its own edge.
      const edge = L.polyline([trip.line[0]!], { ...quiet, className: 'rmap-casing', weight: 9 }).addTo(map);
      const covered = L.polyline([trip.line[0]!], { ...quiet, className: 'rmap-line solid', weight: 4 }).addTo(map);
      const pin = (at: LatLonPair, className: string, size: number, z = 0) =>
        L.marker(at, { icon: L.divIcon({ className, html: '', iconSize: [size, size] }), interactive: false, keyboard: false, zIndexOffset: z }).addTo(map);
      const named: { name: string; rank: number; marker: ReturnType<typeof pin> }[] = [];
      for (const s of stops) {
        const marker = pin([s.lat, s.lon], `trip-stop${s.at <= share * trip.metres ? ' passed' : ''}`, 12);
        if (free) {
          marker.bindTooltip(s.name, { permanent: true, direction: 'right', offset: [6, 0], className: 'trip-label' });
          named.push({ name: s.name, rank: RANK.get(s.name) ?? 9999, marker });
        }
      }
      // Names that would stand on top of each other: only the bigger town keeps its name until you zoom in.
      // The real size of each name is measured, so long and short names are treated alike.
      const declutter = () => {
        const shown = [...named]
          .sort((x, y) => x.rank - y.rank)
          .map((n) => ({ el: n.marker.getTooltip()?.getElement(), rect: n.marker.getTooltip()?.getElement()?.getBoundingClientRect() }));
        const taken: DOMRect[] = [];
        for (const n of shown) {
          if (!n.el || !n.rect) continue;
          const r = n.rect;
          const clash = taken.some((t) => r.left < t.right + 2 && r.right > t.left - 2 && r.top < t.bottom + 1 && r.bottom > t.top - 1);
          if (!clash) taken.push(r);
          n.el.classList.toggle('hidden', clash);
        }
      };
      if (free) {
        map.on('zoomend moveend resize', declutter);
        map.whenReady(() => {
          setTimeout(declutter, 0);
          setTimeout(declutter, 500);
        });
      }

      pin(trip.line[0]!, 'rmap-pin start', 16);
      pin(trip.line.at(-1)!, 'rmap-pin finish', 22);
      const you = pin(trip.line[0]!, 'trip-you', 30, 800);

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
        else declutter();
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
  }, [off, key, free]);

  return (
    <div class={`rmap trip-map${free ? ' free' : ''}`} style={{ height: `${height}px` }} role="group" aria-label={text.mapLabel(trip.from.name, trip.to.name, Math.round(share * 100))}>
      {off ? <TripLine trip={trip} share={share} stops={stops} height={height} /> : <div ref={box} class="rmap-canvas" />}
    </div>
  );
}
