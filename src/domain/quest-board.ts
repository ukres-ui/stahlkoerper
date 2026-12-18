/**
 * The board of one day: a main quest and three or four more to choose from. The choice depends on the date (the same on every
 * device), on the kind of day (a rest day never gets heavy load), on the data that exists (no camera quest without a camera
 * history, no food quest with the food part switched off) and on how the quests went in the weeks before (the size factor).
 */
import type { AppData, DayKey } from './types';
import { hashString, seededRandom } from './util';
import { isMinor } from './nutrition';
import { EMPTY_BUCKET, QUEST_AREAS, QUEST_LEVELS, type DayIndex, type Quest, type QuestContext, type QuestLevel } from './quest-data';
import { historyFor } from './quest-history';
import { AREA_CAP, GROUP_CAP, POOL, dayFacts, type QuestDef, type QuestEnv, type QuestSpec } from './quest-pool';
import { questFunken } from './quest-rewards';

/** Quests besides the main one: three on rest days, four on training days. */
export const SIDE_QUESTS = { rest: 3, training: 4 } as const;

interface Candidate {
  def: QuestDef;
  info: unknown;
  levels: readonly QuestLevel[];
  weight: number;
}

export function questEnv(data: AppData, index: DayIndex, day: DayKey, ctx: QuestContext, implausible: ReadonlySet<string>): QuestEnv {
  return {
    data,
    index,
    day,
    ctx,
    implausible,
    history: historyFor(index, implausible),
    rest: ctx.dayType === 'rest' || ctx.dayType === 'mobility',
    minor: isMinor(data.profile, Number(day.slice(0, 4))),
    m: Math.max(3, ctx.max),
    f: ctx.goals?.questFactor ?? 1,
    facts: dayFacts(index.get(day) ?? EMPTY_BUCKET, implausible),
    memo: new Map(),
  };
}

/** Everything that may be offered on that day, with the levels allowed and the weight of the day. */
export function candidatesFor(env: QuestEnv): Candidate[] {
  const out: Candidate[] = [];
  for (const def of POOL) {
    const levels = env.rest ? def.restLevels : def.levels;
    if (!levels?.length) continue;
    const info = def.offer(env);
    if (info === undefined) continue;
    out.push({ def, info, levels, weight: def.weight * (def.affinity?.[env.ctx.dayType] ?? 1) });
  }
  return out;
}

const levelRank = (level: QuestLevel) => QUEST_LEVELS.indexOf(level);

/** The wished level if the quest has it, otherwise the nearest one, a lower one first. */
function fit(levels: readonly QuestLevel[], wish: QuestLevel): QuestLevel {
  if (levels.includes(wish)) return wish;
  return [...levels].sort((a, b) => Math.abs(levelRank(a) - levelRank(wish)) - Math.abs(levelRank(b) - levelRank(wish)) || levelRank(a) - levelRank(b))[0] ?? 'normal';
}

function weighted<T extends { weight: number }>(items: readonly T[], rand: () => number): T | undefined {
  const total = items.reduce((sum, i) => sum + i.weight, 0);
  if (!items.length || total <= 0) return undefined;
  let at = rand() * total;
  for (const item of items) {
    at -= item.weight;
    if (at < 0) return item;
  }
  return items[items.length - 1];
}

function toQuest(env: QuestEnv, c: Candidate, level: QuestLevel, main: boolean): Quest {
  const built = c.def.build(env, c.info, level);
  const spec: QuestSpec = { ...built, target: Math.max(built.target, 1), level };
  const measured = c.def.measure(env, spec);
  return {
    id: c.def.kind,
    target: spec.target,
    progress: measured.progress,
    done: measured.progress >= spec.target,
    area: c.def.area,
    level,
    main,
    arg: spec.arg,
    parts: measured.parts,
    funken: questFunken(level, main),
  };
}

/** The quests of one day, the main quest first, then the others ordered by area. */
export function dailyBoard(data: AppData, index: DayIndex, day: DayKey, ctx: QuestContext, implausible: ReadonlySet<string>): Quest[] {
  const env = questEnv(data, index, day, ctx, implausible);
  const all = candidatesFor(env);
  const rand = seededRandom(hashString(`quests3:${day}`));

  const main = weighted(all.filter((c) => c.def.main), rand) ?? weighted(all, rand);
  if (!main) return [];
  const chosen = [main];
  const groups = new Map<string, number>([[main.def.group, 1]]);
  const areas = new Map<string, number>([[main.def.area, 1]]);
  const want = env.rest ? SIDE_QUESTS.rest : SIDE_QUESTS.training;
  while (chosen.length - 1 < want) {
    const open = all.filter((c) => !chosen.includes(c) && (groups.get(c.def.group) ?? 0) < (GROUP_CAP[c.def.group] ?? 1));
    // Variety first: at most two of an area, unless nothing else is left.
    const varied = open.filter((c) => (areas.get(c.def.area) ?? 0) < AREA_CAP);
    const next = weighted(varied.length ? varied : open, rand);
    if (!next) break;
    chosen.push(next);
    groups.set(next.def.group, (groups.get(next.def.group) ?? 0) + 1);
    areas.set(next.def.area, (areas.get(next.def.area) ?? 0) + 1);
  }

  // Levels: a rest day is gentle, a training day mixes. The main quest is never the easy one on a training day.
  const wishes: QuestLevel[] = chosen.map((_, i) => {
    const r = rand();
    if (i === 0) return env.rest ? 'normal' : r < 0.6 ? 'normal' : 'hard';
    return env.rest ? (r < 0.5 ? 'easy' : 'normal') : r < 0.3 ? 'easy' : r < 0.8 ? 'normal' : 'hard';
  });
  const levels = chosen.map((c, i) => fit(c.levels, wishes[i]!));
  // Not more than two hard ones, and always something easy to start with.
  let hard = 0;
  levels.forEach((level, i) => {
    if (level !== 'hard') return;
    if (++hard <= 2) return;
    const lower = chosen[i]!.levels.filter((l) => l !== 'hard');
    if (lower.length) levels[i] = fit(lower, 'normal');
  });
  if (!levels.slice(1).includes('easy')) {
    const i = chosen.findIndex((c, at) => at > 0 && c.levels.includes('easy'));
    if (i > 0) levels[i] = 'easy';
  }

  const quests = chosen.map((c, i) => toQuest(env, c, levels[i]!, i === 0));
  const [first, ...others] = quests;
  others.sort((a, b) => QUEST_AREAS.indexOf(a.area!) - QUEST_AREAS.indexOf(b.area!));
  return [first!, ...others];
}
