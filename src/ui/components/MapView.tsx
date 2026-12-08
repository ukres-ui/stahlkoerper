/** Optional street map under a route. Loads tiles from OpenStreetMap only after opting in. */
import { useEffect, useRef } from 'preact/hooks';
import { cardio as text } from '../../i18n/de';

export function MapView({ points, height = 260 }: { points: [number, number][]; height?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let map: import('leaflet').Map | undefined;
    let cancelled = false;
    void (async () => {
      const [{ default: L }] = await Promise.all([import('leaflet'), import('leaflet/dist/leaflet.css')]);
      if (cancelled || !ref.current || points.length < 2) return;
      map = L.map(ref.current, { attributionControl: true });
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: text.mapCredit }).addTo(map);
      const line = L.polyline(points, { color: '#ff6b3d', weight: 5 }).addTo(map);
      L.circleMarker(points[0]!, { radius: 7, color: '#4fcf9a', fillOpacity: 1 }).addTo(map);
      L.circleMarker(points[points.length - 1]!, { radius: 7, color: '#ff6b3d', fillOpacity: 1 }).addTo(map);
      map.fitBounds(line.getBounds(), { padding: [20, 20] });
    })().catch(() => {
      if (ref.current) ref.current.textContent = text.mapFailed;
    });
    return () => {
      cancelled = true;
      map?.remove();
    };
  }, [points]);
  return <div ref={ref} class="map" style={{ height: `${height}px` }} />;
}
