/**
 * Pure arena rules for the server: Elo, ranks, formats, plausibility, nicknames, weeks. No Cloudflare objects in
 * here, so `scripts/simulate-arena-server.mjs` can check the same code that runs on the server.
 * The numbers mirror `src/domain/arena/` in the app; the server never trusts a number the app computed.
 * Elo steps, the check of a reported series and the bot names are the app's own files, bundled as they are.
 */
import { BOT_NAMES } from '../src/domain/arena/bots.ts';
import { ELO_FLOOR, ELO_START, expectedScore, kFactor, nextRun, streakFactor } from '../src/domain/arena/elo.ts';
import { PLAUSIBILITY, checkRun } from '../src/domain/arena/plausibility.ts';

export const START_ELO = ELO_START;
export const MIN_ELO = ELO_FLOOR;

// Same numbers as FORMAT_RULES in src/domain/arena/formats.ts.
export const FORMATS = {
  sprint: { limitMs: 60_000, bravoCap: 4 },
  // Out after 6 s without a repetition (10 s until the first one); the score at that moment counts.
  marathon: { limitMs: 600_000, idleMs: 6_000, startGraceMs: 10_000, scoreCap: 150, bravoCap: 6 },
  race: { limitMs: 240_000, target: 25, bravoCap: 3 },
};
export const isFormat = (value) => typeof value === 'string' && Object.hasOwn(FORMATS, value);

export { kFactor };
export const expected = expectedScore;
const outcomeOf = (score) => (score === 1 ? 'win' : score === 0 ? 'loss' : 'draw');
/** New Elo after one rated fight. `score` is 1, 0.5 or 0; `run` is the streak before it (see elo.ts). */
export function nextElo(mine, theirs, score, games, run = 0) {
  const k = kFactor(games) * streakFactor(games, run, outcomeOf(score));
  return Math.max(MIN_ELO, Math.round(mine + k * (score - expected(mine, theirs))));
}
export const runAfter = (run, score) => nextRun(run, outcomeOf(score));

const RANKS = [
  ['rost', 0],
  ['eisen', 800],
  ['bronze', 1000],
  ['silber', 1200],
  ['gold', 1400],
  ['platin', 1600],
  ['titan', 1850],
  ['legende', 2150],
];
export const RANK_IDS = RANKS.map(([id]) => id);
export function rankOf(elo) {
  let found = RANKS[0][0];
  for (const [id, from] of RANKS) if (elo >= from) found = id;
  return found;
}
/** Elo range [from, to) of a rank, for the weekly league query. */
export function rankRange(id) {
  const index = RANKS.findIndex(([rank]) => rank === id);
  if (index < 0) return undefined;
  return [RANKS[index][1], index + 1 < RANKS.length ? RANKS[index + 1][1] : 1_000_000];
}

// ---- Plausibility ----

/** Repetitions that may arrive in one burst after a network stall. */
export const BURST = 6;
export const MIN_REP_GAP_MS = PLAUSIBILITY.minGapMs;
export const BRAVO_EVERY_REPS = PLAUSIBILITY.bravoEveryReps;
export const BRAVO_EVERY_MS = PLAUSIBILITY.bravoMinGapMs;
/** A single message that claims this many new repetitions at once is a jump, not a stall. */
export const MAX_JUMP = 12;

/** Most repetitions anybody can have this long after the start: never faster than the shortest gap, and about 100 a minute over time. */
export function maxRepsAt(elapsedMs) {
  if (elapsedMs < 0) return 0;
  return Math.min(Math.floor(elapsedMs / MIN_REP_GAP_MS) + 1, 4 + Math.floor((elapsedMs * PLAUSIBILITY.maxPerMinute) / 62_500));
}

/**
 * Checks a full series of repetition times (ms since the start) that a phone reports after a bot fight: the
 * app's own check (plausibility.ts) plus what the format allows. Returns undefined when it is believable,
 * otherwise a short reason.
 */
export function checkSeries(format, repTimes, bravoTimes, durationMs) {
  const rules = FORMATS[format];
  if (!rules) return 'format';
  if (!Array.isArray(repTimes) || repTimes.length > 600 || !Array.isArray(bravoTimes) || bravoTimes.length > 20) return 'series';
  if (!Number.isFinite(durationMs) || durationMs < 0 || durationMs > rules.limitMs + PLAUSIBILITY.slackMs) return 'duration';
  const report = checkRun({ repTimes, reps: repTimes.length, bravoTimes, durationMs }, { ...PLAUSIBILITY, bravoCap: rules.bravoCap });
  if (!report.ok) return report.issues[0];
  if (rules.idleMs) {
    for (let i = 0; i < repTimes.length; i++) {
      const gap = i === 0 ? repTimes[0] - rules.startGraceMs + rules.idleMs : repTimes[i] - repTimes[i - 1];
      if (gap > rules.idleMs + PLAUSIBILITY.slackMs) return 'idle';
    }
  }
  // One more than the goal is possible: the last repetition can come with a Bravo.
  const top = rules.target ?? rules.scoreCap;
  if (top && repTimes.length + bravoTimes.length > top + 1) return 'target';
  return undefined;
}

// ---- Nicknames ----

export const NICK_MIN = 3;
export const NICK_MAX = 16;
export const NICK_CHANGE_MS = 24 * 3_600_000;

// Deliberately short: it catches the obvious, not everything. Compared after folding look-alike characters.
const BLOCKED = [
  'admin', 'moderator', 'support', 'system', 'stahlkoerper', 'stahlkorper', 'anthropic', 'offiziell', 'official',
  'arschloch', 'fotze', 'fick', 'hure', 'nutte', 'wichs', 'schlampe', 'spast', 'mongo', 'missgeburt', 'hurensohn', 'schwuchtel',
  'kanake', 'neger', 'nigg', 'nazi', 'hitler', 'siegheil', 'hakenkreuz', 'judensau',
  'fuck', 'shit', 'bitch', 'cunt', 'pussy', 'penis', 'vagina', 'porn', 'sex', 'slut', 'whore', 'fag', 'retard',
  'suizid', 'suicide', 'pedo', 'paedo',
];

const fold = (name) =>
  name
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/0/g, 'o')
    .replace(/[1!]/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/7/g, 't')
    .replace(/[^a-z]/g, '');

/** Key that makes names unique regardless of case. */
export const nickKey = (name) => name.toLowerCase();

const botNames = new Set(BOT_NAMES.map((name) => name.toLowerCase()));

/** Returns the cleaned name, or { error } with 'length' | 'chars' | 'blocked' | 'taken'. Same shape rules as nicknameIssue in the app. */
export function cleanNick(raw) {
  if (typeof raw !== 'string') return { error: 'chars' };
  const name = raw.normalize('NFC').trim().replace(/\s+/g, '_');
  const length = [...name].length;
  if (length < NICK_MIN || length > NICK_MAX) return { error: 'length' };
  if (!/^[\p{L}\p{N}._-]+$/u.test(name)) return { error: 'chars' };
  // Only digits could be a phone number.
  if (/^\d+$/.test(name)) return { error: 'chars' };
  const folded = fold(name);
  if (folded === 'bot' || BLOCKED.some((word) => folded.includes(word))) return { error: 'blocked' };
  // Nobody should pass for one of the computer opponents in the ranking.
  if (botNames.has(nickKey(name))) return { error: 'taken' };
  return { name };
}

// ---- Weeks (ISO week in German local time, so the league flips on Monday at midnight for the players) ----

const berlinDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' });
/** Local calendar day 'YYYY-MM-DD'. */
export const dayKey = (ms) => berlinDay.format(new Date(ms));

/** ISO week 'YYYY-Www' of a moment. */
export function weekKey(ms) {
  const [year, month, day] = dayKey(ms).split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  // Thursday of this week decides the year.
  date.setUTCDate(date.getUTCDate() + 4 - (date.getUTCDay() || 7));
  const first = Date.UTC(date.getUTCFullYear(), 0, 1);
  const week = Math.ceil(((date.getTime() - first) / 86_400_000 + 1) / 7);
  return `${date.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}
