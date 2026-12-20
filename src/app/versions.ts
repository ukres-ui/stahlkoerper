/** Which version is newer, and which entries of the version overview are news for someone who updates. */
import { versions, type Version } from '../i18n/versionen.de';

/** Positive when a is newer than b, negative when older, 0 when equal ("2.0.1" against "2.0.10" works). */
export function compareVersions(a: string, b: string): number {
  const left = a.split('.').map((n) => Number.parseInt(n, 10) || 0);
  const right = b.split('.').map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const diff = (left[i] ?? 0) - (right[i] ?? 0);
    if (diff) return diff;
  }
  return 0;
}

/** True when the app now is a newer version than the one that ran before (a rollback to an older one is no news). */
export const isNewVersion = (seen: string, now: string) => compareVersions(now, seen) > 0;

/** The entries after `seen` up to `now`, newest first, at most `max`. */
export function versionsSince(seen: string, now: string, max = 2): Version[] {
  return versions.filter((v) => compareVersions(v.id, seen) > 0 && compareVersions(v.id, now) <= 0).slice(0, max);
}
