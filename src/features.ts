/**
 * Feature switches for Version 2. A parked feature (false) disappears from the tab bar, cards and menus and its route
 * leads to Heute. Its code, its screens and its saved data stay untouched, so a feature can come back later by flipping
 * one switch (and, if needed, a redesign). The data layer never reads these switches (checked by `simulate:features`).
 */
export const FEATURES = {
  /** Push-up alarm clock (rings only while the app is open). Parked until real notifications exist. */
  alarm: false,
  /** Recording your own voice for the counter announcements. The spoken announcements themselves stay. */
  voicePack: false,
  /** "Deine Gegend" map card on Ausdauer and before a run. The journey and the run map stay. */
  nearbyMap: false,
  /** Micro sets row on Heute. */
  microSets: false,
  /** Chest row on Heute. The chests live in the Schmiede. */
  chestLine: false,
  /** Link to the style guide page in the settings (the page stays reachable by address for development). */
  designLink: false,
} as const;

export type FeatureId = keyof typeof FEATURES;

/** Routes that belong to one feature. When it is parked they lead to Heute. */
export const FEATURE_ROUTES: Record<string, FeatureId> = {
  wecker: 'alarm',
};

export function routeParked(path: string, flags: Record<FeatureId, boolean> = FEATURES): boolean {
  const id = FEATURE_ROUTES[path];
  return id !== undefined && !flags[id];
}
