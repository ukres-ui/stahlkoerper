/**
 * "Deine Gegend": a map around the current position that can be dragged and zoomed. It shows streets and
 * forests before any run, also with a rough position (indoors), which the recording itself would reject.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import type * as Leaflet from 'leaflet';
import { profile } from '../../data/store';
import { map as text } from '../../i18n/map.de';
import { Button } from './base';
import '../design/map.css';

const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
/** Set once a position arrived, so the map opens by itself from then on. */
const ALLOWED = 'sk-nearby';

export function NearbyMap({ height = 280 }: { height?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(() => localStorage.getItem(ALLOWED) === '1');
  const [state, setState] = useState<'wait' | 'ok' | 'denied' | 'none'>('wait');
  const [accuracy, setAccuracy] = useState<number>();
  const recentre = useRef<() => void>();

  useEffect(() => {
    if (!on || profile.value.mapOff) return;
    let cancelled = false;
    let stop = () => {};
    void (async () => {
      const [{ default: L }] = await Promise.all([import('leaflet'), import('leaflet/dist/leaflet.css')]);
      if (cancelled || !box.current) return;
      if (!navigator.geolocation) return setState('none');
      const map = L.map(box.current, { attributionControl: false, zoomControl: true, minZoom: 4 });
      L.control.attribution({ prefix: false }).addTo(map);
      L.tileLayer(TILES, {
        maxZoom: 19,
        attribution: `<a href="${text.creditUrl}" target="_blank" rel="noopener noreferrer">${text.credit}</a>`,
        crossOrigin: 'anonymous',
        referrerPolicy: 'strict-origin-when-cross-origin',
      }).addTo(map);
      let here: Leaflet.LatLng | undefined;
      let dot: Leaflet.CircleMarker | undefined;
      let halo: Leaflet.Circle | undefined;
      const watch = navigator.geolocation.watchPosition(
        (p) => {
          const first = !here;
          here = L.latLng(p.coords.latitude, p.coords.longitude);
          if (first) {
            map.setView(here, p.coords.accuracy > 800 ? 13 : 15, { animate: false });
            halo = L.circle(here, { radius: p.coords.accuracy, weight: 1, color: '#4aa8ff', fillOpacity: 0.12, interactive: false }).addTo(map);
            dot = L.circleMarker(here, { radius: 8, weight: 3, color: '#fff', fillColor: '#1f7ae0', fillOpacity: 1, interactive: false }).addTo(map);
          } else {
            halo?.setLatLng(here).setRadius(p.coords.accuracy);
            dot?.setLatLng(here);
          }
          localStorage.setItem(ALLOWED, '1');
          setAccuracy(Math.round(p.coords.accuracy));
          setState('ok');
        },
        (e) => {
          if (e.code !== e.PERMISSION_DENIED) return;
          localStorage.removeItem(ALLOWED);
          setState('denied');
        },
        { enableHighAccuracy: true, maximumAge: 15_000, timeout: 30_000 },
      );
      recentre.current = () => {
        if (here) map.setView(here, Math.max(map.getZoom(), 15));
      };
      const observer = new ResizeObserver(() => map.invalidateSize());
      observer.observe(box.current);
      stop = () => {
        navigator.geolocation.clearWatch(watch);
        observer.disconnect();
        map.remove();
      };
    })().catch(() => setState('none'));
    return () => {
      cancelled = true;
      stop();
    };
  }, [on]);

  if (profile.value.mapOff) return null;

  if (!on) {
    return (
      <div class="nearby-ask" style={{ backgroundImage: `linear-gradient(rgb(10 14 20 / 0.35), rgb(10 14 20 / 0.85)), url(${import.meta.env.BASE_URL}art/story-road.webp)` }}>
        <b>{text.nearbyTitle}</b>
        <span>{text.nearbyHint}</span>
        <Button small variant="primary" onClick={() => setOn(true)}>
          {text.nearbyShow}
        </Button>
      </div>
    );
  }

  return (
    <div class="nearby">
      <div class="nearby-head">
        <b>{text.nearbyTitle}</b>
        <span class="small muted" aria-live="polite">
          {state === 'ok' ? text.nearbyRough(accuracy ?? 0) : state === 'denied' ? text.nearbyDenied : state === 'none' ? text.nearbyNone : text.nearbyWait}
        </span>
        {state === 'ok' && (
          <button type="button" class="nearby-me" onClick={() => recentre.current?.()}>
            {text.nearbyMe}
          </button>
        )}
      </div>
      <div ref={box} class="nearby-canvas" style={{ height: `${height}px` }} />
    </div>
  );
}
