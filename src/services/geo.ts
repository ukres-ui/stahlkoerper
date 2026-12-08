/** GPS positions, either from the phone or replayed from a GPX file for diagnostics. */
import type { RoutePoint } from '../domain/types';

export type GeoError = 'denied' | 'unavailable' | 'timeout' | 'unsupported';

export interface Position {
  lat: number;
  lon: number;
  acc: number;
  alt?: number;
  t: number;
}

export interface PositionSource {
  /** Returns a stop function. */
  watch(onPosition: (p: Position) => void, onError: (e: GeoError) => void): () => void;
}

export const phoneGps: PositionSource = {
  watch(onPosition, onError) {
    if (!navigator.geolocation) {
      onError('unsupported');
      return () => {};
    }
    const id = navigator.geolocation.watchPosition(
      (p) =>
        onPosition({
          lat: p.coords.latitude,
          lon: p.coords.longitude,
          acc: p.coords.accuracy,
          alt: p.coords.altitude ?? undefined,
          t: p.timestamp,
        }),
      (e) => onError(e.code === e.PERMISSION_DENIED ? 'denied' : e.code === e.TIMEOUT ? 'timeout' : 'unavailable'),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15_000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  },
};

/** Plays recorded points as if they happened now, optionally faster than real time. */
export function replayGps(points: RoutePoint[], speed = 10): PositionSource {
  return {
    watch(onPosition) {
      let index = 0;
      let timer = 0;
      const startReal = Date.now();
      const first = points[0]?.t ?? 0;
      const next = () => {
        const point = points[index];
        if (!point) return;
        onPosition({ lat: point.lat, lon: point.lon, acc: point.acc, alt: point.alt, t: startReal + (point.t - first) });
        index++;
        const following = points[index];
        if (following) timer = window.setTimeout(next, Math.max(20, (following.t - point.t) / speed));
      };
      timer = window.setTimeout(next, 200);
      return () => clearTimeout(timer);
    },
  };
}
