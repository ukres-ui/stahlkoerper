/** The latest recorded routes, newest first, for the maps and the history list. */
import { useEffect, useState } from 'preact/hooks';
import { appData } from '../../data/store';
import { getRoute } from '../../data/repo';
import type { CardioLog } from '../../domain/types';

export interface RecentRoute {
  log: CardioLog;
  points: [number, number][];
}

export function useRecentRoutes(limit = 8): RecentRoute[] {
  const logs = appData.value.cardio
    .filter((c) => c.routeId)
    .sort((a, b) => b.startedAt - a.startedAt)
    .slice(0, limit);
  const key = logs.map((l) => l.id).join();
  const [routes, setRoutes] = useState<RecentRoute[]>([]);
  useEffect(() => {
    let stale = false;
    void Promise.all(logs.map(async (log) => ({ log, points: (await getRoute(log.routeId!))?.simplified ?? [] }))).then(
      (list) => !stale && setRoutes(list.filter((r) => r.points.length > 1)),
    );
    return () => {
      stale = true;
    };
  }, [key]);
  return routes;
}
