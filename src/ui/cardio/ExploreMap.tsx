/**
 * A draggable street map around the current position with the latest routes on it. Used by the
 * "Deine Gegend" card and by its full screen view. Also works with a rough position (indoors).
 */
import { useEffect, useImperativeHandle, useRef, useState } from 'preact/hooks';
import { forwardRef } from 'preact/compat';
import type * as Leaflet from 'leaflet';
import { calm, ink, loadLeaflet, osmTiles } from './leaflet';
import type { RecentRoute } from './routes';

export type Locate = 'wait' | 'ok' | 'denied' | 'none';

/** Set once a position arrived, so the maps look for it by themselves from then on. */
export const ALLOWED = 'sk-nearby';

export interface ExploreHandle {
  toMe: () => void;
  allRoutes: () => void;
}

interface Props {
  routes: RecentRoute[];
  /** Ask the phone for the position and show it. */
  locate: boolean;
  selected?: string;
  onState?: (state: Locate, accuracy: number) => void;
  onSelect?: (id: string) => void;
  onFail?: () => void;
  zoomControl?: boolean;
}

interface Kit {
  L: typeof Leaflet;
  map: Leaflet.Map;
  lines: Leaflet.LayerGroup;
  here?: Leaflet.LatLng;
}

const FIT = { padding: [28, 28] as [number, number], maxZoom: 16 };
const GERMANY: [number, number] = [51.2, 10.4];

export const ExploreMap = forwardRef<ExploreHandle, Props>(function ExploreMap(
  { routes, locate, selected, onState, onSelect, onFail, zoomControl = true },
  ref,
) {
  const box = useRef<HTMLDivElement>(null);
  const kit = useRef<Kit>();
  const [ready, setReady] = useState(false);
  const callbacks = useRef({ onState, onSelect, onFail });
  callbacks.current = { onState, onSelect, onFail };

  useEffect(() => {
    let cancelled = false;
    let stop = () => {};
    void loadLeaflet()
      .then((L) => {
        if (cancelled || !box.current) return;
        const map = L.map(box.current, { attributionControl: false, zoomControl, minZoom: 4 });
        map.setView(GERMANY, 5, { animate: false });
        osmTiles(L, map);
        kit.current = { L, map, lines: L.layerGroup().addTo(map) };
        const observer = new ResizeObserver(() => map.invalidateSize());
        observer.observe(box.current);
        stop = () => {
          observer.disconnect();
          map.remove();
        };
        setReady(true);
      })
      .catch(() => callbacks.current.onFail?.());
    return () => {
      cancelled = true;
      kit.current = undefined;
      stop();
    };
  }, []);

  useEffect(() => {
    const k = kit.current;
    if (!ready || !k || !locate) return;
    if (!navigator.geolocation) return callbacks.current.onState?.('none', 0);
    const { L, map } = k;
    let dot: Leaflet.CircleMarker | undefined;
    let halo: Leaflet.Circle | undefined;
    const watch = navigator.geolocation.watchPosition(
      (p) => {
        const first = !k.here;
        k.here = L.latLng(p.coords.latitude, p.coords.longitude);
        if (first) map.setView(k.here, p.coords.accuracy > 800 ? 13 : 15, { animate: false });
        if (!halo) {
          // Ink on the map: the text colour for the dot, the background colour for its edge.
          halo = L.circle(k.here, { radius: p.coords.accuracy, weight: 1, color: ink('--text'), fillOpacity: 0.08, interactive: false }).addTo(map);
          dot = L.circleMarker(k.here, { radius: 8, weight: 3, color: ink('--bg'), fillColor: ink('--text'), fillOpacity: 1, interactive: false }).addTo(map);
        } else {
          halo.setLatLng(k.here).setRadius(p.coords.accuracy);
          dot!.setLatLng(k.here);
        }
        localStorage.setItem(ALLOWED, '1');
        callbacks.current.onState?.('ok', Math.round(p.coords.accuracy));
      },
      (e) => {
        if (e.code !== e.PERMISSION_DENIED) return;
        localStorage.removeItem(ALLOWED);
        callbacks.current.onState?.('denied', 0);
      },
      { enableHighAccuracy: true, maximumAge: 15_000, timeout: 30_000 },
    );
    return () => {
      navigator.geolocation.clearWatch(watch);
      halo?.remove();
      dot?.remove();
    };
  }, [ready, locate]);

  const fitAll = (animate: boolean) => {
    const k = kit.current;
    if (!k || !routes.length) return;
    k.map.fitBounds(k.L.latLngBounds(routes.flatMap((r) => r.points)), { ...FIT, animate });
  };

  useEffect(() => {
    const k = kit.current;
    if (!ready || !k) return;
    const { L, lines } = k;
    lines.clearLayers();
    const marked = selected ?? routes[0]?.log.id;
    // Oldest first, the marked route last so it lies on top.
    const order = [...routes].reverse().sort((a, b) => Number(a.log.id === marked) - Number(b.log.id === marked));
    for (const r of order) {
      const on = r.log.id === marked;
      const casing = L.polyline(r.points, { className: 'xmap-casing', weight: on ? 10 : 7 }).addTo(lines);
      const line = L.polyline(r.points, { className: `xmap-line${on ? ' on' : ''}`, weight: on ? 5 : 3.5 }).addTo(lines);
      for (const layer of [casing, line]) layer.on('click', () => callbacks.current.onSelect?.(r.log.id));
      if (on) L.circleMarker(r.points[0]!, { radius: 6, weight: 3, color: ink('--bg'), fillColor: ink('--text'), fillOpacity: 1, interactive: false }).addTo(lines);
    }
    // Without a position the latest route is the best guess for "your area".
    if (!k.here && !selected && routes[0]) k.map.fitBounds(L.latLngBounds(routes[0].points), { ...FIT, animate: false });
  }, [ready, routes, selected]);

  useEffect(() => {
    const k = kit.current;
    const r = routes.find((x) => x.log.id === selected);
    if (ready && k && r) k.map.fitBounds(k.L.latLngBounds(r.points), { ...FIT, animate: !calm() });
  }, [ready, selected]);

  useImperativeHandle(ref, () => ({
    toMe: () => {
      const k = kit.current;
      if (k?.here) k.map.setView(k.here, Math.max(k.map.getZoom(), 15), { animate: !calm() });
    },
    allRoutes: () => fitAll(!calm()),
  }));

  return <div ref={box} class="xmap-canvas" />;
});
