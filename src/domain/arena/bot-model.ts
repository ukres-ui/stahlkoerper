/**
 * How a bot performs. From Elo, the small traits of the bot, the format and a seeded random source comes a whole
 * series of repetition times, made before the duel starts. The bot therefore never reacts to the player: there is
 * no rubber band, only a tiny final push that is part of the series itself.
 *
 * Calibration (checked by scripts/simulate-duel.ts): Elo 1000 is a decent beginner (sprint about 22 to 28,
 * race to 25 in about 70 to 90 s, marathon about 20 to 30), Elo 600 is weak (sprint 8 to 14), 1800 strong
 * (around 50), 2600 world class (70 and more), all still humanly possible.
 */
import { clamp, hashString, seededRandom } from '../util';
import type { Bot } from './bots';
import { FORMAT_RULES, duelRep, duelTick, type DuelState, type FormatRules, type SideIndex } from './formats';
import type { MatchFormat } from './types';

export interface BotRep {
  /** Milliseconds since the start signal. */
  tMs: number;
  /** A very clean repetition that earns the extra. */
  bravo: boolean;
}

export interface BotRun {
  botId: string;
  format: MatchFormat;
  seed: number;
  /** Daily form of this run, 1 is average. */
  form: number;
  reps: readonly BotRep[];
}

type Anchors = readonly (readonly [elo: number, value: number])[];

/** Repetitions in a 60 s sprint. */
const SPRINT: Anchors = [[300, 3], [600, 10.5], [1000, 23.5], [1400, 36], [1800, 48.5], [2200, 60.5], [2600, 72.5], [3000, 80]];
/** Repetitions until elimination in a marathon. */
const MARATHON: Anchors = [[300, 3], [600, 9], [1000, 23.5], [1400, 39], [1800, 57], [2200, 79], [2600, 103], [3000, 120]];
/** Seconds for the 25th repetition in a race. */
const RACE: Anchors = [[300, 420], [600, 225], [800, 140], [1000, 86], [1400, 48], [1800, 30], [2200, 22.5], [2600, 18], [3000, 16.5]];
/** Seconds per repetition while moving, before fatigue. */
const WORK: Anchors = [[300, 2.0], [600, 1.7], [1000, 1.35], [1400, 1.12], [1800, 0.95], [2200, 0.82], [2600, 0.72], [3000, 0.68]];

/** Nobody does clean push-ups faster than this, whatever the rating. */
const MIN_GAP_MS = 560;
/** More real repetitions in a minute than this does not look human, however good the day of the strongest bot. */
const MAX_SPRINT_REPS = 84;

function interpolate(anchors: Anchors, elo: number, log = false): number {
  const first = anchors[0]!;
  const last = anchors[anchors.length - 1]!;
  if (elo <= first[0]) return first[1];
  if (elo >= last[0]) return last[1];
  for (let i = 1; i < anchors.length; i++) {
    const [x1, y1] = anchors[i]!;
    if (elo > x1) continue;
    const [x0, y0] = anchors[i - 1]!;
    const f = (elo - x0) / (x1 - x0);
    return log ? Math.exp(Math.log(y0) + (Math.log(y1) - Math.log(y0)) * f) : y0 + (y1 - y0) * f;
  }
  return last[1];
}

/** Typical results of a rating without form and traits, for previews ("schafft im Sprint etwa 25"). */
export const typicalSprint = (elo: number) => interpolate(SPRINT, elo);
export const typicalMarathon = (elo: number) => interpolate(MARATHON, elo);
export const typicalRaceSeconds = (elo: number) => interpolate(RACE, elo, true);

/** Seed of one duel: the same bot is a little different every time. */
export const botSeed = (botId: string, matchKey: string | number) => hashString(`${botId}|${matchKey}`);

type Performer = Pick<Bot, 'id' | 'elo' | 'traits'>;

interface Shape {
  /** Seconds before each repetition (the first one includes the reaction time). */
  intervals: number[];
}

/**
 * `count` repetitions that end at `endSec`: work intervals that grow with fatigue, and whatever time is left over
 * becomes breathers. Weak bots therefore work in short bursts with long pauses, strong ones go through.
 */
function burstShape(count: number, endSec: number, p: Performer, rnd: () => number, gauss: () => number): Shape {
  const base = interpolate(WORK, p.elo);
  const fade = clamp(0.95 - ((p.elo - 600) / 2000) * 0.55 + 0.25 * p.traits.pace, 0.15, 1.4);
  const work: number[] = [];
  for (let i = 0; i < count; i++) {
    const tired = count > 1 ? (i / (count - 1)) ** 1.6 : 0;
    // The last few go a touch quicker: the only "final push" there is.
    const push = count >= 8 && i >= count - 3 ? 0.95 : 1;
    work.push(base * (1 + fade * tired) * Math.max(0.6, 1 + 0.07 * gauss()) * push);
  }
  work[0]! += 0.25 + rnd() * 0.5;
  const total = work.reduce((a, b) => a + b, 0);
  if (total >= endSec) return { intervals: work.map((w) => (w * endSec) / total) };

  const spare = endSec - total;
  if (spare < 1.2 || count < 3) return { intervals: work.map((w) => w + spare / count) };
  // The more time is left over, the longer the single breather: a beginner rests long, not often.
  const typical = (2.5 + 3.5 * p.traits.pauses) * (1 + (spare / endSec) * 2);
  const pauses = clamp(Math.round(spare / typical), 1, Math.max(1, Math.floor(count / 2)));
  const slots = new Set<number>();
  for (let guard = 0; slots.size < pauses && guard < 200; guard++) slots.add(2 + Math.floor((count - 2) * rnd() ** 0.75));
  const places = [...slots].sort((a, b) => a - b);
  const sizes = places.map((_, k) => (0.6 + rnd()) * (1 + (0.5 * k) / places.length));
  const sum = sizes.reduce((a, b) => a + b, 0);
  places.forEach((at, k) => (work[at]! += (spare * sizes[k]!) / sum));
  return { intervals: work };
}

/** A marathon: steady pace that gets heavier, with breathers that always stay under the allowed pause. */
function marathonShape(count: number, p: Performer, rules: FormatRules, rnd: () => number, gauss: () => number): Shape {
  const base = interpolate(WORK, p.elo) * 1.3;
  const fade = clamp(1.5 - ((p.elo - 600) / 2000) * 0.5 + 0.25 * p.traits.pace, 0.6, 2.2);
  const longest = ((rules.maxPauseMs ?? 6000) - 600) / 1000;
  const intervals: number[] = [];
  for (let i = 0; i < count; i++) {
    const done = count > 1 ? i / (count - 1) : 0;
    let gap = base * (1 + fade * done ** 2.2) * Math.max(0.6, 1 + 0.08 * gauss());
    if (done > 0.6 && rnd() < 0.12 + 0.25 * p.traits.pauses) gap += 1.2 + rnd() * 1.6;
    intervals.push(Math.min(longest, gap));
  }
  if (intervals.length) intervals[0] = Math.min(longest, intervals[0]! + 0.25 + rnd() * 0.5);
  return { intervals };
}

/** The whole performance of one bot in one duel. Same arguments, same series. */
export function generateBotRun(bot: Performer, format: MatchFormat, seed: number, rules: FormatRules = FORMAT_RULES[format]): BotRun {
  const rnd = seededRandom((seed ^ hashString(`${bot.id}:${format}`)) >>> 0);
  const gauss = () => {
    const u = Math.max(1e-9, rnd());
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd());
  };
  const form = clamp(1 + gauss() * bot.traits.variance, 0.8, 1.2);
  // A few percent between "lasts long" and "quick over a short distance".
  const quick = 1 - 0.03 * bot.traits.stamina;
  const lasting = 1 + 0.05 * bot.traits.stamina;

  let shape: Shape;
  if (format === 'sprint') {
    const endSec = rules.timeLimitMs / 1000 - (0.3 + rnd() * 2.2);
    const count = clamp(Math.round(interpolate(SPRINT, bot.elo) * form * quick), 1, Math.min(MAX_SPRINT_REPS, Math.floor((endSec * 1000) / (MIN_GAP_MS + 60))));
    shape = burstShape(count, endSec, bot, rnd, gauss);
  } else if (format === 'race') {
    const target = rules.target ?? 25;
    const endSec = Math.max((target * (MIN_GAP_MS + 60)) / 1000, interpolate(RACE, bot.elo, true) / (form * quick));
    shape = burstShape(target, endSec, bot, rnd, gauss);
  } else {
    const count = clamp(Math.round(interpolate(MARATHON, bot.elo) * form * lasting), 1, rules.scoreCap ?? 150);
    shape = marathonShape(count, bot, rules, rnd, gauss);
  }

  const eloShare = clamp((bot.elo - 600) / 2000, 0, 1);
  const chance = 0.04 + 0.12 * bot.traits.clean + 0.06 * eloShare;
  const reps: BotRep[] = [];
  let t = 0;
  let bonuses = 0;
  let lastBonusRep = -Infinity;
  let lastBonusAt = -Infinity;
  shape.intervals.forEach((seconds, i) => {
    t = Math.max(t + MIN_GAP_MS, Math.round(t + seconds * 1000));
    // Same spacing as the Bravo rule for people; clean repetitions get rarer when tired.
    const allowed = bonuses < rules.bravoCap && i + 1 >= 5 && i - lastBonusRep >= 5 && t - lastBonusAt >= 8000;
    const bravo = allowed && rnd() < chance * (1 - (0.4 * i) / shape.intervals.length);
    if (bravo) {
      bonuses++;
      lastBonusRep = i;
      lastBonusAt = t;
    }
    reps.push({ tMs: t, bravo });
  });
  return { botId: bot.id, format, seed, form, reps };
}

export interface BotStanding {
  reps: number;
  bravo: number;
  score: number;
}

/** What the bot has at time `tMs`, for the live bar. (The duel state from formats.ts is the judge, this is a preview.) */
export function botStandingAt(run: BotRun, tMs: number): BotStanding {
  let reps = 0;
  let bravo = 0;
  for (const rep of run.reps) {
    if (rep.tMs > tMs) break;
    reps++;
    if (rep.bravo) bravo++;
  }
  return { reps, bravo, score: reps + bravo };
}

/** Repetitions of the bot in the time span (fromMs, toMs]. */
export const botRepsBetween = (run: BotRun, fromMs: number, toMs: number): BotRep[] => run.reps.filter((r) => r.tMs > fromMs && r.tMs <= toMs);

/**
 * Lets the bot "count along": feeds its repetitions of the span (fromMs, toMs] into the duel and moves the clock.
 * Call it every frame or tick with the last and the current time, after the own repetitions of that span.
 */
export function feedBot(state: DuelState, side: SideIndex, run: BotRun, fromMs: number, toMs: number): DuelState {
  let next = state;
  for (const rep of botRepsBetween(run, fromMs, toMs)) next = duelRep(next, side, rep.tMs, rep.bravo);
  return duelTick(next, toMs);
}

/** Plays two prepared series against each other to the end (simulation, previews). Side 0 is `a`. */
export function resolveRuns(state: DuelState, a: BotRun, b: BotRun): DuelState {
  const events = [...a.reps.map((r) => ({ ...r, side: 0 as SideIndex })), ...b.reps.map((r) => ({ ...r, side: 1 as SideIndex }))].sort(
    (x, y) => x.tMs - y.tMs,
  );
  let next = state;
  for (const e of events) {
    next = duelRep(next, e.side, e.tMs, e.bravo);
    if (next.end) return next;
  }
  // Nobody moves any more: let the clock run out.
  return duelTick(next, next.rules.timeLimitMs);
}
