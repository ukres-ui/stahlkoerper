/**
 * The campaign as data: eight bosses (ids and names from `.assets-src/bosses-roster.json`, pictures under
 * `public/bosses/<id>.webp`), four kinds of small enemies in between, and the order of all stages.
 * Stories, phase names and hints live in `src/i18n/arena-story.de.ts`, keyed by the ids used here.
 * The rules of a fight are in campaign.ts.
 */

/** What a phase does. `plain`: nothing special. `glut`: clean repetitions hit harder. `hammer`: the enemy strikes
 * when one pauses. `rost`: the enemy heals when one pauses. `sturm`: glut and hammer together. */
export type PhaseKind = 'plain' | 'glut' | 'hammer' | 'rost' | 'sturm';

export interface Phase {
  /** Id for name and hint in the texts. */
  key: string;
  kind: PhaseKind;
  /** The phase starts when the life falls to this share (1 for the first phase). */
  fromPct: number;
  /** Break granted when the phase starts: the clock stands still and nothing strikes. */
  restMs: number;
  /** Extra damage of a clean repetition. */
  cleanBonus: number;
  /** Pause that is always allowed before anything happens. */
  graceMs: number;
  /** After the grace: the enemy strikes this often, each strike costs one heart. */
  strikeEveryMs?: number;
  /** After the grace: the enemy heals this often ... */
  healEveryMs?: number;
  /** ... by this much. */
  healAmount?: number;
}

export interface Encounter {
  /** Life points: one repetition is one point of damage (more for clean ones in some phases). */
  hp: number;
  /** Hearts of the player. */
  hearts: number;
  /** Fight clock without the granted breaks. */
  timeLimitMs: number;
  phases: readonly Phase[];
}

export interface StageReward {
  funken: number;
  /** Title id (see rewards.ts). */
  title?: string;
}

export interface Boss extends Encounter {
  id: string;
  name: string;
  /** Picture, relative to the app root. */
  image: string;
  /** 1 to 8. */
  chapter: number;
  reward: StageReward;
}

const phase = (key: string, kind: PhaseKind, fromPct: number, rules: Partial<Phase> = {}): Phase => ({
  key,
  kind,
  fromPct,
  restMs: fromPct < 1 ? 20_000 : 0,
  cleanBonus: kind === 'glut' || kind === 'sturm' ? 1 : 0,
  graceMs: 20_000,
  ...rules,
});

const sec = (s: number) => s * 1000;

const boss = (chapter: number, name: string, hp: number, limitSec: number, funken: number, phases: Phase[]): Boss => ({
  id: `boss${chapter}`,
  name,
  image: `bosses/boss${chapter}.webp`,
  chapter,
  hp,
  hearts: 3,
  timeLimitMs: sec(limitSec),
  phases,
  reward: { funken, title: `boss${chapter}` },
});

/** Ascending difficulty: the first one falls to about 20 push-ups with pauses, the last one is a real test. */
export const BOSSES: readonly Boss[] = [
  boss(1, 'Schlackenkriecher', 20, 180, 40, [
    phase('b1-kruste', 'plain', 1, { graceMs: sec(40) }),
    phase('b1-glut', 'glut', 0.5, { graceMs: sec(25), strikeEveryMs: sec(14) }),
  ]),
  boss(2, 'Rostritter', 30, 210, 60, [
    phase('b2-rostpanzer', 'plain', 1, { graceMs: sec(25), strikeEveryMs: sec(14) }),
    phase('b2-rostfrass', 'rost', 0.45, { graceMs: sec(14), healEveryMs: sec(6), healAmount: 1 }),
  ]),
  boss(3, 'Kettenwächter', 42, 240, 80, [
    phase('b3-ketten', 'plain', 1, { graceMs: sec(20), strikeEveryMs: sec(12) }),
    phase('b3-kettenhagel', 'hammer', 0.6, { graceMs: sec(13), strikeEveryMs: sec(8) }),
    phase('b3-letztes-glied', 'sturm', 0.25, { restMs: sec(15), graceMs: sec(11), strikeEveryMs: sec(8) }),
  ]),
  boss(4, 'Blasebalg-Bestie', 56, 270, 110, [
    phase('b4-luftholen', 'rost', 1, { graceMs: sec(15), healEveryMs: sec(6), healAmount: 1 }),
    phase('b4-funkensturm', 'sturm', 0.65, { graceMs: sec(11), strikeEveryMs: sec(7) }),
    phase('b4-atemnot', 'hammer', 0.3, { graceMs: sec(9), strikeEveryMs: sec(6) }),
  ]),
  boss(5, 'Essendämon', 72, 300, 150, [
    phase('b5-glut', 'glut', 1, { graceMs: sec(14), strikeEveryMs: sec(9) }),
    phase('b5-flammenwand', 'rost', 0.6, { graceMs: sec(9), healEveryMs: sec(6), healAmount: 2 }),
    phase('b5-weissglut', 'sturm', 0.25, { restMs: sec(15), graceMs: sec(8), strikeEveryMs: sec(5) }),
  ]),
  boss(6, 'Amboss-Riese', 90, 330, 200, [
    phase('b6-hammerschlag', 'hammer', 1, { graceMs: sec(10), strikeEveryMs: sec(6) }),
    phase('b6-amboss', 'rost', 0.55, { graceMs: sec(8), healEveryMs: sec(5), healAmount: 2 }),
    phase('b6-schmiedefeuer', 'sturm', 0.2, { restMs: sec(15), graceMs: sec(7), strikeEveryMs: sec(5) }),
  ]),
  boss(7, 'Klingenkönigin', 115, 360, 260, [
    phase('b7-klingentanz', 'hammer', 1, { graceMs: sec(9), strikeEveryMs: sec(5) }),
    phase('b7-spiegelstahl', 'rost', 0.6, { graceMs: sec(7), healEveryMs: sec(5), healAmount: 2 }),
    phase('b7-tausend-klingen', 'sturm', 0.25, { restMs: sec(15), graceMs: sec(6), strikeEveryMs: sec(4) }),
  ]),
  boss(8, 'Der Urschmied', 170, 420, 400, [
    phase('b8-urfeuer', 'sturm', 1, { graceMs: sec(8), strikeEveryMs: sec(5) }),
    phase('b8-sternenhammer', 'rost', 0.65, { graceMs: sec(6), strikeEveryMs: sec(6), healEveryMs: sec(5), healAmount: 2 }),
    phase('b8-letzte-schmiede', 'sturm', 0.3, { graceMs: sec(5), strikeEveryMs: sec(4) }),
  ]),
];

export const bossById = (id: string) => BOSSES.find((b) => b.id === id);

export type MinionKind = 'skelett' | 'glutkaefer' | 'golem' | 'schrottwicht';

export interface MinionType {
  id: MinionKind;
  name: string;
  /** Builds the fight for a chapter (1 to 8): the same enemy comes back stronger. */
  encounter: (chapter: number) => Encounter;
  /** How many of them stand there (the life points are shared evenly); 1 for single enemies. */
  units: (chapter: number) => number;
}

/** Four small enemies that return between the bosses: short, loose rounds, drawn from code (SVG). */
export const MINIONS: Record<MinionKind, MinionType> = {
  // Plain warm-up: a handful of repetitions with lots of time.
  skelett: {
    id: 'skelett',
    name: 'Klapperskelett',
    units: () => 1,
    encounter: (c) => ({ hp: 4 + 2 * c, hearts: 2, timeLimitMs: sec(45 + 8 * c), phases: [phase('m-skelett', 'plain', 1, { graceMs: sec(25), strikeEveryMs: sec(12) })] }),
  },
  // A swarm against the clock: quick and short, clean repetitions squash two at once.
  glutkaefer: {
    id: 'glutkaefer',
    name: 'Glutkäfer',
    units: (c) => 2 + Math.ceil(c / 2),
    encounter: (c) => {
      const hp = (2 + Math.ceil(c / 2)) * (c <= 4 ? 2 : 3);
      return { hp, hearts: 2, timeLimitMs: sec(Math.round(12 + hp * 2.6)), phases: [phase('m-glutkaefer', 'glut', 1, { graceMs: sec(60) })] };
    },
  },
  // Slow and tough: plenty of time, but it grows back when one rests too long.
  golem: {
    id: 'golem',
    name: 'Schlackengolem',
    units: () => 1,
    encounter: (c) => ({
      hp: 8 + 3 * c,
      hearts: 2,
      timeLimitMs: sec(100 + 12 * c),
      phases: [phase('m-golem', 'rost', 1, { graceMs: sec(Math.max(9, 16 - c)), healEveryMs: sec(5), healAmount: 1 })],
    }),
  },
  // Quick and cheeky: hits back as soon as one stops.
  schrottwicht: {
    id: 'schrottwicht',
    name: 'Schrottwicht',
    units: () => 1,
    encounter: (c) => ({
      hp: 5 + 2 * c,
      hearts: 2,
      timeLimitMs: sec(50 + 8 * c),
      // Patient in the first chapters: a beginner needs a long breather after a handful of repetitions.
      phases: [phase('m-schrottwicht', 'hammer', 1, { graceMs: sec(Math.max(6, 24 - 3 * c)), strikeEveryMs: sec(6) })],
    }),
  },
};

export interface Stage {
  /** `c3-m2` (third chapter, second small enemy) or `c3-boss`. */
  id: string;
  /** 1 to 8. */
  chapter: number;
  /** Position in the whole campaign, from 0. */
  index: number;
  kind: 'minion' | 'boss';
  minion?: MinionKind;
  bossId?: string;
  name: string;
  encounter: Encounter;
  /** Enemies on screen (a swarm), 1 otherwise. */
  units: number;
  /** Suggested pause before the next stage. */
  restAfterSec: number;
  reward: StageReward;
}

/** Small enemies of each chapter, in order. The first chapters are short. */
const LINEUP: readonly (readonly MinionKind[])[] = [
  ['skelett', 'glutkaefer'],
  ['skelett', 'schrottwicht'],
  ['glutkaefer', 'golem', 'skelett'],
  ['schrottwicht', 'skelett', 'golem'],
  ['glutkaefer', 'schrottwicht', 'golem'],
  ['skelett', 'golem', 'schrottwicht'],
  ['glutkaefer', 'golem', 'schrottwicht'],
  ['skelett', 'glutkaefer', 'golem'],
];

function buildCampaign(): Stage[] {
  const stages: Stage[] = [];
  BOSSES.forEach((b, i) => {
    const chapter = i + 1;
    LINEUP[i]!.forEach((kind, m) => {
      const type = MINIONS[kind];
      stages.push({
        id: `c${chapter}-m${m + 1}`,
        chapter,
        index: stages.length,
        kind: 'minion',
        minion: kind,
        name: type.name,
        encounter: type.encounter(chapter),
        units: type.units(chapter),
        restAfterSec: 45,
        reward: { funken: 4 + chapter },
      });
    });
    const { hp, hearts, timeLimitMs, phases } = b;
    stages.push({
      id: `c${chapter}-boss`,
      chapter,
      index: stages.length,
      kind: 'boss',
      bossId: b.id,
      name: b.name,
      encounter: { hp, hearts, timeLimitMs, phases },
      units: 1,
      restAfterSec: 0,
      reward: b.reward,
    });
  });
  return stages;
}

/** Every stage in order: small enemies, then the boss of the chapter. */
export const CAMPAIGN: readonly Stage[] = buildCampaign();

export const stageById = (id: string) => CAMPAIGN.find((s) => s.id === id);
export const CHAPTERS = BOSSES.length;
