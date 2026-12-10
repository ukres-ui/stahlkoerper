/**
 * Ranks next to the Elo number. Eight tiers named after the forge, each with three divisions (III, II, I; I is the
 * highest), Legende without divisions. The rank is stateful: one only drops after falling 25 points below a
 * threshold, so a rating that hovers around a border does not make the crest flicker. There is no season reset.
 */
export type TierKey = 'rost' | 'eisen' | 'bronze' | 'silber' | 'gold' | 'platin' | 'titan' | 'legende';

export interface Tier {
  key: TierKey;
  /** German name, also the league name. */
  name: string;
  /** First Elo of the tier. */
  from: number;
  /** First Elo of the next tier (open for Legende). */
  to?: number;
  /** Key of the crest drawing (`public` or SVG from code); same as the tier key. */
  crest: TierKey;
  /** Metal colour of the crest, for drawings from code. */
  color: string;
}

/** Rost has no natural lower end; its divisions are spread over 500 to 799, everything below is Rost III. */
const ROST_FROM = 500;

export const TIERS: readonly Tier[] = [
  { key: 'rost', name: 'Rost', from: ROST_FROM, to: 800, crest: 'rost', color: '#a5532a' },
  { key: 'eisen', name: 'Eisen', from: 800, to: 1000, crest: 'eisen', color: '#6f7780' },
  { key: 'bronze', name: 'Bronze', from: 1000, to: 1200, crest: 'bronze', color: '#b9773a' },
  { key: 'silber', name: 'Silber', from: 1200, to: 1400, crest: 'silber', color: '#c3ccd6' },
  { key: 'gold', name: 'Gold', from: 1400, to: 1600, crest: 'gold', color: '#e8b53a' },
  { key: 'platin', name: 'Platin', from: 1600, to: 1850, crest: 'platin', color: '#8fd3d1' },
  { key: 'titan', name: 'Titan', from: 1850, to: 2150, crest: 'titan', color: '#7f8fc9' },
  { key: 'legende', name: 'Legende', from: 2150, crest: 'legende', color: '#ff7a2e' },
];

export type Division = 0 | 1 | 2 | 3;
export const DIVISION_LABEL: Record<Division, string> = { 0: '', 1: 'I', 2: 'II', 3: 'III' };

export interface RankStep {
  /** Position in RANK_STEPS, 0 is Rost III. */
  index: number;
  tier: Tier;
  /** 3, 2, 1 (1 is the highest); 0 for Legende. */
  division: Division;
  /** Elo needed to be promoted into this step. */
  from: number;
  /** Stable key, e.g. `gold-2`, `legende`. */
  key: string;
  /** e.g. "Gold II". */
  label: string;
}

function buildSteps(): RankStep[] {
  const steps: RankStep[] = [];
  for (const tier of TIERS) {
    if (tier.to === undefined) {
      steps.push({ index: steps.length, tier, division: 0, from: tier.from, key: tier.key, label: tier.name });
      continue;
    }
    const span = tier.to - tier.from;
    ([3, 2, 1] as const).forEach((division, i) => {
      steps.push({
        index: steps.length,
        tier,
        division,
        from: Math.round(tier.from + (span * i) / 3),
        key: `${tier.key}-${division}`,
        label: `${tier.name} ${DIVISION_LABEL[division]}`,
      });
    });
  }
  return steps;
}

export const RANK_STEPS: readonly RankStep[] = buildSteps();
export const TOP_STEP = RANK_STEPS.length - 1;
/** How far below a threshold the rating must fall before the rank drops. */
export const DEMOTION_BUFFER = 25;

export const stepAt = (index: number): RankStep => RANK_STEPS[Math.min(TOP_STEP, Math.max(0, Math.round(index)))]!;

/** Rank of a rating without history: the highest step whose threshold is reached. */
export function stepForElo(elo: number): number {
  let index = 0;
  for (const step of RANK_STEPS) if (elo >= step.from) index = step.index;
  return index;
}

export const tierForElo = (elo: number): Tier => stepAt(stepForElo(elo)).tier;

/**
 * Rank after a rating change. Promotion happens as soon as a threshold is reached, demotion only 25 points below
 * the threshold of the current step.
 */
export function updateRank(previousStep: number, elo: number): number {
  let index = stepAt(previousStep).index;
  while (index < TOP_STEP && elo >= RANK_STEPS[index + 1]!.from) index++;
  while (index > 0 && elo < RANK_STEPS[index]!.from - DEMOTION_BUFFER) index--;
  return index;
}

export type RankChange = 'promoted' | 'demoted' | 'same';

export interface RankMove {
  change: RankChange;
  /** A new tier (new crest), not only a new division: worth the big ceremony. */
  tierChanged: boolean;
  from: RankStep;
  to: RankStep;
}

export function rankMove(before: number, after: number): RankMove {
  const from = stepAt(before);
  const to = stepAt(after);
  return { change: after > before ? 'promoted' : after < before ? 'demoted' : 'same', tierChanged: from.tier.key !== to.tier.key, from, to };
}

export interface RankProgress {
  step: RankStep;
  next?: RankStep;
  /** 0..1 on the way to the next step. Legende: always 1. */
  fraction: number;
  /** Points still missing for the promotion, 0 for Legende. */
  toNext: number;
  /** Below this rating the rank drops; undefined for the lowest step. */
  demotesBelow?: number;
  /** The rating sits below the own threshold: the rank is only held by the buffer. */
  inDanger: boolean;
}

export function rankProgress(stepIndex: number, elo: number): RankProgress {
  const step = stepAt(stepIndex);
  const next = RANK_STEPS[step.index + 1];
  const demotesBelow = step.index > 0 ? step.from - DEMOTION_BUFFER : undefined;
  if (!next) return { step, fraction: 1, toNext: 0, demotesBelow, inDanger: elo < step.from };
  const fraction = Math.min(1, Math.max(0, (elo - step.from) / (next.from - step.from)));
  return { step, next, fraction, toNext: Math.max(0, next.from - Math.round(elo)), demotesBelow, inDanger: step.index > 0 && elo < step.from };
}

/** How a rank is written: Legende shows the rating instead of a division. */
export const rankLabel = (stepIndex: number, elo: number) => {
  const step = stepAt(stepIndex);
  return step.division === 0 ? `${step.label} ${Math.round(elo)}` : step.label;
};
