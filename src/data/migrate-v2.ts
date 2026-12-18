/**
 * Version 2 keeps its data in a new database (`stahlkoerper-v2`) and copies the old one (`stahlkoerper`, Version 1.x)
 * into it once, on the first start. The old database is only READ, never changed or deleted (except when the user wipes
 * all data on purpose), so going back to Version 1.4.0 always finds its data as it was. The copy is one transaction:
 * either everything arrives and the counts match, or nothing is written and the next start tries again.
 */
import Dexie from 'dexie';
import { IS_BETA } from '../channel';
import type { StahlDb } from './db';

export const LEGACY_DB_NAME = 'stahlkoerper';
/** Meta row that says "the check for old data is done". */
export const MIGRATION_KEY = 'migratedFromV1';

export interface MigrationMark {
  at: number;
  /** Rows copied per table; empty when there was nothing to copy. */
  counts: Record<string, number>;
  /** How it ended: copied, no old database, or the user wiped everything. */
  how: 'copied' | 'fresh' | 'wiped';
}

export type MigrationResult = { status: 'skipped' | 'already' | 'fresh' | 'copied'; counts?: Record<string, number> };

/** The check after the copy: every table has at least as many rows as were read. Returns the tables that do not. */
export function missingRows(expected: Record<string, number>, actual: Record<string, number>): string[] {
  return Object.keys(expected).filter((name) => (actual[name] ?? 0) < (expected[name] ?? 0));
}

/** Copies the old database into `target` once. Throws when the copy could not be completed (nothing is written then). */
export async function migrateFromLegacy(target: StahlDb): Promise<MigrationResult> {
  // The beta has its own database from the start, the real app's data is none of its business.
  if (IS_BETA) return { status: 'skipped' };
  await target.open();
  if (await target.meta.get(MIGRATION_KEY)) return { status: 'already' };

  const mark = (how: MigrationMark['how'], counts: Record<string, number>) => target.meta.put({ key: MIGRATION_KEY, value: { at: Date.now(), counts, how } satisfies MigrationMark });

  if (!(await Dexie.exists(LEGACY_DB_NAME))) {
    await mark('fresh', {});
    return { status: 'fresh' };
  }

  // Dexie without a schema opens whatever is there at its current version and never upgrades it.
  const legacy = new Dexie(LEGACY_DB_NAME);
  const rows: Record<string, unknown[]> = {};
  try {
    await legacy.open();
    const names = legacy.tables.map((t) => t.name).filter((name) => target.tables.some((t) => t.name === name));
    // One read transaction, so the copy is a consistent snapshot.
    await legacy.transaction('r', legacy.tables, async () => {
      for (const name of names) rows[name] = await legacy.table(name).toArray();
    });
  } finally {
    legacy.close();
  }
  const expected = Object.fromEntries(Object.entries(rows).map(([name, list]) => [name, list.length]));
  if (Object.values(expected).every((n) => n === 0)) {
    await mark('fresh', expected);
    return { status: 'fresh', counts: expected };
  }

  await target.transaction('rw', target.tables, async () => {
    for (const [name, list] of Object.entries(rows)) if (list.length) await target.table(name).bulkPut(list);
    const actual: Record<string, number> = {};
    for (const name of Object.keys(rows)) actual[name] = await target.table(name).count();
    const bad = missingRows(expected, actual);
    // Throwing here rolls the whole transaction back.
    if (bad.length) throw new Error(`migration check failed for: ${bad.join(', ')}`);
    await mark('copied', expected);
  });
  return { status: 'copied', counts: expected };
}

/** "Delete all data" on purpose: the old database goes too, otherwise the next start would copy it back. */
export async function forgetLegacy(): Promise<void> {
  if (IS_BETA) return;
  await Dexie.delete(LEGACY_DB_NAME);
}
