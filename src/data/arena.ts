/**
 * The arena in the database and as signals: settings, match history, campaign progress and league weeks.
 * Screens read the signals and call the functions here; nothing else writes the arena tables.
 *
 * Elo, rank, statistics, Funken and titles are never read from stored numbers: they are computed from the rows
 * (domain/arena/standing.ts, rewards.ts). The profile row only keeps a copy for the backup.
 */
import { computed, effect, signal, untracked } from '@preact/signals';
import type { SetLog } from '../domain/types';
import { toDayKey } from '../domain/dates';
import type { Bot } from '../domain/arena/bots';
import { BOT_NAMES } from '../domain/arena/bots';
import { stageById } from '../domain/arena/bosses';
import { splitBursts } from '../domain/arena/bursts';
import { bookFight, campaignProgress, fightSummary, type FightState, type FightSummary } from '../domain/arena/campaign';
import { ELO_START } from '../domain/arena/elo';
import { nicknameIssue, tidyNickname, type NicknameIssue } from '../domain/arena/fairness';
import { isoWeekKey, localLeague, pushupsInWeek, weekResult, type LeagueTable, type WeekResult } from '../domain/arena/league';
import { botChoices, pickBotOpponent, type BotChoice } from '../domain/arena/matchmaking';
import { withStanding } from '../domain/arena/merge';
import { checkRun, type PlausibilityIssue } from '../domain/arena/plausibility';
import { rankLabel, rankMove, rankProgress, stepAt, type RankMove, type TierKey } from '../domain/arena/ranks';
import { arenaFunken, earnedTitles, matchFunken } from '../domain/arena/rewards';
import { START_STEP, replayStanding } from '../domain/arena/standing';
import type { ArenaProfileRow, CampaignRow, LeagueServerResult, LeagueWeekRow, MatchOpponent, MatchRecord, MatchResult, ServerRating } from '../domain/arena/types';
import { db, newId } from './db';
import { appData, inOrder, refresh, today } from './store';

export const defaultArenaProfile = (): ArenaProfileRow => ({
  id: 'me',
  createdAt: 0,
  updatedAt: 0,
  nickname: '',
  leagueOptIn: true,
  title: '',
  elo: ELO_START,
  rankStep: START_STEP,
  peakElo: ELO_START,
  peakStep: START_STEP,
  games: 0,
});

// ---- Mirror of the tables

export const arenaProfile = signal<ArenaProfileRow>(defaultArenaProfile());
/** All stored duels, oldest first. */
export const arenaMatches = signal<MatchRecord[]>([]);
export const arenaCampaignRows = signal<CampaignRow[]>([]);
export const arenaLeagueRows = signal<LeagueWeekRow[]>([]);

// ---- Computed from the rows

/** Elo, rank step, peak, Elo history and statistics. */
export const arenaStanding = computed(() => replayStanding(arenaMatches.value));

/** The rank ready for display: step, label ("Gold II", "Legende 2210") and progress to the next step. */
export const arenaRank = computed(() => {
  const s = arenaStanding.value;
  return { step: stepAt(s.step), label: rankLabel(s.step, s.elo), progress: rankProgress(s.step, s.elo), peak: stepAt(s.peakStep) };
});

/** Every stage of the campaign with its state (cleared, open, locked). */
export const arenaCampaign = computed(() => campaignProgress(arenaCampaignRows.value));

// Own sets as their own signal: the league only recomputes when sets change, not on every profile edit.
const ownSets = computed(() => appData.value.sets);
const currentWeek = computed(() => isoWeekKey(today.value));

/** Results of the league weeks that are over, newest first. */
export const arenaLeagueResults = computed<WeekResult[]>(() =>
  arenaLeagueRows.value
    .filter((row) => row.id < currentWeek.value)
    .sort((a, b) => (a.id < b.id ? 1 : -1))
    .map((row) => weekResult(row.id, row.tier as TierKey, pushupsInWeek(ownSets.value, row.id), row.server)),
);

/** Funken earned in the arena, by source. The total is part of the normal Funken balance. */
export const arenaFunkenParts = computed(() =>
  arenaFunken({ matches: arenaMatches.value, peakStep: arenaStanding.value.peakStep, campaign: arenaCampaignRows.value, weeks: arenaLeagueResults.value }),
);
const funkenTotal = computed(() => arenaFunkenParts.value.total);

/** Ids of the titles the player may wear (texts: i18n `arenaStory.titles`). */
export const arenaTitles = computed(() => earnedTitles(arenaStanding.value, arenaCampaignRows.value, arenaLeagueResults.value));

/** True once a nickname is chosen: needed for duels against people, not for bots and bosses. */
export const hasNickname = computed(() => arenaProfile.value.nickname.length > 0);

// The balance in the shop is computed in domain/derived.ts from AppData; the arena adds its part there.
effect(() => {
  const total = funkenTotal.value;
  untracked(() => {
    if ((appData.peek().bonusFunken ?? 0) !== total) appData.value = { ...appData.peek(), bonusFunken: total };
  });
});

/** Tells the account sync that something changed (it watches `appData`). */
function touch() {
  appData.value = { ...appData.peek() };
}

/** Reloads the arena tables. Called at the start, after an import and after a sync. */
export const refreshArena = (): Promise<void> => inOrder(loadArena);

async function loadArena(): Promise<void> {
  const [profile, matches, campaign, league] = await Promise.all([
    db.arenaProfile.get('me'),
    db.arenaMatches.orderBy('at').toArray(),
    db.arenaCampaign.toArray(),
    db.arenaLeague.toArray(),
  ]);
  // The stored numbers may be stale after a merge; the replay is the truth.
  arenaMatches.value = matches;
  arenaProfile.value = withStanding({ ...defaultArenaProfile(), ...profile }, matches);
  arenaCampaignRows.value = campaign;
  arenaLeagueRows.value = league;
}

const storedProfile = async (): Promise<ArenaProfileRow> => {
  const now = Date.now();
  return (await db.arenaProfile.get('me')) ?? { ...defaultArenaProfile(), createdAt: now, updatedAt: now };
};

type Settings = Partial<Pick<ArenaProfileRow, 'nickname' | 'leagueOptIn' | 'title' | 'lastBotId'>>;

export async function saveArenaProfile(patch: Settings): Promise<void> {
  await db.transaction('rw', db.arenaProfile, db.arenaMatches, async () => {
    const current = await storedProfile();
    const matches = await db.arenaMatches.toArray();
    await db.arenaProfile.put({ ...withStanding({ ...current, ...patch }, matches), id: 'me', updatedAt: Date.now() });
  });
  await refreshArena();
  touch();
}

/** Saves the nickname if it is allowed. Returns what is wrong with it otherwise. */
export async function setNickname(name: string): Promise<NicknameIssue | undefined> {
  const issue = nicknameIssue(name, BOT_NAMES);
  if (issue) return issue;
  await saveArenaProfile({ nickname: tidyNickname(name) });
  return undefined;
}

export async function setLeagueOptIn(on: boolean): Promise<void> {
  await saveArenaProfile({ leagueOptIn: on });
  if (on) await ensureLeagueWeek();
}

/** Wears a title (only earned ones), or none with an empty id. */
export async function setArenaTitle(id: string): Promise<void> {
  if (id && !arenaTitles.peek().includes(id)) return;
  await saveArenaProfile({ title: id });
}

// ---- Duels

export interface RecordMatchInput {
  /** The finished duel from the own view (domain/arena/formats.ts `duelResult`, or what the server sent). */
  result: MatchResult;
  opponent: MatchOpponent;
  /** Counts for Elo and rank. Default true. */
  ranked?: boolean;
  /** Online duels: the rating change the server decided. Leave out for bots. */
  server?: ServerRating;
  /** Times of the own counted repetitions in milliseconds since the start signal. */
  repTimes?: readonly number[];
  /** Times of the own repetitions that earned a Bravo extra. */
  bravoTimes?: readonly number[];
  /** Mean camera quality of the own repetitions, 0..100. */
  quality?: number;
  /** Id of the duel. Online: the id from the server, so the same duel is never stored twice. */
  id?: string;
  /** End of the duel, now by default. */
  at?: number;
}

export interface RecordedMatch {
  record: MatchRecord;
  before: { elo: number; step: number };
  after: { elo: number; step: number };
  /** Elo change of this duel, 0 for unrated ones. */
  delta: number;
  /** Promotion or demotion, for the ceremony. */
  move: RankMove;
  /** Funken this duel paid (duel reward plus a first-time rank reward). */
  funken: number;
  /** Titles earned with this duel. */
  newTitles: string[];
  /** The own repetitions failed the plausibility check: stored without rating. */
  flagged: boolean;
  /** The duel was already stored (same id): nothing was written. */
  duplicate: boolean;
}

/** Only clear signs of cheating flag a local duel; a wrong count from a display bug must not cost the rating. */
const HARD_ISSUES: readonly PlausibilityIssue[] = ['tooFast', 'tooManyInWindow', 'tooManyPerMinute', 'tooRegular', 'bravoTooMany', 'bravoTooClose', 'notANumber'];

function setsOf(matchId: string, endAt: number, durationMs: number, reps: number, repTimes: readonly number[] | undefined, quality: number | undefined): SetLog[] {
  if (reps <= 0) return [];
  const startAt = endAt - durationMs;
  const base = { createdAt: endAt, updatedAt: endAt, exerciseId: 'pushup_std', source: 'camera' as const, ...(quality !== undefined ? { quality: Math.round(quality) } : {}) };
  const bursts = repTimes?.length === reps ? splitBursts(repTimes) : [];
  // Without usable times the duel is stored as one set, never as a record attempt.
  if (!bursts.length) return [{ ...base, id: `${matchId}-s1`, day: toDayKey(endAt), at: endAt, reps, validReps: reps, invalidReps: 0 }];
  return bursts.map((b, i) => ({
    ...base,
    id: `${matchId}-s${i + 1}`,
    day: toDayKey(endAt),
    at: Math.round(startAt + b.endMs),
    reps: b.reps,
    validReps: b.reps,
    invalidReps: 0,
    repTimes: b.repTimes,
  }));
}

/**
 * Stores a finished duel, against a bot or a person. Bot duels are rated here; for online duels pass `server`
 * and its change is taken over. The own push-ups also go into the training history (as the sets they were).
 */
export async function recordMatch(input: RecordMatchInput): Promise<RecordedMatch> {
  const at = input.at ?? Date.now();
  const id = input.id ?? newId();
  const before = arenaStanding.peek();
  const titlesBefore = arenaTitles.peek();
  const funkenBefore = arenaFunkenParts.peek();
  const ranked = input.ranked ?? true;
  const { result } = input;

  let flagged = false;
  if (ranked && input.repTimes) {
    const report = checkRun({ repTimes: input.repTimes, reps: input.repTimes.length, bravoTimes: input.bravoTimes, durationMs: result.durationMs });
    flagged = report.issues.some((issue) => HARD_ISSUES.includes(issue));
  }
  const record: MatchRecord = {
    id,
    createdAt: at,
    updatedAt: at,
    at,
    day: toDayKey(at),
    ranked,
    opponent: input.opponent,
    result,
    ...(input.server ? { serverDelta: Math.round(input.server.delta) } : {}),
    ...(flagged ? { flagged: true } : {}),
  };

  let duplicate = false;
  await db.transaction('rw', db.arenaMatches, db.arenaProfile, db.arenaLeague, db.sets, async () => {
    if (await db.arenaMatches.get(id)) {
      duplicate = true;
      return;
    }
    await db.arenaMatches.put(record);
    // Flagged repetitions stay out of the training history too.
    if (!flagged) await db.sets.bulkPut(setsOf(id, at, result.durationMs, result.me.reps, input.repTimes, input.quality));
    const matches = await db.arenaMatches.toArray();
    const profile = await storedProfile();
    const lastBotId = input.opponent.kind === 'bot' ? input.opponent.id : profile.lastBotId;
    await db.arenaProfile.put({ ...withStanding({ ...profile, ...(lastBotId ? { lastBotId } : {}) }, matches), updatedAt: at });
    await joinWeek(profile, at);
  });
  await refresh(['sets']);
  await refreshArena();

  const after = arenaStanding.peek();
  const point = after.history.find((p) => p.matchId === id);
  const paid = matchFunken(arenaMatches.peek()).get(id) ?? 0;
  const rankPaid = arenaFunkenParts.peek().ranks - funkenBefore.ranks;
  return {
    record: arenaMatches.peek().find((m) => m.id === id) ?? record,
    before: { elo: before.elo, step: before.step },
    after: { elo: after.elo, step: after.step },
    delta: duplicate ? 0 : (point?.delta ?? 0),
    move: rankMove(before.step, after.step),
    funken: duplicate ? 0 : paid + Math.max(0, rankPaid),
    newTitles: arenaTitles.peek().filter((t) => !titlesBefore.includes(t)),
    flagged,
    duplicate,
  };
}

/** A fitting bot for the next duel (never the one from the last duel). Pure choice, nothing is stored. */
export function findBotOpponent(random: () => number = Math.random): Bot {
  return pickBotOpponent(arenaStanding.peek().elo, { lastBotId: arenaProfile.peek().lastBotId, random });
}

/** All bots with what a duel against each is worth right now ("Gegner selbst wählen"). */
export function listBotChoices(): BotChoice[] {
  const s = arenaStanding.peek();
  return botChoices(s.elo, s.games, s.run);
}

// ---- Campaign

export interface RecordedFight {
  summary: FightSummary;
  row: CampaignRow;
  /** First victory on this stage: reward and title are new. */
  firstClear: boolean;
  /** Funken paid now (0 on replays and defeats). */
  funken: number;
  /** Title id earned now, if the stage gives one. */
  title?: string;
}

/**
 * Stores the end of a fight (won, lost or given up) and writes the push-ups into the training history.
 * `repTimes`: times of the repetitions in milliseconds since the fight started.
 */
export async function recordFight(stageId: string, fight: FightState, options: { repTimes?: readonly number[]; quality?: number; at?: number } = {}): Promise<RecordedFight | undefined> {
  const stage = stageById(stageId);
  if (!stage) return undefined;
  const at = options.at ?? Date.now();
  const summary = fightSummary(fight);
  let booking = bookFight(undefined, stageId, summary, at);
  await db.transaction('rw', [db.arenaCampaign, db.arenaProfile, db.arenaLeague, db.arenaMatches, db.sets], async () => {
    booking = bookFight(await db.arenaCampaign.get(stageId), stageId, summary, at);
    await db.arenaCampaign.put(booking.row);
    await db.sets.bulkPut(setsOf(`${stageId}-${at}`, at, fight.nowMs, summary.reps, options.repTimes, options.quality));
    await joinWeek(await storedProfile(), at);
  });
  await refresh(['sets']);
  await refreshArena();
  return {
    summary,
    row: booking.row,
    firstClear: booking.firstClear,
    funken: booking.firstClear ? stage.reward.funken : 0,
    ...(booking.firstClear && stage.reward.title ? { title: stage.reward.title } : {}),
  };
}

// ---- League

/** Inside a transaction that covers `arenaLeague`: joins the running week if the player takes part. */
async function joinWeek(profile: ArenaProfileRow, now: number): Promise<boolean> {
  if (!profile.leagueOptIn) return false;
  const id = isoWeekKey(toDayKey(now));
  if (await db.arenaLeague.get(id)) return false;
  const matches = await db.arenaMatches.toArray();
  await db.arenaLeague.put({ id, createdAt: now, updatedAt: now, tier: stepAt(replayStanding(matches).step).tier.key });
  return true;
}

/** Joins the league of the running week (if the switch is on). Call it when the arena opens. */
export async function ensureLeagueWeek(now = Date.now()): Promise<void> {
  let joined = false;
  await db.transaction('rw', db.arenaLeague, db.arenaMatches, db.arenaProfile, async () => {
    joined = await joinWeek((await db.arenaProfile.get('me')) ?? arenaProfile.peek(), now);
  });
  if (!joined) return;
  await refreshArena();
  touch();
}

/**
 * The table of the running week, filled with bots (offline variant). Undefined when the player does not take
 * part. With a server, build the table from its entries with `rankLeague` instead.
 */
export function currentLeague(now = Date.now()): LeagueTable | undefined {
  const weekKey = isoWeekKey(toDayKey(now));
  const row = arenaLeagueRows.peek().find((r) => r.id === weekKey);
  if (!row || !arenaProfile.peek().leagueOptIn) return undefined;
  return localLeague({ weekKey, tier: row.tier as TierKey, myName: arenaProfile.peek().nickname, myReps: pushupsInWeek(appData.peek().sets, weekKey), nowMs: now });
}

/** Stores the final result the server reports for a week; it replaces the local table of that week. */
export async function saveLeagueServerResult(weekKey: string, tier: TierKey, result: LeagueServerResult): Promise<void> {
  const now = Date.now();
  await db.transaction('rw', db.arenaLeague, async () => {
    const current = await db.arenaLeague.get(weekKey);
    await db.arenaLeague.put({ id: weekKey, createdAt: current?.createdAt ?? now, tier: current?.tier ?? tier, server: result, updatedAt: now });
  });
  await refreshArena();
  touch();
}
