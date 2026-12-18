/** Shared Leaflet setup. The library is only loaded when a map is shown. */
import type * as Leaflet from 'leaflet';
import { map as text } from '../../i18n/map.de';

const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

export const calm = () => document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A colour of the design (e.g. '--text') as the browser sees it now; Leaflet wants real colour values, not variables. */
export const ink = (variable: string): string => getComputedStyle(document.documentElement).getPropertyValue(variable).trim() || 'currentColor';

export async function loadLeaflet(): Promise<typeof Leaflet> {
  const [{ default: L }] = await Promise.all([import('leaflet'), import('leaflet/dist/leaflet.css')]);
  return L;
}

/** The OpenStreetMap layer with its credit line. */
export function osmTiles(L: typeof Leaflet, map: Leaflet.Map): Leaflet.TileLayer {
  L.control.attribution({ prefix: false }).addTo(map);
  return L.tileLayer(TILES, {
    maxZoom: 19,
    attribution: `<a href="${text.creditUrl}" target="_blank" rel="noopener noreferrer">${text.credit}</a>`,
    // CORS responses can be cached by the service worker at their real size (opaque ones count as several MB each).
    crossOrigin: 'anonymous',
    // The tile server asks for a referrer; send the origin only, never the path.
    referrerPolicy: 'strict-origin-when-cross-origin',
    // Be gentle with the free tile server: load when the map rests and keep few spare tiles.
    updateWhenIdle: true,
    updateWhenZooming: false,
    keepBuffer: 1,
  }).addTo(map);
}
