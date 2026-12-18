/**
 * Street map under a route: OpenStreetMap tiles (roads, forests, paths) with the run drawn on top.
 * Without network the tiles stay away and the line remains on a quiet grid.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import type * as Leaflet from 'leaflet';
import { profile } from '../../data/store';
import { distanceM } from '../../domain/geo';
import { cardioUi } from '../../i18n/cardio.de';
import { calm, loadLeaflet, osmTiles } from '../cardio/leaflet';
import { headingDeg, kmMarks, pacePieces, type LatLon, type TimedPoint } from '../../domain/route-map';
import { km } from '../../i18n/format';
import { map as text } from '../../i18n/map.de';
import { Icon } from '../design/icons';
import { RouteView } from './RouteView';
import '../design/map.css';

const LIVE_ZOOM = 16;
/** The pace of a piece as one of three grey steps (CSS classes heat-2 to heat-4), slow to fast. */
const heatStep = (heat: number) => (heat < 1 / 3 ? 2 : heat < 2 / 3 ? 3 : 4);
const FIT = { padding: [30, 30] as [number, number], maxZoom: 17, animate: false };

interface Props {
  points: [number, number][];
  /** The full recording with times. Adds pace colours and exact kilometre marks. */
  track?: readonly TimedPoint[];
  height?: number | string;
  /** Running recording: follows the newest point and shows the heading. */
  live?: boolean;
  /** Draws the finished route once from start to finish, with a button to watch it again. */
  replay?: boolean;
}

interface Kit {
  L: typeof Leaflet;
  map: Leaflet.Map;
  tiles: Leaflet.TileLayer;
  route: Leaflet.LayerGroup;
  marks: Leaflet.LayerGroup;
  casing?: Leaflet.Polyline;
  line?: Leaflet.Polyline;
  pos?: Leaflet.Marker;
  bounds?: Leaflet.LatLngBounds;
  drawn: string;
  markCount: number;
  frame?: number;
}

export function MapView({ points, track, height = 260, live, replay }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const kit = useRef<Kit>();
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [offline, setOffline] = useState(false);
  const [free, setFree] = useState(false);
  const [paced, setPaced] = useState(false);
  const [again, setAgain] = useState(0);
  const counter = useRef<HTMLSpanElement>(null);
  const size = typeof height === 'number' ? `${height}px` : height;

  const show = !profile.value.mapOff && !failed && points.length >= (live ? 1 : 2);
  const line: readonly LatLon[] = track && track.length >= 2 ? track : points.map(([lat, lon]) => ({ lat, lon }));
  const end = line[line.length - 1];
  const key = `${line.length}:${end?.lat},${end?.lon}:${live ? 1 : 0}:${again}`;

  useEffect(() => {
    if (!show) return;
    let cancelled = false;
    let stop = () => {};
    void (async () => {
      const L = await loadLeaflet();
      if (cancelled || !box.current) return;
      const map = L.map(box.current, {
        attributionControl: false,
        zoomControl: false,
        dragging: false,
        touchZoom: false,
        scrollWheelZoom: false,
        doubleClickZoom: false,
        boxZoom: false,
        keyboard: false,
        minZoom: 5,
      });
      let loaded = 0;
      const tiles = osmTiles(L, map);
      tiles.on('tileload', () => {
        loaded++;
        setOffline(false);
      });
      tiles.on('tileerror', () => {
        if (!loaded) setOffline(true);
      });
      const online = () => tiles.redraw();
      window.addEventListener('online', online);
      const k: Kit = { L, map, tiles, route: L.layerGroup().addTo(map), marks: L.layerGroup().addTo(map), drawn: '', markCount: -1 };
      const observer = new ResizeObserver(() => {
        map.invalidateSize({ pan: false });
        if (k.bounds && !map.dragging.enabled()) map.fitBounds(k.bounds, FIT);
      });
      observer.observe(box.current);
      kit.current = k;
      stop = () => {
        observer.disconnect();
        window.removeEventListener('online', online);
        if (k.frame) cancelAnimationFrame(k.frame);
        map.remove();
      };
      setReady(true);
    })().catch(() => setFailed(true));
    return () => {
      cancelled = true;
      kit.current = undefined;
      stop();
      setReady(false);
    };
  }, [show]);

  useEffect(() => {
    const k = kit.current;
    if (!ready || !k || !end || k.drawn === key) return;
    k.drawn = key;
    const { L, map } = k;
    const at = (p: LatLon): [number, number] => [p.lat, p.lon];
    const latlngs = line.map(at);
    const pin = (p: LatLon, kind: string, title: string, html = '', size = 22) =>
      L.marker(at(p), { icon: L.divIcon({ className: `rmap-pin ${kind}`, html, iconSize: [size, size] }), title, alt: title, keyboard: false, interactive: false });
    const drawMarks = () => {
      const marks = kmMarks(line);
      if (marks.length === k.markCount) return;
      k.markCount = marks.length;
      k.marks.clearLayers();
      for (const m of marks) pin(m, 'km', text.km(m.km), String(m.km)).addTo(k.marks);
    };

    if (live) {
      if (!k.line || !k.casing || !k.pos) {
        k.casing = L.polyline(latlngs, { className: 'rmap-casing', weight: 7, interactive: false }).addTo(k.route);
        k.line = L.polyline(latlngs, { className: 'rmap-line solid', weight: 3.5, interactive: false }).addTo(k.route);
        pin(line[0]!, 'start', text.start, '', 16).addTo(k.route);
        k.pos = L.marker(at(end), {
          icon: L.divIcon({ className: 'rmap-pos', html: '<i></i><b></b>', iconSize: [44, 44] }),
          interactive: false,
          keyboard: false,
          zIndexOffset: 500,
        }).addTo(map);
        map.setView(at(end), LIVE_ZOOM, { animate: false });
      } else {
        k.casing.setLatLngs(latlngs);
        k.line.setLatLngs(latlngs);
        k.pos.setLatLng(at(end));
        map.panTo(at(end), { animate: !calm(), duration: 0.8 });
      }
      const heading = headingDeg(line);
      const el = k.pos.getElement();
      el?.classList.toggle('still', heading === undefined);
      if (heading !== undefined) el?.style.setProperty('--dir', `${Math.round(heading)}deg`);
      drawMarks();
      return;
    }

    if (k.frame) cancelAnimationFrame(k.frame);
    k.frame = undefined;
    const finish = () => {
      k.frame = undefined;
      k.route.clearLayers();
      k.marks.clearLayers();
      k.markCount = -1;
      L.polyline(latlngs, { className: 'rmap-casing', weight: 7, interactive: false }).addTo(k.route);
      const pieces = track && track.length >= 2 ? pacePieces(track) : [];
      const colourful = pieces.length >= 4 && pieces.some((p) => p.heat !== pieces[0]!.heat);
      if (colourful) {
        for (const p of pieces) L.polyline(latlngs.slice(p.from, p.to + 1), { className: `rmap-line heat-${heatStep(p.heat)}`, weight: 3.5, interactive: false }).addTo(k.route);
      } else {
        L.polyline(latlngs, { className: 'rmap-line solid', weight: 3.5, interactive: false }).addTo(k.route);
      }
      setPaced(colourful);
      drawMarks();
      // Finish first and larger, start on top and smaller: on a loop both stay visible.
      pin(end, 'finish', text.finish, '', 26).addTo(k.route);
      pin(line[0]!, 'start', text.start, '', 16).addTo(k.route);
      if (counter.current) counter.current.hidden = true;
    };
    k.bounds = L.latLngBounds(latlngs);
    map.fitBounds(k.bounds, FIT);
    if (!replay || calm()) return finish();

    // Replay: the line grows along its length while the distance counts up.
    const along = [0];
    for (let i = 1; i < line.length; i++) along.push(along[i - 1]! + distanceM(line[i - 1]!, line[i]!));
    const total = along[along.length - 1]!;
    if (total <= 0) return finish();
    k.route.clearLayers();
    k.marks.clearLayers();
    k.markCount = -1;
    setPaced(false);
    const marks = kmMarks(line);
    let shown = 0;
    const casing = L.polyline([latlngs[0]!], { className: 'rmap-casing', weight: 7, interactive: false }).addTo(k.route);
    const grow = L.polyline([latlngs[0]!], { className: 'rmap-line solid', weight: 3.5, interactive: false }).addTo(k.route);
    pin(line[0]!, 'start', text.start, '', 16).addTo(k.route);
    const runner = pin(line[0]!, 'runner', '', '', 20).addTo(k.route);
    const length = Math.min(5200, 2200 + total / 3);
    let began: number | undefined;
    const step = (now: number) => {
      began ??= now + 350;
      const t = Math.min(1, Math.max(0, (now - began) / length));
      const done = total * (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
      let i = 1;
      while (i < line.length - 1 && along[i]! < done) i++;
      const part = Math.min(1, Math.max(0, (done - along[i - 1]!) / (along[i]! - along[i - 1]! || 1)));
      const a = line[i - 1]!;
      const b = line[i]!;
      const head: [number, number] = [a.lat + (b.lat - a.lat) * part, a.lon + (b.lon - a.lon) * part];
      const path = [...latlngs.slice(0, i), head];
      casing.setLatLngs(path);
      grow.setLatLngs(path);
      runner.setLatLng(head);
      while (shown < marks.length && marks[shown]!.km * 1000 <= done) {
        const m = marks[shown++]!;
        pin(m, 'km pop', text.km(m.km), String(m.km)).addTo(k.route);
      }
      if (counter.current) {
        counter.current.hidden = false;
        counter.current.textContent = km(done);
      }
      if (t < 1) k.frame = requestAnimationFrame(step);
      else finish();
    };
    k.frame = requestAnimationFrame(step);
  }, [ready, key]);

  useEffect(() => {
    const k = kit.current;
    if (!ready || !k || live) return;
    for (const handler of [k.map.dragging, k.map.touchZoom, k.map.doubleClickZoom, k.map.scrollWheelZoom]) {
      if (free) handler.enable();
      else handler.disable();
    }
    // Locking again brings the whole route back into view.
    if (!free && k.bounds) k.map.fitBounds(k.bounds, { ...FIT, animate: !calm() });
  }, [ready, free]);

  if (!show) {
    return profile.value.mapOff || failed ? (
      <RouteView points={points} height={typeof height === 'number' ? height : 260} live={live} />
    ) : (
      <div class="route-empty" style={{ height: size }} />
    );
  }

  let metres = 0;
  for (let i = 1; i < line.length; i++) metres += distanceM(line[i - 1]!, line[i]!);

  return (
    <div class={`rmap${live ? ' live' : ''}${free ? ' free' : ''}`} style={{ height: size }} role="group" aria-label={live ? text.liveLabel : text.label(km(metres))}>
      <div ref={box} class="rmap-canvas" />
      {replay && !live && (
        <>
          <span ref={counter} class="rmap-count num" hidden />
          <button type="button" class="rmap-lock rmap-again" aria-label={cardioUi.mapReplay} title={cardioUi.mapReplay} onClick={() => setAgain((n) => n + 1)}>
            <Icon name="repeat" size={20} />
          </button>
        </>
      )}
      {offline && (
        <span class="rmap-note" role="status">
          {text.offline}
        </span>
      )}
      {paced && !live && (
        <span class="rmap-legend" role="img" aria-label={text.paceLegend}>
          {text.slow}
          <i />
          {text.fast}
        </span>
      )}
      {!live && (
        <button type="button" class="rmap-lock" aria-pressed={free} aria-label={free ? text.lock : text.unlock} title={free ? text.lock : text.unlock} onClick={() => setFree(!free)}>
          <Icon name={free ? 'lock' : 'tap'} size={20} />
        </button>
      )}
    </div>
  );
}
