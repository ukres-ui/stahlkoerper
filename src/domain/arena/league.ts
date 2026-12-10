/**
 * The weekly league: inside the own rank tier, whoever did the most push-ups from Monday to Sunday wins.
 *
 * Offline the league is filled with the bots of the own tier. What a bot has collected at any moment of the week
 * follows from the week key and the bot alone, so the table is the same on every device and after every restart.
 * Online the server delivers real players; then `rankLeague` only sorts what it sent, without any bots.
 */
import type { DayKey, SetLog } from '../types';
import { addDays, toDayKey, weekStart } from '../dates';
import { ALL_PUSHUPS } from '../exercises';
import { countedReps } from '../stats';
import { clamp, hashString, seededRandom } from '../util';
import { BOTS, type Bot } from './bots';
import { TIERS, tierForElo, type TierKey } from './ranks';
import type { LeagueServerResult } from './types';

const DAY_MS = 86_400_000;
const utcOf = (day: DayKey) => {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, d);
};
const localMidnight = (day: DayKey) => {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d).getTime();
};

/** ISO week of a day, e.g. `2026-W50`. Weeks run from Monday to Sunday. */
export function isoWeekKey(day: DayKey): string {
  const monday = weekStart(day);
  // The Thursday of a week decides which year the week belongs to.
  const year = Number(addDays(monday, 3).slice(0, 4));
  const firstMonday = weekStart(`${year}-01-04`);
  const week = Math.round((utcOf(monday) - utcOf(firstMonday)) / (7 * DAY_MS)) + 1;
  return `${year}-W${String(week).padStart(2, '0')}`;
}

export const weekKeyAt = (timestamp: number) => isoWeekKey(toDayKey(timestamp));

/** Monday and Sunday of a week key. */
export function weekDays(weekKey: string): { start: DayKey; end: DayKey } {
  const [year, week] = weekKey.split('-W').map(Number) as [number, number];
  const start = addDays(weekStart(`${year}-01-04`), (week - 1) * 7);
  return { start, end: addDays(start, 6) };
}

export const previousWeekKey = (weekKey: string) => isoWeekKey(addDays(weekDays(weekKey).start, -7));

/** Start and end of a week as timestamps (local time). */
export function weekSpan(weekKey: string): { startMs: number; endMs: number } {
  const { start, end } = weekDays(weekKey);
  return { startMs: localMidnight(start), endMs: localMidnight(addDays(end, 1)) };
}

/** 0..1: how much of the week is over. */
export function weekProgress(weekKey: string, nowMs: number): number {
  const { startMs, endMs } = weekSpan(weekKey);
  return clamp((nowMs - startMs) / (endMs - startMs), 0, 1);
}

/** Own push-ups of a week: every counted push-up set, from training and from the arena alike. */
export function pushupsInWeek(sets: readonly SetLog[], weekKey: string): number {
  const { start, end } = weekDays(weekKey);
  let total = 0;
  for (const s of sets) if (s.day >= start && s.day <= end && ALL_PUSHUPS.has(s.exerciseId)) total += countedReps(s);
  return total;
}

/** Push-ups a player of this rating typically collects in a week. */
export const typicalWeek = (elo: number) => 220 * 10 ** ((elo - 1000) / 1670);

interface BotWeek {
  total: number;
  /** Share of the total per weekday, zero on rest days. */
  days: number[];
  /** When on a day the training happens, as shares of the day. */
  from: number[];
  length: number[];
}

function botWeek(bot: Bot, weekKey: string): BotWeek {
  const rnd = seededRandom(hashString(`league|${weekKey}|${bot.id}`));
  const gauss = Math.sqrt(-2 * Math.log(Math.max(1e-9, rnd()))) * Math.cos(2 * Math.PI * rnd());
  // A week can be clearly better or worse than usual: holidays, a cold, a good run.
  const total = Math.max(0, Math.round(typicalWeek(bot.elo) * clamp(1 + gauss * 0.22, 0.45, 1.6)));
  const restChance = 0.2 + 0.25 * bot.traits.pauses;
  let days = Array.from({ length: 7 }, () => (rnd() < restChance ? 0 : 0.5 + rnd()));
  if (days.filter((d) => d > 0).length < 2) days = days.map((d, i) => (i === 1 || i === 4 ? 1 : d));
  const sum = days.reduce((a, b) => a + b, 0);
  return {
    total,
    days: days.map((d) => d / sum),
    from: days.map(() => 0.28 + rnd() * 0.5),
    length: days.map(() => 0.02 + rnd() * 0.08),
  };
}

/** Push-ups of a bot after `progress` (0..1) of the week. Grows only, and reaches the week total at 1. */
export function botWeekReps(bot: Bot, weekKey: string, progress: number): number {
  const week = botWeek(bot, weekKey);
  const position = clamp(progress, 0, 1) * 7;
  let share = 0;
  for (let day = 0; day < 7; day++) {
    const inDay = clamp(position - day, 0, 1);
    const done = clamp((inDay - week.from[day]!) / week.length[day]!, 0, 1);
    share += week.days[day]! * done;
  }
  return Math.floor(week.total * share + 1e-6);
}

/** Bots besides the player in a local league. */
export const LEAGUE_BOTS = 11;

/** The bots of a league: everyone of the tier, filled up with the nearest ones by rating. */
export function leagueBots(tier: TierKey): Bot[] {
  const t = TIERS.find((x) => x.key === tier) ?? TIERS[0]!;
  const middle = t.to === undefined ? t.from + 200 : (t.from + t.to) / 2;
  const inside = BOTS.filter((b) => tierForElo(b.elo).key === t.key);
  const others = BOTS.filter((b) => !inside.includes(b)).sort((a, b) => Math.abs(a.elo - middle) - Math.abs(b.elo - middle));
  return [...inside, ...others].slice(0, Math.max(LEAGUE_BOTS, 0)).sort((a, b) => a.elo - b.elo);
}

export interface LeagueEntry {
  id: string;
  name: string;
  reps: number;
  /** 1 is the top. */
  place: number;
  isBot: boolean;
  me: boolean;
}

export interface LeagueTable {
  weekKey: string;
  tier: TierKey;
  entries: LeagueEntry[];
  me?: LeagueEntry;
  size: number;
  /** The week is over: places are final. */
  final: boolean;
  /** Time until the week ends, 0 when it is over. */
  endsInMs: number;
  /** Funken for the own place as it stands (paid when the week is over). */
  funken: number;
  source: 'local' | 'server';
}

/** Funken by place: the podium pays well, the upper half a little, taking part with at least one push-up pays 8. */
export function leagueReward(place: number, size: number, reps: number): number {
  if (reps <= 0 || place < 1) return 0;
  if (place === 1) return 120;
  if (place === 2) return 80;
  if (place === 3) return 60;
  return place <= Math.ceil(size / 2) ? 25 : 8;
}

type Raw = Omit<LeagueEntry, 'place'>;

function place(rows: Raw[]): LeagueEntry[] {
  // Equal counts: the player in front (nobody loses a place to a tie), then by id so the order is stable.
  return [...rows]
    .sort((a, b) => b.reps - a.reps || Number(b.me) - Number(a.me) || (a.id < b.id ? -1 : 1))
    .map((row, i) => ({ ...row, place: i + 1 }));
}

function table(weekKey: string, tier: TierKey, rows: Raw[], nowMs: number, source: 'local' | 'server'): LeagueTable {
  const entries = place(rows);
  const me = entries.find((e) => e.me);
  const { endMs } = weekSpan(weekKey);
  return {
    weekKey,
    tier,
    entries,
    me,
    size: entries.length,
    final: nowMs >= endMs,
    endsInMs: Math.max(0, endMs - nowMs),
    funken: me ? leagueReward(me.place, entries.length, me.reps) : 0,
    source,
  };
}

export interface LocalLeagueInput {
  weekKey: string;
  tier: TierKey;
  /** Own nickname and push-ups of the week. */
  myName: string;
  myReps: number;
  nowMs: number;
}

/** The offline league: the player among the bots of the tier, as it stands at `nowMs`. */
export function localLeague(input: LocalLeagueInput): LeagueTable {
  const progress = weekProgress(input.weekKey, input.nowMs);
  const rows: Raw[] = leagueBots(input.tier).map((bot) => ({ id: bot.id, name: bot.name, reps: botWeekReps(bot, input.weekKey, progress), isBot: true, me: false }));
  rows.push({ id: 'me', name: input.myName, reps: input.myReps, isBot: false, me: true });
  return table(input.weekKey, input.tier, rows, input.nowMs, 'local');
}

export interface ServerLeagueEntry {
  /** Public player id from the server. */
  id: string;
  name: string;
  reps: number;
}

/** The online league: only what the server sent, real players, no bots. */
export function rankLeague(weekKey: string, tier: TierKey, entries: readonly ServerLeagueEntry[], myId: string, nowMs: number): LeagueTable {
  return table(weekKey, tier, entries.map((e) => ({ id: e.id, name: e.name, reps: e.reps, isBot: false, me: e.id === myId })), nowMs, 'server');
}

export interface WeekResult {
  weekKey: string;
  tier: TierKey;
  place: number;
  size: number;
  reps: number;
  funken: number;
  source: 'local' | 'server';
}

/** Final result of a finished week: what the server reported, otherwise the local table at the end of the week. */
export function weekResult(weekKey: string, tier: TierKey, myReps: number, server?: LeagueServerResult): WeekResult {
  if (server) return { weekKey, tier, place: server.place, size: server.size, reps: server.reps, funken: server.funken, source: 'server' };
  const final = localLeague({ weekKey, tier, myName: '', myReps, nowMs: weekSpan(weekKey).endMs });
  return { weekKey, tier, place: final.me?.place ?? final.size, size: final.size, reps: myReps, funken: final.funken, source: 'local' };
}
