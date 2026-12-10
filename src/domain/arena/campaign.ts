/**
 * A fight of the campaign as a state machine, and the progress through the stages.
 *
 * One repetition is one point of damage. Phases change when the life bar falls to their share; each new phase
 * starts with a granted break (clock stopped, nothing strikes). Inside a phase a pause longer than the grace is
 * punished: the enemy strikes (one heart) or heals. Lost: no hearts left, or the fight clock runs out.
 *
 * Pure and immutable. Times are milliseconds since the fight started (wall clock); feed them in order.
 */
import type { Row } from '../types';
import { CAMPAIGN, stageById, type Encounter, type Phase, type Stage } from './bosses';
import type { CampaignRow } from './types';

export type FightStatus = 'fighting' | 'rest' | 'won' | 'lost';

export type FightEvent =
  | { type: 'hit'; damage: number; clean: boolean; hp: number }
  | { type: 'strike'; hearts: number }
  | { type: 'heal'; amount: number; hp: number }
  | { type: 'phase'; index: number; phase: Phase; restMs: number }
  | { type: 'restEnd' }
  | { type: 'won' }
  | { type: 'lost'; by: 'hearts' | 'time' };

export interface FightState {
  encounter: Encounter;
  status: FightStatus;
  hp: number;
  hearts: number;
  /** Index of the running phase. Phases never go back, even when the enemy heals. */
  phase: number;
  /** Last wall-clock time the state knows. */
  nowMs: number;
  /** Fight clock: wall clock without the granted breaks. */
  clockMs: number;
  /** Rest of the running break. */
  restLeftMs: number;
  /** Fight time since the last repetition (or since the phase started). */
  idleMs: number;
  /** Punishments already given in the running pause. */
  strikesInPause: number;
  healsInPause: number;
  reps: number;
  cleanReps: number;
  heartsLost: number;
  healed: number;
  lostBy?: 'hearts' | 'time';
}

export interface FightStep {
  state: FightState;
  events: FightEvent[];
}

export function startFight(encounter: Encounter): FightState {
  return {
    encounter,
    status: 'fighting',
    hp: encounter.hp,
    hearts: encounter.hearts,
    phase: 0,
    nowMs: 0,
    clockMs: 0,
    restLeftMs: 0,
    idleMs: 0,
    strikesInPause: 0,
    healsInPause: 0,
    reps: 0,
    cleanReps: 0,
    heartsLost: 0,
    healed: 0,
  };
}

export const currentPhase = (state: FightState): Phase => state.encounter.phases[state.phase]!;
export const fightOver = (state: FightState) => state.status === 'won' || state.status === 'lost';

/** Time until the next strike or heal if the pause goes on; undefined when the phase punishes nothing. */
export function nextPunishInMs(state: FightState): { kind: 'strike' | 'heal'; inMs: number } | undefined {
  if (state.status !== 'fighting') return undefined;
  const p = currentPhase(state);
  const strike = p.strikeEveryMs ? p.graceMs + state.strikesInPause * p.strikeEveryMs - state.idleMs : Infinity;
  // A full life bar has nothing to heal.
  const heal = p.healEveryMs && state.hp < state.encounter.hp ? p.graceMs + state.healsInPause * p.healEveryMs - state.idleMs : Infinity;
  if (strike === Infinity && heal === Infinity) return undefined;
  return strike <= heal ? { kind: 'strike', inMs: Math.max(0, strike) } : { kind: 'heal', inMs: Math.max(0, heal) };
}

export const fightTimeLeftMs = (state: FightState) => Math.max(0, state.encounter.timeLimitMs - state.clockMs);

/** Moves the clock to `tMs`: breaks run down, pauses are punished, the time limit ends the fight. */
export function fightTick(state: FightState, tMs: number): FightStep {
  const events: FightEvent[] = [];
  if (fightOver(state) || tMs <= state.nowMs) return { state, events };
  const s: FightState = { ...state };
  let left = tMs - s.nowMs;
  s.nowMs = tMs;

  // Bounded loop: every round either ends, or moves the clock to the next thing that happens.
  for (let guard = 0; left > 0 && guard < 10_000; guard++) {
    if (s.status === 'rest') {
      const used = Math.min(left, s.restLeftMs);
      s.restLeftMs -= used;
      left -= used;
      if (s.restLeftMs > 0) break;
      s.status = 'fighting';
      events.push({ type: 'restEnd' });
      continue;
    }
    const p = currentPhase(s);
    const toLimit = s.encounter.timeLimitMs - s.clockMs;
    const punish = nextPunishInMs(s);
    const step = Math.min(left, toLimit, punish ? punish.inMs : Infinity);
    s.clockMs += step;
    s.idleMs += step;
    left -= step;
    if (s.clockMs >= s.encounter.timeLimitMs) {
      s.status = 'lost';
      s.lostBy = 'time';
      events.push({ type: 'lost', by: 'time' });
      break;
    }
    if (!punish || punish.inMs > step) break;
    if (punish.kind === 'strike') {
      s.strikesInPause++;
      s.hearts--;
      s.heartsLost++;
      events.push({ type: 'strike', hearts: s.hearts });
      if (s.hearts <= 0) {
        s.status = 'lost';
        s.lostBy = 'hearts';
        events.push({ type: 'lost', by: 'hearts' });
        break;
      }
    } else {
      s.healsInPause++;
      const amount = Math.min(p.healAmount ?? 1, s.encounter.hp - s.hp);
      s.hp += amount;
      s.healed += amount;
      events.push({ type: 'heal', amount, hp: s.hp });
    }
  }
  return { state: s, events };
}

/** One counted repetition. `clean`: a good one (bravo.ts `isCleanRep`), worth more in some phases. */
export function fightRep(state: FightState, tMs: number, clean = false): FightStep {
  const ticked = fightTick(state, tMs);
  const events = ticked.events;
  if (fightOver(ticked.state)) return ticked;
  const s: FightState = { ...ticked.state };
  // Starting again early ends the break.
  if (s.status === 'rest') {
    s.status = 'fighting';
    s.restLeftMs = 0;
    events.push({ type: 'restEnd' });
  }
  const damage = Math.min(s.hp, 1 + (clean ? currentPhase(s).cleanBonus : 0));
  s.hp -= damage;
  s.reps++;
  if (clean) s.cleanReps++;
  s.idleMs = 0;
  s.strikesInPause = 0;
  s.healsInPause = 0;
  events.push({ type: 'hit', damage, clean, hp: s.hp });
  if (s.hp <= 0) {
    s.status = 'won';
    events.push({ type: 'won' });
    return { state: s, events };
  }
  const share = s.hp / s.encounter.hp;
  let index = s.phase;
  while (index + 1 < s.encounter.phases.length && share <= s.encounter.phases[index + 1]!.fromPct) index++;
  if (index !== s.phase) {
    s.phase = index;
    const p = currentPhase(s);
    s.restLeftMs = p.restMs;
    if (p.restMs > 0) s.status = 'rest';
    events.push({ type: 'phase', index, phase: p, restMs: p.restMs });
  }
  return { state: s, events };
}

/** Giving up counts as a defeat (an attempt), nothing else is lost. */
export function fightGiveUp(state: FightState, tMs: number): FightState {
  const { state: s } = fightTick(state, tMs);
  return fightOver(s) ? s : { ...s, status: 'lost', lostBy: 'hearts' };
}

export interface FightSummary {
  won: boolean;
  reps: number;
  cleanReps: number;
  /** Fight clock without breaks. */
  clockMs: number;
  heartsLeft: number;
  /** 0 for a defeat; 1 won, 2 with at most one heart lost, 3 without losing a heart and in under 70 % of the time. */
  stars: number;
}

export function fightSummary(state: FightState): FightSummary {
  const won = state.status === 'won';
  const quick = state.clockMs <= state.encounter.timeLimitMs * 0.7;
  const stars = !won ? 0 : state.heartsLost === 0 && quick ? 3 : state.heartsLost <= 1 ? 2 : 1;
  return { won, reps: state.reps, cleanReps: state.cleanReps, clockMs: Math.round(state.clockMs), heartsLeft: state.hearts, stars };
}

// Progress through the stages

export type StageStatus = 'cleared' | 'open' | 'locked';

export interface StageProgress {
  stage: Stage;
  status: StageStatus;
  stars: number;
  attempts: number;
  bestMs?: number;
}

const isCleared = (row: CampaignRow | undefined) => row?.clearedAt !== undefined;

/** Every stage with its state. A stage opens when the one before it is beaten; beaten stages can be replayed. */
export function campaignProgress(rows: readonly CampaignRow[]): StageProgress[] {
  const byId = new Map(rows.map((r) => [r.id, r]));
  let open = true;
  return CAMPAIGN.map((stage) => {
    const row = byId.get(stage.id);
    const cleared = isCleared(row);
    const status: StageStatus = cleared ? 'cleared' : open ? 'open' : 'locked';
    // Only the first unbeaten stage is open.
    if (!cleared) open = false;
    return { stage, status, stars: row?.stars ?? 0, attempts: row?.attempts ?? 0, bestMs: row?.bestMs };
  });
}

/** The stage to play next, undefined when the whole campaign is beaten. */
export const nextStage = (rows: readonly CampaignRow[]): Stage | undefined => campaignProgress(rows).find((p) => p.status === 'open')?.stage;

/** Bosses beaten so far (ids). */
export const beatenBosses = (rows: readonly CampaignRow[]): string[] =>
  rows.flatMap((r) => {
    const stage = stageById(r.id);
    return isCleared(r) && stage?.bossId ? [stage.bossId] : [];
  });

export interface FightBooking {
  row: CampaignRow;
  /** First victory on this stage: the reward is paid now. */
  firstClear: boolean;
}

/** The stored row after a fight. Victories are never taken away, best values only improve. */
export function bookFight(previous: CampaignRow | undefined, stageId: string, summary: FightSummary, now: number): FightBooking {
  const base: Row = { id: stageId, createdAt: previous?.createdAt ?? now, updatedAt: now };
  const firstClear = summary.won && !isCleared(previous);
  const bestMs = summary.won ? Math.min(previous?.bestMs ?? Infinity, summary.clockMs) : previous?.bestMs;
  const row: CampaignRow = {
    ...base,
    attempts: (previous?.attempts ?? 0) + 1,
    stars: Math.max(previous?.stars ?? 0, summary.stars),
    ...(previous?.clearedAt !== undefined || summary.won ? { clearedAt: previous?.clearedAt ?? now } : {}),
    ...(bestMs !== undefined ? { bestMs } : {}),
  };
  return { row, firstClear };
}
