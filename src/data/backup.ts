/** Export and import of the whole database (chapter 4.4). */
import type { Profile } from '../domain/types';
import { mergePlans } from '../domain/schedule';
import { BACKUP_SCHEMA, emptyTables, toCsv, type Backup, type BackupTables, type ParsedImport, type TableName } from '../domain/backup';
import { toDayKey } from '../domain/dates';
import { db } from './db';
import { appData, foods, importGeneration, presets, refresh, templates } from './store';
import { defaultProfile } from './defaults';
import { setFlag, setMeta } from './repo';
import { refreshArena } from './arena';

const NAMES = Object.keys(emptyTables()) as TableName[];

export async function createBackup(): Promise<Backup> {
  const tables = emptyTables();
  await db.transaction('r', db.tables, async () => {
    await Promise.all(
      NAMES.map(async (name) => {
        (tables[name] as unknown[]) = await db.table(name).toArray();
      }),
    );
  });
  return { app: 'stahlkoerper', schema: BACKUP_SCHEMA, createdAt: Date.now(), tables, flags: appData.value.flags };
}

export async function markBackupDone(): Promise<void> {
  await setMeta('lastBackup', Date.now());
  await setFlag('usedBackup');
}

export interface ImportPreview {
  counts: Partial<Record<TableName, number>>;
  /** Rows whose id already exists. */
  duplicates: number;
}

export async function previewImport(parsed: ParsedImport): Promise<ImportPreview> {
  const counts: ImportPreview['counts'] = {};
  let duplicates = 0;
  for (const name of NAMES) {
    const rows = parsed.tables[name] as { id: string }[];
    if (!rows.length) continue;
    counts[name] = rows.length;
    if (name === 'profile' || name === 'plan') continue;
    const existing = await db.table(name).bulkGet(rows.map((r) => r.id));
    duplicates += existing.filter(Boolean).length;
  }
  return { counts, duplicates };
}

/**
 * `merge` keeps existing rows with the same id, `replace` clears everything first.
 * Files from the old prototype only carry a few profile fields, which are laid over the profile.
 */
export async function applyImport(parsed: ParsedImport, mode: 'merge' | 'replace'): Promise<void> {
  const tables: BackupTables = parsed.tables;
  const currentProfile = appData.value.profile;
  const onboardedAt = currentProfile.onboardedAt;
  const { sets, sessions, cardio, food, checkins, body, water } = appData.value;
  // A fresh install has a profile and plan but nothing of its own worth keeping.
  // The starting weight stored by onboarding does not count.
  const startDay = onboardedAt ? toDayKey(onboardedAt) : undefined;
  const ownBody = body.filter((b) => b.day !== startDay);
  const hasOwn =
    [sets, sessions, cardio, food, checkins, ownBody, water, foods.value, templates.value, presets.value].some((rows) => rows.length > 0);
  await db.transaction('rw', db.tables, async () => {
    // The meta table holds what belongs to this phone and not to the data: the login, the "old data was copied" mark,
    // alarms, planned trips, voice clips and small settings. None of it is part of a backup, so a replace leaves it
    // alone (the usage flags are written again below). Deleting the copy mark would copy the old Version 1 database
    // over the imported data at the next start.
    if (mode === 'replace') await Promise.all(db.tables.filter((t) => t.name !== 'meta').map((t) => t.clear()));
    for (const name of NAMES) {
      if (name === 'profile' || name === 'plan') continue;
      const rows = tables[name] as { id: string }[];
      if (!rows.length) continue;
      const table = db.table(name);
      if (mode === 'merge') {
        const existing = await table.bulkGet(rows.map((r) => r.id));
        await table.bulkPut(rows.filter((_, i) => !existing[i]));
      } else {
        await table.bulkPut(rows);
      }
    }

    const incoming = tables.profile[0];
    if (incoming) {
      const base: Profile = mode === 'replace' ? defaultProfile() : currentProfile;
      const takeOver = mode === 'replace' || parsed.kind === 'prototype' || !onboardedAt || !hasOwn;
      const next: Profile = takeOver ? { ...base, ...incoming, id: 'me', updatedAt: Date.now() } : base;
      next.onboardedAt ??= onboardedAt ?? Date.now();
      await db.profile.put(next);
    }

    const plan = tables.plan[0];
    if (plan) {
      const current = await db.plan.get('plan');
      await db.plan.put(mode === 'replace' || !hasOwn || !current ? plan : mergePlans(current, plan));
    }

    if (parsed.kind === 'prototype') {
      // The imported history starts before today, so streak counting must start there too.
      const first = [...tables.sets, ...tables.sessions, ...tables.cardio].map((r) => r.day).sort()[0];
      if (first) {
        const stored = (await db.plan.get('plan')) ?? appData.value.plan;
        const days = incoming?.trainingDays ?? currentProfile.trainingDays;
        const oldest = stored.trainingDaysHistory[0]?.from;
        await db.plan.put({
          ...stored,
          programStart: first < stored.programStart ? first : stored.programStart,
          // Only fill the time before the own history, never replace it.
          trainingDaysHistory:
            !oldest || first < oldest ? [{ from: first, days }, ...(hasOwn ? stored.trainingDaysHistory : [])] : stored.trainingDaysHistory,
          updatedAt: Date.now(),
        });
      }
    }

    const flags = { ...(mode === 'merge' ? appData.value.flags : {}), ...parsed.flags };
    await db.meta.put({ key: 'flags', value: flags });
  });
  // Before the new data arrives on screen.
  importGeneration.value++;
  await refresh();
  await refreshArena();
}

/**
 * Writes a merged copy after a sync: every row is put, nothing is removed, and the drafts and the account of this
 * phone stay as they are. Counts as an import, so history that arrives from another device is not celebrated.
 */
export async function applyMerged(merged: Backup): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    for (const name of NAMES) {
      if (name === 'profile' || name === 'plan') continue;
      const rows = merged.tables[name] as { id: string }[];
      if (rows.length) await db.table(name).bulkPut(rows);
    }
    const profile = merged.tables.profile[0];
    if (profile) await db.profile.put({ ...defaultProfile(), ...profile, id: 'me' });
    const plan = merged.tables.plan[0];
    if (plan) await db.plan.put(plan);
    await db.meta.put({ key: 'flags', value: merged.flags });
  });
  importGeneration.value++;
  await refresh();
  await refreshArena();
}

export async function csvFiles(): Promise<{ name: string; content: string }[]> {
  const [sets, cardio, entries, body] = await Promise.all([
    db.sets.orderBy('at').toArray(),
    db.cardio.orderBy('startedAt').toArray(),
    db.entries.orderBy('day').toArray(),
    db.body.orderBy('day').toArray(),
  ]);
  const time = (t: number) => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  return [
    {
      name: 'stahlkoerper-saetze.csv',
      content: toCsv(
        ['Datum', 'Uhrzeit', 'Übung', 'Wiederholungen', 'Sekunden', 'Quelle', 'Qualität', 'Gültig', 'Ungültig'],
        sets.map((s) => [s.day, time(s.at), s.exerciseId, s.reps, s.seconds, s.source, s.quality, s.validReps, s.invalidReps]),
      ),
    },
    {
      name: 'stahlkoerper-ausdauer.csv',
      content: toCsv(
        ['Datum', 'Uhrzeit', 'Art', 'Strecke (m)', 'Zeit (s)', 'Kalorien (geschätzt)', 'Quelle'],
        cardio.map((c) => [c.day, time(c.startedAt), c.kind, c.distanceM, c.movingSeconds, c.kcal, c.source]),
      ),
    },
    {
      name: 'stahlkoerper-essen.csv',
      content: toCsv(
        ['Datum', 'Mahlzeit', 'Name', 'Gramm', 'kcal', 'Eiweiß (g)', 'Kohlenhydrate (g)', 'Fett (g)'],
        entries.map((e) => {
          const f = e.grams / 100;
          const r1 = (v: number) => Math.round(v * f * 10) / 10;
          return [e.day, e.meal, e.name, e.grams, r1(e.snapshot.kcal), r1(e.snapshot.protein), r1(e.snapshot.carbs), r1(e.snapshot.fat)];
        }),
      ),
    },
    {
      name: 'stahlkoerper-koerper.csv',
      content: toCsv(
        ['Datum', 'Gewicht (kg)', 'Taille (cm)', 'Notiz'],
        body.map((b) => [b.day, b.weightKg, b.waistCm, b.note]),
      ),
    },
  ];
}
