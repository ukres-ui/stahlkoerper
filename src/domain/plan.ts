/**
 * Push-up plan engine (chapter 5). `nextSession` is a pure function: training history in,
 * next session out. All numbers are documented in docs/plan-engine.md.
 */
import type { DayKey, Equipment, PushKind, SetLog, WorkoutSession, WristPain } from './types';
import type { ExerciseId } from './exercises';
import { RECORD_PUSHUPS } from './exercises';
import { addDays, diffDays, weekStart } from './dates';
import { countedReps } from './stats';
import { sum } from './util';

export const PLAN = {
  testEveryDays: 14,
  deloadEveryWeek: 4,
  deloadFactor: 0.6,
  progressShare: 0.1,
  hardCap: 1.15,
  comebackAfterDays: 7,
  comebackFactor: 0.8,
  retestAfterDays: 21,
  resetFactor: 0.9,
  failShare: 0.8,
  extraRestSec: 15,
  maxSets: 8,
  microShare: 0.4,
  microPerDay: 4,
  taperDays: 14,
  /** A carried set above this share of the latest test is too heavy. */
  maxSetShare: 0.85,
} as const;

export type Phase = 0 | 1 | 2 | 3 | 4;

export function phaseFor(max: number): Phase {
  if (max < 8) return 0;
  if (max < 25) return 1;
  if (max < 50) return 2;
  if (max < 80) return 3;
  return 4;
}

export interface PushHistoryItem {
  day: DayKey;
  at: number;
  kind: PushKind;
  phase: number;
  targets: number[];
  /** Repetitions actually done per planned set. */
  done: number[];
  /** Like `done`, but only repetitions that count for records. */
  counted?: number[];
  restSec: number;
  variant: string;
  deload: boolean;
  rpe?: number;
}

export interface TestResult {
  day: DayKey;
  at: number;
  reps: number;
}

export interface PlanProfile {
  startMax: number;
  record: number;
  manualPhase?: number;
  wristPain: WristPain;
  equipment: readonly Equipment[];
}

export type PlanReason =
  | 'start'
  | 'testDue'
  | 'comeback'
  | 'comebackTest'
  | 'progressReps'
  | 'progressSet'
  | 'repeatHard'
  | 'repeatMiss'
  | 'repeat'
  | 'reset'
  | 'newMax'
  | 'deload'
  | 'taper';

export interface PushPlan {
  kind: PushKind;
  phase: Phase;
  variant: ExerciseId;
  /** Seconds for the downward movement, when the session asks for slow reps. */
  tempoDown?: number;
  targets: number[];
  rests: number[];
  restSec: number;
  deload: boolean;
  amrapLast: boolean;
  recordAttempt: boolean;
  total: number;
  max: number;
  reason: PlanReason;
  /** Push-ups were trained yesterday or today: a rest day would be better. */
  tooSoon: boolean;
  /** Joint pain was reported: no push training. */
  blocked?: 'joint';
  /** Suggest fists or push-up grips. */
  wristFriendly: boolean;
  capped: boolean;
  estMinutes: number;
}

/** Rebuilds the planner history from stored sessions and sets. */
export function pushHistory(sessions: WorkoutSession[], sets: SetLog[]): PushHistoryItem[] {
  const bySession = new Map<string, SetLog[]>();
  for (const s of sets) {
    if (!s.sessionId) continue;
    const list = bySession.get(s.sessionId);
    if (list) list.push(s);
    else bySession.set(s.sessionId, [s]);
  }
  return sessions
    .filter((w) => w.plan)
    .map((w) => {
      const plan = w.plan!;
      const own = bySession.get(w.id) ?? [];
      const done = plan.targets.map(() => 0);
      const counted = plan.targets.map(() => 0);
      for (const s of own) {
        if (s.planIndex !== undefined && s.planIndex < done.length) {
          // The plan accepts a corrected count; records and tests only what was really seen.
          done[s.planIndex] = (done[s.planIndex] ?? 0) + (s.reps ?? 0);
          counted[s.planIndex] = (counted[s.planIndex] ?? 0) + countedReps(s);
        }
      }
      return {
        day: w.day,
        at: w.startedAt,
        kind: plan.kind,
        phase: plan.phase,
        targets: plan.targets,
        done,
        counted,
        restSec: plan.restSec,
        variant: plan.variant,
        deload: plan.deload,
        rpe: w.rpe,
      };
    })
    .filter((h) => sum(h.done) > 0)
    .sort((a, b) => a.at - b.at);
}

/** Maximum tests: planned test sessions plus record attempts outside of a plan. */
export function testResults(history: PushHistoryItem[], sets: SetLog[]): TestResult[] {
  const fromPlan = history.filter((h) => h.kind === 'test').map((h) => ({ day: h.day, at: h.at, reps: Math.max(0, ...(h.counted ?? h.done)) }));
  const attempts = sets
    .filter((s) => s.isRecordAttempt && RECORD_PUSHUPS.has(s.exerciseId))
    .map((s) => ({ day: s.day, at: s.at, reps: countedReps(s) }));
  const byDay = new Map<DayKey, TestResult>();
  for (const t of [...fromPlan, ...attempts]) {
    const current = byDay.get(t.day);
    if (!current || t.reps > current.reps) byDay.set(t.day, t);
  }
  return [...byDay.values()].sort((a, b) => a.at - b.at);
}

/** The maximum used to size sets: latest test, raised by better sets since then. */
export function currentMax(tests: TestResult[], sets: SetLog[], profile: PlanProfile, today: DayKey): number {
  const last = tests[tests.length - 1];
  if (last && diffDays(last.day, today) <= 60) {
    let best = last.reps;
    for (const s of sets) {
      if (s.at > last.at && RECORD_PUSHUPS.has(s.exerciseId)) best = Math.max(best, countedReps(s));
    }
    return best;
  }
  return profile.record > 0 ? profile.record : profile.startMax;
}

const r = (v: number, min = 1) => Math.max(min, Math.round(v));
const even = (sets: number, reps: number) => Array.from({ length: sets }, () => reps);

/** Up and down ladder with five rungs, e.g. 2,4,6,8,10,8,6,4,2. */
export function ladder(peak: number): number[] {
  const top = Math.max(2, Math.round(peak));
  const steps = Math.min(5, top);
  const up = Array.from({ length: steps }, (_, i) => Math.max(1, Math.round((top * (i + 1)) / steps)));
  return [...up, ...up.slice(0, -1).reverse()];
}

interface Base {
  targets: number[];
  restSec: number;
  rests?: number[];
  variant: ExerciseId;
  tempoDown?: number;
  amrapLast: boolean;
}

function hardVariant(equipment: readonly Equipment[]): ExerciseId {
  return equipment.includes('chair') ? 'pushup_decline' : 'pushup_diamond';
}

/** Starting load for a phase and session type, derived from the maximum. */
export function baseSession(phase: Phase, kind: PushKind, max: number, equipment: readonly Equipment[]): Base {
  const m = Math.max(0, max);
  if (kind === 'test') {
    return { targets: [Math.max(1, m + 1)], restSec: 120, variant: 'pushup_std', amrapLast: true };
  }
  if (phase === 0) {
    const veryNew = m <= 1;
    const variant: ExerciseId = veryNew ? 'pushup_incline' : 'pushup_knee';
    const reps = veryNew ? 3 : r(m * 0.6, 3);
    if (kind === 'intensity') {
      return { targets: even(4, veryNew ? 3 : r(m * 0.5, 3)), restSec: 90, variant, tempoDown: 3, amrapLast: false };
    }
    if (kind === 'ladder') return { targets: ladder(veryNew ? 3 : r(m * 0.7, 3)), restSec: 60, variant, amrapLast: false };
    return { targets: even(5, reps), restSec: 90, variant, amrapLast: false };
  }
  if (phase === 1) {
    if (kind === 'intensity') return { targets: even(4, r(m * 0.45, 2)), restSec: 90, variant: 'pushup_std', tempoDown: 3, amrapLast: false };
    if (kind === 'ladder') return { targets: ladder(m * 0.55), restSec: 60, variant: 'pushup_std', amrapLast: false };
    return { targets: even(5, r(m * 0.6, 2)), restSec: 90, variant: 'pushup_std', amrapLast: true };
  }
  if (phase === 2) {
    if (kind === 'intensity') return { targets: even(4, r(m * 0.35, 4)), restSec: 75, variant: hardVariant(equipment), amrapLast: false };
    if (kind === 'ladder') return { targets: ladder(m * 0.5), restSec: 50, variant: 'pushup_std', amrapLast: false };
    return { targets: even(5, r(m * 0.55)), restSec: 60, variant: 'pushup_std', amrapLast: false };
  }
  if (phase === 3) {
    if (kind === 'intensity') return { targets: even(4, r(m * 0.4)), restSec: 90, variant: hardVariant(equipment), amrapLast: false };
    if (kind === 'ladder') return { targets: ladder(m * 0.45), restSec: 60, variant: 'pushup_std', amrapLast: false };
    const main = even(4, r(m * 0.58));
    // Cluster block: three sets of ten with only ten seconds between them.
    const targets = [...main, 10, 10, 10];
    const rests = [90, 90, 90, 90, 10, 10, 0];
    return { targets, rests, restSec: 90, variant: 'pushup_std', amrapLast: false };
  }
  if (kind === 'intensity') return { targets: even(3, r(m * 0.6)), restSec: 120, variant: 'pushup_std', amrapLast: false };
  if (kind === 'ladder') return { targets: ladder(m * 0.4), restSec: 60, variant: 'pushup_std', amrapLast: false };
  return { targets: even(4, r(m * 0.55)), restSec: 90, variant: 'pushup_std', amrapLast: false };
}

const scale = (targets: number[], factor: number) => targets.map((t) => Math.max(1, Math.floor(t * factor)));

const isSuccess = (h: PushHistoryItem) => h.targets.every((t, i) => (h.done[i] ?? 0) >= t);
const isMiss = (h: PushHistoryItem) => h.targets.some((t, i) => (h.done[i] ?? 0) < t * PLAN.failShare);

export type Outlook = 'progress' | 'repeatHard' | 'repeatMiss' | 'repeat' | 'reset' | 'newMax' | 'deload';

/**
 * What the planner will do with the next session of the same kind after `item`. Uses the same rules as
 * `nextSession`, so the summary screen can tell the truth about what a result changes.
 */
export function outlook(history: PushHistoryItem[], item: PushHistoryItem): Outlook {
  if (item.kind === 'test') return 'newMax';
  if (item.deload) return 'deload';
  if (isMiss(item)) {
    const sameKind = history.filter((h) => h.kind === item.kind && !h.deload && h.at <= item.at);
    const before = sameKind[sameKind.length - 2];
    return before && isMiss(before) ? 'reset' : 'repeatMiss';
  }
  if (isSuccess(item)) return (item.rpe ?? 7) <= 8 ? 'progress' : 'repeatHard';
  return 'repeat';
}

/** Spreads `total` over `count` sets as evenly as possible, larger sets first. */
export function spread(total: number, count: number): number[] {
  const base = Math.floor(total / count);
  const rest = total - base * count;
  return Array.from({ length: count }, (_, i) => Math.max(1, base + (i < rest ? 1 : 0)));
}

function addReps(targets: number[]): number[] {
  const budget = Math.max(1, Math.floor(sum(targets) * PLAN.progressShare));
  const next = [...targets];
  let added = 0;
  for (let pass = 0; pass < 2 && added < budget; pass++) {
    for (let i = 0; i < next.length && added < budget; i++) {
      next[i] = next[i]! + 1;
      added++;
    }
  }
  return next;
}

function nextKind(history: PushHistoryItem[]): PushKind {
  const last = [...history].reverse().find((h) => h.kind !== 'test');
  if (!last) return 'volume';
  return last.kind === 'volume' ? 'intensity' : last.kind === 'intensity' ? 'ladder' : 'volume';
}

/** Number of calendar weeks with push training including the current one. */
export function trainingWeek(history: PushHistoryItem[], today: DayKey): number {
  const weeks = new Set(history.map((h) => weekStart(h.day)));
  weeks.add(weekStart(today));
  return weeks.size;
}

export const isDeloadWeek = (history: PushHistoryItem[], today: DayKey) => trainingWeek(history, today) % PLAN.deloadEveryWeek === 0;

function weeklyCap(history: PushHistoryItem[], today: DayKey, planned: number[]): { targets: number[]; capped: boolean } {
  const thisWeek = weekStart(today);
  const weeks = new Map<DayKey, { volume: number; sessions: number }>();
  for (const h of history) {
    if (h.deload || h.kind === 'test') continue;
    const key = weekStart(h.day);
    const w = weeks.get(key) ?? { volume: 0, sessions: 0 };
    w.volume += sum(h.done);
    w.sessions++;
    weeks.set(key, w);
  }
  const previous = [...weeks.entries()]
    .filter(([key, w]) => key < thisWeek && key >= addDays(thisWeek, -28) && w.sessions >= 2)
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .slice(0, 2)
    .map(([, w]) => w.volume);
  if (!previous.length) return { targets: planned, capped: false };
  const cap = Math.max(...previous) * PLAN.hardCap;
  const already = weeks.get(thisWeek)?.volume ?? 0;
  const total = sum(planned);
  if (already + total <= cap) return { targets: planned, capped: false };
  const factor = Math.max(0.6, (cap - already) / total);
  return { targets: scale(planned, Math.min(1, factor)), capped: true };
}

export interface PlanInput {
  history: PushHistoryItem[];
  tests: TestResult[];
  /** Maximum from `currentMax`. */
  max: number;
}

export function nextSession(input: PlanInput, profile: PlanProfile, today: DayKey): PushPlan {
  const { history, tests, max } = input;
  const phase = (profile.manualPhase ?? phaseFor(max)) as Phase;
  const last = history[history.length - 1];
  const lastTest = tests[tests.length - 1];
  const gap = last ? diffDays(last.day, today) : undefined;
  const firstDay = history[0]?.day;

  let reason: PlanReason = 'start';
  let kind: PushKind = nextKind(history);

  const neverTested = !lastTest && max <= 0 && profile.startMax <= 0;
  const testDue = lastTest
    ? diffDays(lastTest.day, today) >= PLAN.testEveryDays
    : !!firstDay && diffDays(firstDay, today) >= PLAN.testEveryDays;

  if (neverTested) {
    kind = 'test';
    reason = 'testDue';
  } else if (gap !== undefined && gap > PLAN.retestAfterDays) {
    kind = 'test';
    reason = 'comebackTest';
  } else if (testDue) {
    kind = 'test';
    reason = 'testDue';
  }

  const deload = kind !== 'test' && isDeloadWeek(history, today);
  const base = baseSession(phase, kind, max, profile.equipment);
  let { targets, restSec, rests } = base;

  if (kind !== 'test') {
    const sameKind = history.filter((h) => h.kind === kind && !h.deload);
    const prev = sameKind[sameKind.length - 1];
    const testSincePrev = !!(prev && lastTest && lastTest.at > prev.at);
    const phaseChanged = !!prev && (prev.phase !== phase || prev.variant !== base.variant);
    // Weaker than what the previous session was built on. Easier variants are not compared with push-up tests.
    const weakerTest = () => {
      const before = [...tests].reverse().find((t) => prev && t.at <= prev.at)?.reps ?? profile.startMax;
      return RECORD_PUSHUPS.has(base.variant) && !!lastTest && lastTest.reps < before;
    };

    if (prev && !phaseChanged) {
      const successes = sameKind.filter(isSuccess).length;
      let carried = [...prev.targets];
      let carriedRest = prev.restSec;
      if (gap !== undefined && gap > PLAN.comebackAfterDays) {
        carried = scale(prev.targets, PLAN.comebackFactor);
        reason = 'comeback';
      } else if (isMiss(prev)) {
        const before = sameKind[sameKind.length - 2];
        if (before && isMiss(before)) {
          const good = [...sameKind].reverse().find(isSuccess) ?? prev;
          carried = scale(good.targets, PLAN.resetFactor);
          reason = 'reset';
        } else {
          carriedRest = prev.restSec + PLAN.extraRestSec;
          reason = 'repeatMiss';
        }
      } else if (isSuccess(prev) && (prev.rpe ?? 7) <= 8) {
        const useExtraSet = kind !== 'ladder' && successes % 2 === 0 && prev.targets.length < PLAN.maxSets && prev.targets.length >= 3;
        if (useExtraSet && phase !== 3) {
          const total = Math.floor(sum(prev.targets) * (1 + PLAN.progressShare));
          carried = spread(total, prev.targets.length + 1);
          reason = 'progressSet';
        } else {
          carried = addReps(prev.targets);
          reason = 'progressReps';
        }
      } else if (isSuccess(prev)) {
        reason = 'repeatHard';
      } else {
        reason = 'repeat';
      }
      // A clearly higher test result lifts the load, but never by more than the hard cap.
      if (testSincePrev && sum(base.targets) > sum(carried)) {
        const limit = Math.floor(sum(prev.targets) * PLAN.hardCap);
        // Scaling keeps ladders and cluster blocks in shape.
        carried = sum(base.targets) <= limit ? base.targets : scale(carried, limit / sum(carried));
        reason = 'newMax';
      } else if (testSincePrev && weakerTest() && Math.max(...carried) > lastTest!.reps * PLAN.maxSetShare) {
        // A weaker test: the old sets would now be close to or above the maximum.
        carried = base.targets;
        reason = 'newMax';
      }
      targets = carried;
      const extraRest = Math.max(0, carriedRest - base.restSec);
      restSec = carriedRest;
      rests = rests && rests.length === targets.length ? rests.map((x) => (x >= 60 ? x + extraRest : x)) : undefined;
    } else if (prev) {
      reason = 'newMax';
    }

    // Phase 4 always tapers from the load of the current maximum, never from an already tapered day.
    if (phase === 4) {
      reason = 'taper';
      const days = lastTest ? diffDays(lastTest.day, today) : 0;
      targets = lastTest ? scale(base.targets, days < PLAN.taperDays / 2 ? 0.8 : 0.6) : base.targets;
      restSec = base.restSec;
      rests = base.rests;
    }
  }

  let amrapLast = base.amrapLast;
  let capped = false;
  if (deload) {
    targets = scale(targets, PLAN.deloadFactor);
    amrapLast = false;
    reason = 'deload';
  } else if (kind !== 'test') {
    const result = weeklyCap(history, today, targets);
    targets = result.targets;
    capped = result.capped;
  }

  const fullRests = targets.map((_, i) => (i === targets.length - 1 ? 0 : (rests?.[i] ?? restSec)));
  const workSeconds = sum(targets) * (base.tempoDown ? 5 : 2.5);
  const estMinutes = Math.max(5, Math.round((workSeconds + sum(fullRests)) / 60) + 4);

  return {
    kind,
    phase,
    variant: base.variant,
    tempoDown: base.tempoDown,
    targets,
    rests: fullRests,
    restSec,
    deload,
    amrapLast,
    recordAttempt: kind === 'test',
    total: sum(targets),
    max,
    reason,
    tooSoon: gap !== undefined && gap < 2,
    blocked: profile.wristPain === 'joint' ? 'joint' : undefined,
    wristFriendly: profile.wristPain === 'mild',
    capped,
    estMinutes,
  };
}

/** Reps of one "grease the groove" set. */
export const microSetReps = (max: number) => Math.max(1, Math.round(max * PLAN.microShare));
