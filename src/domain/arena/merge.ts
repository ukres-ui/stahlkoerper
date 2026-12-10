/**
 * Merging the arena data of two devices (used by domain/sync.ts).
 * Matches: only ever added, matched by id. Elo and rank: replayed from the merged matches, never "the newer row
 * wins", so two devices cannot drift apart. Campaign: the maximum of both. League weeks: all of them, a result
 * from the server beats a local one. Settings (nickname, league switch, title): the newer row.
 */
import { replayStanding } from './standing';
import type { ArenaProfileRow, ArenaTables, CampaignRow, LeagueWeekRow, MatchRecord } from './types';

interface Stamped {
  id: string;
  createdAt: number;
  updatedAt: number;
}

/** Content of a row without its time, with sorted keys: the order in which fields were written must not matter. */
const body = (row: Stamped) =>
  JSON.stringify(row, (key, value: unknown) => {
    if (key === 'updatedAt') return undefined;
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return value;
    const record = value as Record<string, unknown>;
    return Object.fromEntries(Object.keys(record).sort().map((k) => [k, record[k]]));
  });

/**
 * The sync compares rows by id and time only. A merged row that equals one side keeps that side's time; one that
 * is new on both sides gets a time after both, so every device sees that it has to take it over.
 */
function settle<T extends Stamped>(merged: T, a: T, b?: T): T {
  if (body(merged) === body(a)) return a;
  if (b && body(merged) === body(b)) return b;
  return { ...merged, updatedAt: Math.max(a.updatedAt, b?.updatedAt ?? 0) + 1 };
}

function mergeById<T extends Stamped>(local: readonly T[], remote: readonly T[], both: (a: T, b: T) => T): T[] {
  const byId = new Map<string, T>();
  for (const row of local) byId.set(row.id, row);
  for (const row of remote) {
    const mine = byId.get(row.id);
    byId.set(row.id, mine ? both(mine, row) : row);
  }
  return [...byId.values()];
}

const newer = <T extends Stamped>(a: T, b: T) => (b.updatedAt > a.updatedAt ? b : a);

export function mergeMatches(local: readonly MatchRecord[], remote: readonly MatchRecord[]): MatchRecord[] {
  // The copy that already knows the decision of the server is the complete one.
  return mergeById(local, remote, (a, b) => (a.serverDelta !== undefined && b.serverDelta === undefined ? a : b.serverDelta !== undefined && a.serverDelta === undefined ? b : newer(a, b)));
}

const least = (a?: number, b?: number) => (a === undefined ? b : b === undefined ? a : Math.min(a, b));

export function mergeCampaign(local: readonly CampaignRow[], remote: readonly CampaignRow[]): CampaignRow[] {
  return mergeById(local, remote, (a, b) => {
    const clearedAt = least(a.clearedAt, b.clearedAt);
    const bestMs = least(a.bestMs, b.bestMs);
    const merged: CampaignRow = {
      id: a.id,
      createdAt: Math.min(a.createdAt, b.createdAt),
      updatedAt: Math.max(a.updatedAt, b.updatedAt),
      attempts: Math.max(a.attempts, b.attempts),
      stars: Math.max(a.stars, b.stars),
      ...(clearedAt !== undefined ? { clearedAt } : {}),
      ...(bestMs !== undefined ? { bestMs } : {}),
    };
    return settle(merged, a, b);
  });
}

export function mergeLeague(local: readonly LeagueWeekRow[], remote: readonly LeagueWeekRow[]): LeagueWeekRow[] {
  return mergeById(local, remote, (a, b) => {
    const first = a.createdAt <= b.createdAt ? a : b;
    const server = a.server && b.server ? newer(a, b).server : (a.server ?? b.server);
    const merged: LeagueWeekRow = {
      id: a.id,
      createdAt: first.createdAt,
      updatedAt: Math.max(a.updatedAt, b.updatedAt),
      // The league of the week is the one joined first.
      tier: first.tier,
      ...(server ? { server } : {}),
    };
    return settle(merged, a, b);
  });
}

/** Writes rating and rank from the replay into the profile row. The row is returned as it is when nothing changes. */
export function withStanding(profile: ArenaProfileRow, matches: readonly MatchRecord[]): ArenaProfileRow {
  const s = replayStanding(matches);
  if (profile.elo === s.elo && profile.rankStep === s.step && profile.peakElo === s.peakElo && profile.peakStep === s.peakStep && profile.games === s.games) return profile;
  return { ...profile, elo: s.elo, rankStep: s.step, peakElo: s.peakElo, peakStep: s.peakStep, games: s.games };
}

export function mergeProfile(local: ArenaProfileRow | undefined, remote: ArenaProfileRow | undefined, matches: readonly MatchRecord[]): ArenaProfileRow[] {
  const a = local ?? remote;
  if (!a) return [];
  const b = local && remote ? remote : undefined;
  let merged = a;
  if (b) {
    const [young, old] = b.updatedAt > a.updatedAt ? [b, a] : [a, b];
    // A device that never chose a nickname must not wipe the one chosen elsewhere.
    merged = { ...young, createdAt: Math.min(a.createdAt, b.createdAt), nickname: young.nickname || old.nickname, title: young.title || old.title };
  }
  return [settle(withStanding(merged, matches), a, b)];
}

export function mergeArena(local: Partial<ArenaTables>, remote: Partial<ArenaTables>): ArenaTables {
  const arenaMatches = mergeMatches(local.arenaMatches ?? [], remote.arenaMatches ?? []);
  return {
    arenaMatches,
    arenaProfile: mergeProfile(local.arenaProfile?.[0], remote.arenaProfile?.[0], arenaMatches),
    arenaCampaign: mergeCampaign(local.arenaCampaign ?? [], remote.arenaCampaign ?? []),
    arenaLeague: mergeLeague(local.arenaLeague ?? [], remote.arenaLeague ?? []),
  };
}
