/**
 * Merging two copies of the data (this phone and the server copy). Pure, so it can be checked on its own.
 * Rows are matched by id and the newer `updatedAt` wins. A row that exists only on one side is kept, so
 * nothing is lost; the price is that a row deleted on one device can come back from another one.
 */
import type { UsageFlags } from './types';
import { mergePlans } from './schedule';
import { mergeShop } from './shop';
import { mergeArena } from './arena/merge';
import type { Backup, BackupTables, TableName } from './backup';

interface Stamped {
  id: string;
  updatedAt?: number;
  createdAt?: number;
  at?: number;
}

const stamp = (row: Stamped) => row.updatedAt ?? row.createdAt ?? row.at ?? 0;

function mergeRows<T extends Stamped>(local: T[], remote: T[]): T[] {
  const byId = new Map<string, T>();
  for (const row of local) byId.set(row.id, row);
  for (const row of remote) {
    const mine = byId.get(row.id);
    // Equal times: keep the local row, so a merge of identical copies changes nothing.
    if (!mine || stamp(row) > stamp(mine)) byId.set(row.id, row);
  }
  return [...byId.values()];
}

const withoutTime = (value: unknown) => JSON.stringify(value, (key, v: unknown) => (key === 'updatedAt' ? undefined : v));

/** A copy that holds nothing of its own: no finished start screen and no entries. */
export function isBlank(b: Backup): boolean {
  if (b.tables.profile.some((p) => p.onboardedAt)) return false;
  return (Object.keys(b.tables) as TableName[]).every((name) => name === 'profile' || name === 'plan' || name === 'body' || b.tables[name].length === 0);
}

export function mergeBackups(local: Backup, remote: Backup): Backup {
  if (isBlank(local)) return { ...remote, createdAt: Date.now() };
  if (isBlank(remote)) return { ...local, createdAt: Date.now() };
  const tables = {} as BackupTables;
  for (const name of Object.keys(local.tables) as TableName[]) {
    if (name === 'profile' || name === 'plan') continue;
    (tables[name] as Stamped[]) = mergeRows(local.tables[name] as Stamped[], (remote.tables[name] ?? []) as Stamped[]);
  }
  const [profile, other] = [...local.tables.profile, ...remote.tables.profile].sort((a, b) => stamp(b) - stamp(a));
  // The newer profile wins, but purchases of both devices stay: nothing bought may get lost.
  const shop = mergeShop(profile?.shop, other?.shop);
  tables.profile = profile ? [shop ? { ...profile, shop } : profile] : [];
  const [mine] = local.tables.plan;
  const [theirs] = remote.tables.plan;
  if (mine && theirs) {
    const [newer, older] = stamp(mine) >= stamp(theirs) ? [mine, theirs] : [theirs, mine];
    tables.plan = [withoutTime(newer) === withoutTime(mergePlans(newer, older)) ? newer : mergePlans(newer, older)];
  } else tables.plan = mine ? [mine] : theirs ? [theirs] : [];
  // Arena: matches are only added, and Elo and rank are replayed from them instead of "the newer row wins".
  Object.assign(tables, mergeArena(local.tables, remote.tables));
  const flags: UsageFlags = {};
  for (const key of ['usedScanner', 'usedGps', 'usedBackup'] as const) if (local.flags[key] || remote.flags[key]) flags[key] = true;
  return { app: 'stahlkoerper', schema: Math.max(local.schema, remote.schema), createdAt: Date.now(), tables, flags };
}

/** True when both copies hold the same rows with the same times. */
export function sameData(a: Backup, b: Backup): boolean {
  for (const name of Object.keys(a.tables) as TableName[]) {
    const x = a.tables[name] as Stamped[];
    const y = (b.tables[name] ?? []) as Stamped[];
    if (x.length !== y.length) return false;
    if (name === 'profile' || name === 'plan') {
      if (x.length && withoutTime(x[0]) !== withoutTime(y[0])) return false;
      continue;
    }
    const times = new Map(y.map((row) => [row.id, stamp(row)]));
    if (x.some((row) => times.get(row.id) !== stamp(row))) return false;
  }
  return withoutTime(a.flags) === withoutTime(b.flags);
}
