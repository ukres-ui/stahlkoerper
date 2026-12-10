/**
 * Checks the arena logic: Elo, ranks, the three formats, the bot model, the Bravo rule, plausibility, the
 * campaign, the league and the merge of two devices. Run: npm run simulate:duel
 */
import { emptyTables, type Backup } from '../src/domain/backup';
import { mergeBackups, sameData } from '../src/domain/sync';
import { seededRandom } from '../src/domain/util';
import type { DayKey, SetLog } from '../src/domain/types';
import { BOTS, botById, initialsOf, type Bot } from '../src/domain/arena/bots';
import { botSeed, botStandingAt, feedBot, generateBotRun, resolveRuns, typicalSprint, type BotRun } from '../src/domain/arena/bot-model';
import { BOSSES, CAMPAIGN, MINIONS, type Encounter } from '../src/domain/arena/bosses';
import { BRAVO_RULES, bravoRulesFor, isCleanRep, judgeBravo, newBravoState, type BravoRep } from '../src/domain/arena/bravo';
import { bookFight, campaignProgress, fightOver, fightRep, fightSummary, fightTick, nextStage, startFight, type FightEvent } from '../src/domain/arena/campaign';
import { ELO_FLOOR, ELO_START, PLACEMENT_GAMES, expectedScore, kFactor, nextRun, rate, ratePreview } from '../src/domain/arena/elo';
import { RANKED_COUNTER, nicknameIssue, tidyNickname } from '../src/domain/arena/fairness';
import { FORMAT_RULES, createDuel, duelForfeit, duelRep, duelResult, duelTick, pauseLeftMs, scoreToBeat, type DuelState, type SideIndex } from '../src/domain/arena/formats';
import { botWeekReps, isoWeekKey, leagueBots, leagueReward, localLeague, previousWeekKey, pushupsInWeek, rankLeague, weekDays, weekResult, weekSpan } from '../src/domain/arena/league';
import { botChoices, botFallbackAfterMs, humanSearchRange, pickBotOpponent } from '../src/domain/arena/matchmaking';
import { mergeArena, mergeCampaign, withStanding } from '../src/domain/arena/merge';
import { PLAUSIBILITY, checkProgress, checkRun, checkTotal } from '../src/domain/arena/plausibility';
import { DEMOTION_BUFFER, RANK_STEPS, TIERS, TOP_STEP, rankLabel, rankMove, rankProgress, stepForElo, updateRank } from '../src/domain/arena/ranks';
import { ARENA_TITLES, MATCH_FUNKEN, PAID_MATCHES_PER_DAY, arenaFunken, earnedTitles, matchFunken, rankFunken, stepReward } from '../src/domain/arena/rewards';
import { START_STEP, replayStanding } from '../src/domain/arena/standing';
import { MATCH_FORMATS, type ArenaProfileRow, type CampaignRow, type MatchFormat, type MatchOutcome, type MatchRecord } from '../src/domain/arena/types';
import { arenaBots } from '../src/i18n/arena-bots.de';
import { arenaStory } from '../src/i18n/arena-story.de';

let failed = 0;
const check = (name: string, ok: boolean, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? `  (${detail})` : ''}`);
};
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
const sd = (v: number[]) => Math.sqrt(mean(v.map((x) => (x - mean(v)) ** 2)));
const r1 = (v: number) => Math.round(v * 10) / 10;

// ---------------------------------------------------------------- Elo
console.log('\nElo');
check('equal ratings expect 0.5, 400 points more expect about 0.91', expectedScore(1000, 1000) === 0.5 && Math.abs(expectedScore(1400, 1000) - 10 / 11) < 1e-9);
check('K is 40 for the first 10, 28 up to 30, then 20', kFactor(0) === 40 && kFactor(9) === 40 && kFactor(10) === 28 && kFactor(29) === 28 && kFactor(30) === 20);
check('a win between equals gives +20 / +14 / +10', rate(1000, 1000, 'win', 0).delta === 20 && rate(1000, 1000, 'win', 15).delta === 14 && rate(1000, 1000, 'win', 40).delta === 10);
check('a draw between equals changes nothing, a loss mirrors the win', rate(1000, 1000, 'draw', 0).delta === 0 && rate(1000, 1000, 'loss', 0).delta === -20);
check('beating a much stronger opponent pays more than a weaker one', rate(1000, 1400, 'win', 40).delta > rate(1000, 1000, 'win', 40).delta && rate(1000, 600, 'win', 40).delta < 5);
check('the rating never falls below the floor', rate(ELO_FLOOR + 3, ELO_FLOOR, 'loss', 0).elo === ELO_FLOOR && rate(ELO_FLOOR, 1000, 'loss', 0).delta === 0);
check(
  'finding the level: the third win or loss in a row counts double, in the first 30 duels only',
  rate(1000, 1000, 'win', 2, 1).delta === 20 && rate(1000, 1000, 'win', 2, 2).delta === 40 && rate(1000, 1000, 'loss', 5, -2).delta === -40 &&
    rate(1000, 1000, 'win', 5, -4).delta === 20 && rate(1000, 1000, 'draw', 5, 4).delta === 0 && rate(1000, 1000, 'win', PLACEMENT_GAMES, 9).delta === 10,
);
check('a run counts wins up, losses down, and a draw ends it', nextRun(0, 'win') === 1 && nextRun(2, 'win') === 3 && nextRun(2, 'loss') === -1 && nextRun(-1, 'loss') === -2 && nextRun(3, 'draw') === 0);
const preview = ratePreview(1000, 1100, 0);
check('the preview matches the real change', preview.win === rate(1000, 1100, 'win', 0).delta && preview.loss === rate(1000, 1100, 'loss', 0).delta && preview.winChance < 0.5);

// ---------------------------------------------------------------- Ranks
console.log('\nRanks');
check('8 tiers, 22 steps, Legende on top without divisions', TIERS.length === 8 && RANK_STEPS.length === 22 && RANK_STEPS[TOP_STEP]!.key === 'legende' && RANK_STEPS[TOP_STEP]!.division === 0);
check('thresholds only rise', RANK_STEPS.every((s, i) => i === 0 || s.from > RANK_STEPS[i - 1]!.from));
const label = (elo: number) => RANK_STEPS[stepForElo(elo)]!.label;
check(
  'tier borders as agreed',
  label(799) === 'Rost I' && label(800) === 'Eisen III' && label(999) === 'Eisen I' && label(1000) === 'Bronze III' && label(1199) === 'Bronze I' && label(1200) === 'Silber III' &&
    label(1400) === 'Gold III' && label(1599) === 'Gold I' && label(1600) === 'Platin III' && label(1849) === 'Platin I' && label(1850) === 'Titan III' && label(2149) === 'Titan I' && label(2150) === 'Legende',
);
check('divisions are spread evenly (Bronze 1000 / 1067 / 1133, Titan 1850 / 1950 / 2050)', label(1066) === 'Bronze III' && label(1067) === 'Bronze II' && label(1133) === 'Bronze I' && label(1949) === 'Titan III' && label(1950) === 'Titan II' && label(2050) === 'Titan I');
check('the start is Bronze III; far below everything is Rost III', RANK_STEPS[START_STEP]!.label === 'Bronze III' && label(120) === 'Rost III');
const gold3 = stepForElo(1400);
check('promotion at the threshold', updateRank(gold3 - 1, 1399) === gold3 - 1 && updateRank(gold3 - 1, 1400) === gold3);
check(`no demotion inside the ${DEMOTION_BUFFER} point buffer`, updateRank(gold3, 1399) === gold3 && updateRank(gold3, 1375) === gold3);
check('demotion 25 points below the threshold', updateRank(gold3, 1374) === gold3 - 1);
let flicker = gold3 - 1;
let changes = 0;
for (const elo of [1395, 1402, 1396, 1404, 1390, 1401, 1380, 1400]) {
  const next = updateRank(flicker, elo);
  if (next !== flicker) changes++;
  flicker = next;
}
check('hovering around a border changes the rank only once', changes === 1 && flicker === gold3);
check('a big jump crosses several steps both ways', updateRank(START_STEP, 2200) === TOP_STEP && updateRank(TOP_STEP, 900) === stepForElo(900 + DEMOTION_BUFFER));
const progress = rankProgress(gold3, 1433);
check('progress to the next step', progress.next?.label === 'Gold II' && Math.abs(progress.fraction - 33 / 67) < 0.02 && progress.toNext === 34 && progress.demotesBelow === 1375 && !progress.inDanger);
check('held by the buffer is marked as in danger', rankProgress(gold3, 1390).inDanger && rankProgress(gold3, 1390).fraction === 0);
check('Legende shows the rating and has no next step', rankLabel(TOP_STEP, 2312) === 'Legende 2312' && rankProgress(TOP_STEP, 2312).next === undefined && rankLabel(gold3, 1410) === 'Gold III');
const move = rankMove(gold3 - 1, gold3);
check('a new tier is told apart from a new division', move.change === 'promoted' && move.tierChanged && !rankMove(gold3, gold3 + 1).tierChanged && rankMove(gold3, gold3 - 1).change === 'demoted');

// ---------------------------------------------------------------- Formats
console.log('\nFormats');
/** Feeds the repetitions of both sides in time order, the way a live duel delivers them (formats.ts asks for that). */
const feed = (state: DuelState, zero: number[], one: number[]) =>
  [...zero.map((t) => [t, 0 as SideIndex] as const), ...one.map((t) => [t, 1 as SideIndex] as const)]
    .sort((a, b) => a[0] - b[0])
    .reduce((s, [t, side]) => duelRep(s, side, t), state);
const every = (count: number, gap: number) => Array.from({ length: count }, (_, i) => (i + 1) * gap);
{
  let d = createDuel('sprint');
  d = duelRep(d, 0, 1000);
  d = duelRep(d, 1, 1500);
  d = duelRep(d, 0, 20_000, true);
  d = duelTick(d, 59_999);
  check('sprint runs while the clock runs, pauses do not stop it', !d.end && d.sides[0].score === 3 && d.sides[0].reps === 2 && d.sides[0].bravo === 1);
  d = duelRep(d, 1, 60_000);
  d = duelRep(d, 1, 60_001);
  check('sprint ends at 60 s, a repetition on the bell counts, later ones do not', d.end?.reason === 'time' && d.sides[1].reps === 2 && d.end.winner === 0);
  const res = duelResult(d, 1)!;
  check('the result is told from the own side', res.outcome === 'loss' && res.me.score === 2 && res.opponent.score === 3 && res.durationMs === 60_000 && duelResult(d, 0)!.outcome === 'win');
  let tie = createDuel('sprint');
  tie = duelRep(duelRep(tie, 0, 500), 1, 900);
  check('equal scores are a draw', duelTick(tie, 70_000).end?.winner === null && duelResult(duelTick(tie, 70_000), 0)!.outcome === 'draw');
}
{
  let d = createDuel('race');
  for (let i = 1; i <= 24; i++) d = duelRep(d, 0, i * 1000);
  for (let i = 1; i <= 20; i++) d = duelRep(d, 1, i * 1100);
  check('race: 24 is not enough, long pauses are free', !duelTick(d, 120_000).end);
  const won = duelRep(duelTick(d, 120_000), 0, 121_000);
  check('race: first to 25 wins at once', won.end?.reason === 'target' && won.end.winner === 0 && won.sides[0].finishedAtMs === 121_000 && duelResult(won, 0)!.endReason === 'target');
  check('nothing counts after the end', duelRep(won, 1, 122_000) === won);
  let b = createDuel('race');
  for (let i = 1; i <= 23; i++) b = duelRep(b, 1, i * 1000);
  b = duelRep(b, 1, 24_000, true);
  check('race: a Bravo extra counts towards the 25', b.end?.winner === 1 && b.sides[1].reps === 24 && b.sides[1].score === 25);
  const slow = duelTick(d, 240_000);
  check('race: at the time limit the higher score wins', slow.end?.reason === 'time' && slow.end.winner === 0);
}
{
  const rules = FORMAT_RULES.marathon;
  let d = createDuel('marathon');
  check('marathon: the first repetition has a start grace', !duelTick(d, rules.startGraceMs! - 1).end && pauseLeftMs(d, 0, 4000) === rules.startGraceMs! - 4000);
  d = feed(d, every(10, 2000), every(14, 1800));
  check('marathon: a pause of exactly 6 s is still allowed', !duelTick(d, 26_000).sides[0].out && !duelTick(d, 26_000).end && pauseLeftMs(d, 0, 22_000) === 4000);
  // Side 0 stopped at 20 s and is out right after 26 s. Side 1 (14) is already ahead of 10: decided at once.
  const out = duelTick(d, 26_001);
  check('marathon: out after more than 6 s without a repetition', out.sides[0].out && out.sides[0].outAtMs === 26_000);
  check('marathon: the one still in and ahead wins right away', out.end?.reason === 'out' && out.end.winner === 1 && out.end.atMs === 26_000);
  check('marathon: the score at elimination counts', duelResult(out, 0)!.me.score === 10 && duelResult(out, 0)!.me.outAtMs === 26_000 && duelResult(out, 0)!.outcome === 'loss');

  // The stronger one is out first but leads: the other has to pass that score.
  const chase = duelTick(feed(createDuel('marathon'), every(12, 1000), every(5, 3000)), 18_500);
  check('marathon: behind and still in means keep going', !chase.end && chase.sides[0].out && scoreToBeat(chase, 1) === 12);
  let catchUp = chase;
  for (let i = 7; i <= 14; i++) catchUp = duelRep(catchUp, 1, i * 3000);
  check('marathon: passing the score of the eliminated side wins', catchUp.end?.winner === 1 && catchUp.sides[1].score === 13);
  const giveIn = duelTick(duelRep(chase, 1, 20_000), 40_000);
  check('marathon: both out, the higher score wins', giveIn.end?.reason === 'out' && giveIn.end.winner === 0 && giveIn.sides[1].out);
  let cap = createDuel('marathon', { scoreCap: 5 });
  for (let i = 1; i <= 5; i++) cap = duelRep(cap, 0, i * 1000);
  check('marathon: the upper limit ends the duel', cap.end?.reason === 'cap' && cap.end.winner === 0);
  check('marathon: nobody moves, nobody wins', duelTick(createDuel('marathon'), 60_000).end?.winner === null);
}
{
  const gone = duelForfeit(duelRep(createDuel('sprint'), 0, 2000), 0, 5000);
  check('giving up hands the win to the other side', gone.end?.reason === 'forfeit' && gone.end.winner === 1);
  let capped = createDuel('sprint');
  for (let i = 1; i <= 8; i++) capped = duelRep(capped, 0, i * 5000, true);
  check('Bravo extras stop at the cap of the format', capped.sides[0].bravo === FORMAT_RULES.sprint.bravoCap && capped.sides[0].score === 8 + FORMAT_RULES.sprint.bravoCap);
}

// ---------------------------------------------------------------- Bots
console.log('\nBots');
check('40 bots with unique ids and names, all marked as bots', BOTS.length === 40 && new Set(BOTS.map((b) => b.id)).size === 40 && new Set(BOTS.map((b) => b.name)).size === 40 && BOTS.every((b) => b.isBot));
check('Elo from 600 to 2600, ascending', BOTS[0]!.elo === 600 && BOTS[39]!.elo === 2600 && BOTS.every((b, i) => i === 0 || b.elo > BOTS[i - 1]!.elo));
check('every bot has a picture path, initials and a colour', BOTS.every((b) => b.avatar === `avatars/${b.id}.webp` && b.initials.length === 2 && /^#[0-9a-f]{6}$/.test(b.color)));
check('initials come from the nickname', initialsOf('dennis.garage') === 'DG' && initialsOf('WernerK58') === 'WE' && initialsOf('aleks_1000') === 'AL');
check('every bot has a profile text and a place', BOTS.every((b) => (arenaBots[b.id]?.bio.length ?? 0) > 20 && (arenaBots[b.id]?.place.length ?? 0) > 2));
check('traits stay small and inside their ranges', BOTS.every((b) => Math.abs(b.traits.pace) <= 1 && Math.abs(b.traits.stamina) <= 1 && b.traits.variance >= 0.04 && b.traits.variance <= 0.09 && b.traits.pauses >= 0 && b.traits.pauses <= 1));

const neutral = (elo: number, id = `p${elo}`): Bot => ({ id, name: id, elo, isBot: true, avatar: '', initials: 'PP', color: '#000000', traits: { pace: 0, stamina: 0, pauses: 0.5, variance: 0.065, clean: 0.5 } });
const SEEDS = 300;

interface Sample {
  reps: number[];
  scores: number[];
  seconds: number[];
}
function sample(bot: Bot, format: MatchFormat): Sample {
  const out: Sample = { reps: [], scores: [], seconds: [] };
  for (let seed = 1; seed <= SEEDS; seed++) {
    const run = generateBotRun(bot, format, seed * 7919);
    // Alone against nobody: the duel state is the judge of what counts. A marathon ends as soon as the one still in
    // is ahead, so against nobody it would stop after 10 s; a mirrored opponent lets the whole series play out.
    const end = resolveRuns(createDuel(format), run, format === 'marathon' ? run : { ...run, reps: [] });
    out.reps.push(end.sides[0].reps);
    out.scores.push(end.sides[0].score);
    out.seconds.push((end.sides[0].finishedAtMs ?? end.sides[0].outAtMs ?? end.end!.atMs) / 1000);
  }
  return out;
}

const levels = [600, 1000, 1400, 1800, 2200, 2600];
const table = new Map<number, Record<MatchFormat, Sample>>();
for (const elo of levels) table.set(elo, { sprint: sample(neutral(elo), 'sprint'), marathon: sample(neutral(elo), 'marathon'), race: sample(neutral(elo), 'race') });
console.log('     Elo   sprint (score)   marathon (score)   race (s to 25)');
for (const elo of levels) {
  const t = table.get(elo)!;
  console.log(`    ${String(elo).padStart(4)}   ${r1(mean(t.sprint.scores))} ±${r1(sd(t.sprint.scores))}        ${r1(mean(t.marathon.scores))} ±${r1(sd(t.marathon.scores))}          ${r1(mean(t.race.seconds))} ±${r1(sd(t.race.seconds))}`);
}
const at = (elo: number, format: MatchFormat) => table.get(elo)![format];
const within = (v: number, lo: number, hi: number) => v >= lo && v <= hi;
check('Elo 1000 sprint: about 22 to 28', within(mean(at(1000, 'sprint').scores), 22, 28), `${r1(mean(at(1000, 'sprint').scores))}`);
check('Elo 1000 race: 25 in about 70 to 90 s', within(mean(at(1000, 'race').seconds), 70, 90), `${r1(mean(at(1000, 'race').seconds))} s`);
check('Elo 1000 marathon: about 20 to 30', within(mean(at(1000, 'marathon').scores), 20, 30), `${r1(mean(at(1000, 'marathon').scores))}`);
check('Elo 600 sprint: weak, 8 to 14', within(mean(at(600, 'sprint').scores), 8, 14), `${r1(mean(at(600, 'sprint').scores))}`);
check('Elo 1800 sprint: strong, around 50', within(mean(at(1800, 'sprint').scores), 46, 54), `${r1(mean(at(1800, 'sprint').scores))}`);
check('Elo 2600 sprint: world class, 70 and more', mean(at(2600, 'sprint').scores) >= 70, `${r1(mean(at(2600, 'sprint').scores))}`);
check('still human at the top: at most 85 real repetitions in a minute', Math.max(...at(2600, 'sprint').reps) <= 85, `${Math.max(...at(2600, 'sprint').reps)}`);
check('stronger means more in the sprint and the marathon, and a faster race', levels.every((elo, i) => i === 0 || (mean(at(elo, 'sprint').scores) > mean(at(levels[i - 1]!, 'sprint').scores) && mean(at(elo, 'marathon').scores) > mean(at(levels[i - 1]!, 'marathon').scores) && mean(at(elo, 'race').seconds) < mean(at(levels[i - 1]!, 'race').seconds))));
check('the same bot differs from duel to duel', levels.every((elo) => sd(at(elo, 'sprint').scores) >= 0.8 && sd(at(elo, 'marathon').scores) >= 0.8 && new Set(at(elo, 'sprint').scores).size >= 4));
check('but not wildly: the spread stays under 15 %', levels.every((elo) => sd(at(elo, 'sprint').scores) / mean(at(elo, 'sprint').scores) < 0.15));
const rosterMeans = BOTS.map((b) => mean(sample(b, 'sprint').scores));
let inversions = 0;
rosterMeans.forEach((m, i) => {
  if (i > 0 && m < rosterMeans[i - 1]! - 1.5) inversions++;
});
check('the real roster is ordered by strength (traits only shift a little)', inversions === 0 && rosterMeans[39]! > rosterMeans[0]! * 5, `${r1(rosterMeans[0]!)} to ${r1(rosterMeans[39]!)}`);

{
  const bot = botById('b11')!;
  const a = generateBotRun(bot, 'sprint', botSeed(bot.id, 'match-1'));
  const again = generateBotRun(bot, 'sprint', botSeed(bot.id, 'match-1'));
  const other = generateBotRun(bot, 'sprint', botSeed(bot.id, 'match-2'));
  check('same seed, same series; another duel, another series', JSON.stringify(a) === JSON.stringify(again) && JSON.stringify(a.reps) !== JSON.stringify(other.reps));
  const runs: BotRun[] = BOTS.flatMap((b) => MATCH_FORMATS.flatMap((f) => [1, 2, 3].map((s) => generateBotRun(b, f, botSeed(b.id, s)))));
  check('times rise and no two repetitions are closer than 0.55 s', runs.every((r) => r.reps.every((rep, i) => rep.tMs > 0 && (i === 0 || rep.tMs - r.reps[i - 1]!.tMs >= 550))));
  check(
    'every bot series passes the plausibility check',
    runs.every((r) => checkRun({ repTimes: r.reps.map((x) => x.tMs), reps: r.reps.length, bravoTimes: r.reps.filter((x) => x.bravo).map((x) => x.tMs), durationMs: r.reps[r.reps.length - 1]!.tMs }).ok),
  );
  check('marathon bots never pause longer than allowed before they stop', runs.filter((r) => r.format === 'marathon').every((r) => r.reps.every((rep, i) => (i === 0 ? rep.tMs < 10_000 : rep.tMs - r.reps[i - 1]!.tMs < 6000))));
  const bravoShare = mean(runs.map((r) => r.reps.filter((x) => x.bravo).length));
  check('a Bravo happens now and then, not all the time', bravoShare > 0.3 && bravoShare < 3, `${r1(bravoShare)} per duel`);
  check('live standing grows with time', botStandingAt(a, 0).score === 0 && botStandingAt(a, 30_000).score > 0 && botStandingAt(a, 30_000).score <= botStandingAt(a, 60_000).score && botStandingAt(a, 60_000).reps === a.reps.filter((x) => x.tMs <= 60_000).length);

  // Counting along in small steps gives the same end as playing the series at once.
  const mine = generateBotRun(neutral(1050), 'sprint', 99);
  let live = createDuel('sprint');
  for (let t = 250; t <= 61_000; t += 250) {
    for (const rep of mine.reps.filter((x) => x.tMs > t - 250 && x.tMs <= t)) live = duelRep(live, 0, rep.tMs, rep.bravo);
    live = feedBot(live, 1, a, t - 250, t);
  }
  const atOnce = resolveRuns(createDuel('sprint'), mine, a);
  check('the bot counts along live and ends where its series ends', !!live.end && live.sides[1].score === atOnce.sides[1].score && live.sides[0].score === atOnce.sides[0].score && live.end.winner === atOnce.end!.winner);

  // The bot does not look at the player: its series is the same whoever stands on the other side.
  const weak = resolveRuns(createDuel('sprint'), generateBotRun(neutral(600), 'sprint', 5), a);
  const strong = resolveRuns(createDuel('sprint'), generateBotRun(neutral(2400), 'sprint', 5), a);
  check('no rubber band: the bot scores the same against a weak and a strong player', weak.sides[1].score === strong.sides[1].score);
}

// ---------------------------------------------------------------- Matchmaking
console.log('\nMatchmaking');
{
  const rnd = seededRandom(42);
  const picks = Array.from({ length: 400 }, () => pickBotOpponent(1000, { random: rnd }));
  check('opponents come from near the own rating', picks.every((b) => Math.abs(b.elo - 1000) <= 150));
  check('and they change', new Set(picks.map((b) => b.id)).size >= 5);
  let last: string | undefined;
  let repeats = 0;
  for (let i = 0; i < 300; i++) {
    const bot = pickBotOpponent(1500, { lastBotId: last, random: rnd });
    if (bot.id === last) repeats++;
    last = bot.id;
  }
  check('never the same bot twice in a row', repeats === 0);
  check('the range grows at the edges of the ladder', [150, 400, 3000].every((elo) => !!pickBotOpponent(elo, { random: rnd })) && pickBotOpponent(3000, { random: rnd }).elo >= 2360);
  const choices = botChoices(1000, 0);
  check('the list for choosing has all 40, weakest first, with what a duel is worth', choices.length === 40 && choices[0]!.bot.elo === 600 && choices[0]!.win < choices[39]!.win && choices[0]!.winChance > 0.9 && choices.filter((c) => c.fair).length >= 5);
  check('the search for people widens with waiting, the bot steps in after 8 to 12 s', humanSearchRange(0) === 100 && humanSearchRange(8000) === 300 && humanSearchRange(60_000) === 500 && botFallbackAfterMs(() => 0) === 8000 && botFallbackAfterMs(() => 1) === 12_000);
}

// ---------------------------------------------------------------- Elo convergence
console.log('\nElo convergence');
const DAY = '2026-12-07' as DayKey;
let matchNo = 0;
function record(outcome: MatchOutcome, opponentElo: number, extra: Partial<MatchRecord> = {}, at = 1_000_000 + matchNo * 60_000): MatchRecord {
  matchNo++;
  return {
    id: `m${matchNo}`,
    createdAt: at,
    updatedAt: at,
    at,
    day: DAY,
    ranked: true,
    opponent: { kind: 'bot', id: 'b11', name: 'malik.b', elo: opponentElo },
    result: { format: 'sprint', durationMs: 60_000, me: { reps: 20, bravo: 1, score: 21 }, opponent: { reps: 18, bravo: 0, score: 18 }, outcome, endReason: 'time' },
    ...extra,
  };
}

function career(trueElo: number, games: number, seed: number): { elo: number; trace: number[] } {
  const rnd = seededRandom(seed);
  const player = neutral(trueElo, `player${seed}`);
  const matches: MatchRecord[] = [];
  const trace: number[] = [];
  let last: string | undefined;
  for (let g = 0; g < games; g++) {
    const standing = replayStanding(matches);
    const bot = pickBotOpponent(standing.elo, { lastBotId: last, random: rnd });
    last = bot.id;
    const format = MATCH_FORMATS[g % 3]!;
    const end = resolveRuns(createDuel(format), generateBotRun(player, format, seed * 1000 + g), generateBotRun(bot, format, botSeed(bot.id, `${seed}-${g}`)));
    const result = duelResult(end, 0)!;
    matches.push(record(result.outcome, bot.elo, { result, opponent: { kind: 'bot', id: bot.id, name: bot.name, elo: bot.elo } }, 1_000_000 + g * 60_000));
    trace.push(replayStanding(matches).elo);
  }
  return { elo: trace[trace.length - 1]!, trace };
}
for (const trueElo of [700, 1000, 1300, 1700]) {
  const ends = Array.from({ length: 24 }, (_, i) => career(trueElo, 30, i + 1).elo);
  const offBy = mean(ends.map((e) => Math.abs(e - trueElo)));
  check(`a player of strength ${trueElo} is near it after 30 duels`, offBy <= 90 && Math.abs(mean(ends) - trueElo) <= 70, `mean ${Math.round(mean(ends))}, off by ${Math.round(offBy)} on average`);
}
{
  const long = career(1300, 80, 7).trace;
  const tail = long.slice(40);
  check('after that the rating stays there instead of wandering', Math.max(...tail) - Math.min(...tail) <= 220 && Math.abs(mean(tail) - 1300) <= 80, `${Math.min(...tail)} to ${Math.max(...tail)}`);
  // Over many duels, not one draw: what the first win pays depends on which bot came by chance.
  const steps = long.map((elo, i) => Math.abs(elo - (i ? long[i - 1]! : ELO_START)));
  check('the first duels move the rating most', mean(steps.slice(0, 10)) >= 15 && mean(steps.slice(0, 10)) > 1.5 * mean(tail.map((_, i) => steps[40 + i]!)) && Math.max(...steps.slice(40)) <= 20, `${r1(mean(steps.slice(0, 10)))} then ${r1(mean(steps.slice(40)))}`);
}

// ---------------------------------------------------------------- Standing (replay)
console.log('\nStanding from the match list');
{
  const none = replayStanding([]);
  check('without matches: 1000, Bronze III', none.elo === 1000 && none.step === START_STEP && none.games === 0 && none.history.length === 0 && none.stats.winRate === 0);
  const list = [record('win', 1000), record('win', 1050), record('loss', 1100), record('draw', 1000), record('win', 1200)];
  const s = replayStanding(list);
  let elo = 1000;
  list.forEach((m, i) => (elo = rate(elo, m.opponent.elo, m.result.outcome, i).elo));
  const streak = [record('win', 1000), record('win', 1000), record('win', 1000)];
  check('the replay carries the streak', replayStanding(streak).run === 3 && replayStanding(streak).history[2]!.delta === rate(replayStanding(streak.slice(0, 2)).elo, 1000, 'win', 2, 2).delta);
  check('the replay equals rating match by match', s.elo === elo && s.games === 5 && s.history.length === 5 && s.history[4]!.elo === elo);
  check('statistics add up', s.stats.wins === 3 && s.stats.losses === 1 && s.stats.draws === 1 && s.stats.streak === 1 && s.stats.bestStreak === 2 && s.stats.reps === 100 && s.stats.bravo === 5 && s.stats.vsBots === 5 && s.stats.byFormat.sprint.bestScore === 21);
  check('the order of the rows does not matter', replayStanding([...list].reverse()).elo === s.elo && replayStanding([...list, list[2]!]).games === 5);
  const online = record('win', 1000, { opponent: { kind: 'human', id: 'p-77', name: 'eisenfuchs', elo: 1000 }, serverDelta: 13 });
  check('an online duel takes the change of the server', replayStanding([...list, online]).elo === s.elo + 13 && replayStanding([...list, online]).stats.vsHumans === 1);
  const friendly = record('win', 1000, { ranked: false });
  const cheat = record('win', 1000, { flagged: true });
  check('unrated and flagged duels leave the rating alone but stay in the history', replayStanding([...list, friendly, cheat]).elo === s.elo && replayStanding([...list, friendly, cheat]).stats.played === 7);
  const climb = Array.from({ length: 30 }, () => record('win', 1400));
  const top = replayStanding(climb);
  const fall = replayStanding([...climb, ...Array.from({ length: 30 }, () => record('loss', 800))]);
  check('the peak is remembered after falling', fall.elo < top.elo && fall.peakElo === top.peakElo && fall.peakStep === top.peakStep && fall.step < top.step);
}

// ---------------------------------------------------------------- Bravo
console.log('\nBravo rule');
{
  const rep = (atMs: number, over: Partial<BravoRep> = {}): BravoRep => ({ valid: true, minElbow: 84, topElbow: 164, bodyAngle: 176, durationMs: 1600, atMs, ...over });
  const run = (reps: BravoRep[], cap = BRAVO_RULES.cap) => {
    let state = newBravoState();
    const flags: boolean[] = [];
    for (const r of reps) {
      const verdict = judgeBravo(state, r, bravoRulesFor(cap));
      state = verdict.state;
      flags.push(verdict.bravo);
    }
    return { flags, state };
  };
  const perfect = Array.from({ length: 30 }, (_, i) => rep((i + 1) * 1800));
  const clean = run(perfect);
  const firsts = clean.flags.map((f, i) => (f ? i + 1 : 0)).filter(Boolean);
  check('perfect form: the first Bravo comes with the 5th repetition, then every 5th', firsts[0] === 5 && firsts[1] === 10 && firsts[2] === 15, firsts.join(','));
  check('never more than the cap', clean.state.bonuses === BRAVO_RULES.cap && run(perfect, 2).state.bonuses === 2);
  const quick = run(Array.from({ length: 30 }, (_, i) => rep((i + 1) * 1000, { durationMs: 950 })));
  const gaps = quick.flags.map((f, i) => (f ? (i + 1) * 1000 : 0)).filter(Boolean);
  check('at least 8 s between two extras, even when repetitions are quick', gaps.every((t, i) => i === 0 || t - gaps[i - 1]! >= 8000) && gaps.length >= 2, gaps.join(','));
  const judge = (over: Partial<BravoRep>) => judgeBravo({ validCount: 9, durations: [1600, 1600, 1650, 1550], bonuses: 0 }, rep(20_000, over));
  check('a clean tenth repetition earns it', judge({}).bravo && judge({}).clean);
  check('not deep enough: no Bravo', !judge({ minElbow: 97 }).bravo && judge({ minElbow: 97 }).misses.includes('depth'));
  check('arms not straight at the top: no Bravo', judge({ topElbow: 146 }).misses.includes('lockout'));
  check('sagging or piked body: no Bravo', judge({ bodyAngle: 166 }).misses.includes('bodyLine'));
  check('body line not seen: no Bravo', judge({ bodyAngle: undefined }).misses.includes('bodyUnseen'));
  check('uneven tempo: no Bravo', judge({ durationMs: 2400 }).misses.includes('tempo') && judge({ durationMs: 700 }).misses.includes('tempo'));
  check('invalid and hand-added repetitions never count', !judge({ valid: false }).bravo && !judge({ manual: true }).bravo && judge({ valid: false }).state.validCount === 9);
  check('the tempo needs a few repetitions first', judgeBravo(newBravoState(), rep(1500)).misses.includes('history'));
  check('a good repetition for the boss fights is a little looser', isCleanRep(rep(0, { minElbow: 94, bodyAngle: undefined, durationMs: 3000 })) && !isCleanRep(rep(0, { minElbow: 104 })) && !isCleanRep(rep(0, { manual: true })));
  check('rated duels use the strict counter without auto end', RANKED_COUNTER.depthAngle === 100 && RANKED_COUNTER.autoEnd === false);
}

// ---------------------------------------------------------------- Plausibility
console.log('\nPlausibility');
{
  const even = (n: number, gap: number, jitter = 40) => Array.from({ length: n }, (_, i) => Math.round((i + 1) * gap + (i % 2 ? jitter : -jitter)));
  const issues = (times: number[], extra: Partial<{ reps: number; bravoTimes: number[]; durationMs: number }> = {}) => checkRun({ repTimes: times, reps: times.length, durationMs: 60_000, ...extra }).issues;
  check('a normal sprint is fine', checkRun({ repTimes: even(28, 2000), reps: 28, durationMs: 60_000 }).ok);
  check('a world class minute is fine', checkRun({ repTimes: even(80, 740), reps: 80, durationMs: 60_000 }).ok);
  check('repetitions closer than the minimum gap are refused', issues(even(20, 300)).includes('tooFast'));
  check('too many in ten seconds are refused', issues(even(140, 425, 0).map((t, i) => t + (i % 3))).includes('tooManyInWindow'));
  check('more than 100 in a minute is refused', issues(even(110, 540)).includes('tooManyPerMinute'));
  check('count and times must match', issues(even(20, 2000), { reps: 25 }).includes('countMismatch'));
  check('times must be in order and inside the duel', issues([1000, 3000, 2000]).includes('notInOrder') && issues([-5, 1000]).includes('beforeStart') && issues([1000, 70_000]).includes('afterEnd'));
  check('machine-even spacing is refused', issues(Array.from({ length: 20 }, (_, i) => (i + 1) * 1500)).includes('tooRegular'));
  check('nonsense numbers are refused', issues([1000, Number.NaN]).includes('notANumber'));
  const times = even(20, 2000);
  check('Bravo extras must belong to repetitions, keep 8 s apart and stay rare', issues(times, { bravoTimes: [times[4]!, times[9]!] }).length === 0 && issues(times, { bravoTimes: [times[4]!, times[6]!] }).includes('bravoTooClose') && issues(times, { bravoTimes: [1234] }).includes('bravoUnknownRep') && issues(even(8, 2000), { bravoTimes: [even(8, 2000)[1]!, even(8, 2000)[7]!] }).includes('bravoTooMany'));
  check('live updates: normal progress is fine', checkProgress({ tMs: 10_000, score: 8 }, { tMs: 11_000, score: 9 }).ok && checkProgress({ tMs: 10_000, score: 8 }, { tMs: 10_200, score: 10 }).ok);
  check('live updates: jumps and falling scores are refused', checkProgress({ tMs: 10_000, score: 8 }, { tMs: 11_000, score: 15 }).issues.includes('jump') && checkProgress({ tMs: 10_000, score: 8 }, { tMs: 11_000, score: 7 }).issues.includes('wentBackwards'));
  check('a total alone is checked against the time', checkTotal(70, 60_000).ok && !checkTotal(140, 60_000).ok && PLAUSIBILITY.minGapMs < 450);
}

// ---------------------------------------------------------------- Campaign
console.log('\nCampaign');
interface Fighter {
  name: string;
  /** Repetitions in a row when fresh, and the least after getting tired. */
  burst: number;
  minBurst: number;
  /** Seconds per repetition. */
  pace: number;
  /** Seconds of rest between bursts. */
  rest: number;
  clean: number;
}
const FIGHTERS: Fighter[] = [
  { name: 'beginner', burst: 7, minBurst: 3, pace: 2.0, rest: 18, clean: 0.2 },
  { name: 'solid', burst: 16, minBurst: 6, pace: 1.5, rest: 13, clean: 0.35 },
  { name: 'strong', burst: 32, minBurst: 12, pace: 1.15, rest: 9, clean: 0.5 },
  { name: 'elite', burst: 70, minBurst: 28, pace: 0.9, rest: 5, clean: 0.6 },
];

function fight(encounter: Encounter, f: Fighter, seed = 1) {
  const rnd = seededRandom(seed);
  let state = startFight(encounter);
  const events: FightEvent[] = [];
  let t = 0;
  let burst = f.burst;
  for (let guard = 0; guard < 400 && !fightOver(state); guard++) {
    for (let i = 0; i < burst && !fightOver(state) && state.status !== 'rest'; i++) {
      t += f.pace * 1000;
      const step = fightRep(state, t, rnd() < f.clean);
      state = step.state;
      events.push(...step.events);
    }
    if (fightOver(state)) break;
    // A granted break is used in full and brings some strength back; otherwise the fighter rests as long as needed.
    const granted = state.status === 'rest';
    t += granted ? state.restLeftMs : f.rest * 1000;
    const step = fightTick(state, t);
    state = step.state;
    events.push(...step.events);
    burst = granted ? Math.min(f.burst, burst + Math.ceil(f.burst / 3)) : Math.max(f.minBurst, burst - Math.ceil(f.burst / 6));
  }
  return { state, events, summary: fightSummary(state) };
}

check('8 bosses with rising life, 22 small rounds, 30 stages', BOSSES.length === 8 && CAMPAIGN.length === 30 && CAMPAIGN.filter((s) => s.kind === 'minion').length === 22 && BOSSES.every((b, i) => i === 0 || (b.hp > BOSSES[i - 1]!.hp && b.reward.funken > BOSSES[i - 1]!.reward.funken)));
check('boss 1 has about 20 life points, every boss has 2 or 3 phases', BOSSES[0]!.hp === 20 && BOSSES.every((b) => b.phases.length >= 2 && b.phases.length <= 3 && b.phases[0]!.fromPct === 1 && b.phases.every((p, i) => i === 0 || p.fromPct < b.phases[i - 1]!.fromPct)));
check('every chapter ends with its boss, small enemies come first', [1, 2, 3, 4, 5, 6, 7, 8].every((c) => { const stages = CAMPAIGN.filter((s) => s.chapter === c); return stages[stages.length - 1]!.bossId === `boss${c}` && stages.slice(0, -1).every((s) => s.kind === 'minion') && stages.length >= 3; }));
check('four kinds of small enemies, each used', Object.keys(MINIONS).length === 4 && Object.keys(MINIONS).every((k) => CAMPAIGN.some((s) => s.minion === k)));
check('every boss, phase and small enemy has its texts', BOSSES.every((b) => (arenaStory.bosses[b.id]?.story.length ?? 0) > 60 && b.phases.every((p) => !!arenaStory.phases[p.key])) && Object.values(MINIONS).every((m) => !!arenaStory.minions[m.id] && !!arenaStory.phases[m.encounter(1).phases[0]!.key]));
check('every title has a name', ARENA_TITLES.every((t) => !!arenaStory.titles[t.id]) && ARENA_TITLES.length === 8 + 5 + 10);

const reach = new Map<string, number>();
console.log('     fighter    bosses beaten (reps, clock, hearts left)');
for (const f of FIGHTERS) {
  let beaten = 0;
  const notes: string[] = [];
  for (const b of BOSSES) {
    const wins = [1, 2, 3, 4, 5].map((seed) => fight(b, f, seed));
    const won = wins.filter((w) => w.summary.won).length;
    if (won >= 3 && beaten === b.chapter - 1) beaten = b.chapter;
    const s = wins[0]!.summary;
    notes.push(`${b.chapter}:${won >= 3 ? 'won' : 'lost'}(${s.reps}, ${Math.round(s.clockMs / 1000)}s, ${s.heartsLeft})`);
  }
  reach.set(f.name, beaten);
  console.log(`     ${f.name.padEnd(9)}  ${beaten}   ${notes.join(' ')}`);
}
check('a beginner beats the first boss, with pauses', reach.get('beginner')! >= 1 && fight(BOSSES[0]!, FIGHTERS[0]!).summary.reps <= 24);
check('but not the middle of the campaign', reach.get('beginner')! <= 3, `beginner reaches boss ${reach.get('beginner')}`);
check('stronger fighters get further', reach.get('solid')! > reach.get('beginner')! && reach.get('strong')! > reach.get('solid')! && reach.get('elite')! >= reach.get('strong')!, [...reach.values()].join(' < '));
check('the last boss is really hard: only the best beat it', reach.get('elite') === 8 && reach.get('strong')! < 8 && reach.get('solid')! < 7);
check('the small rounds of a chapter are easier than its boss', CAMPAIGN.filter((s) => s.kind === 'minion').every((s) => s.encounter.hp < BOSSES[s.chapter - 1]!.hp));
check('a beginner clears all small rounds of the first two chapters', CAMPAIGN.filter((s) => s.kind === 'minion' && s.chapter <= 2).every((s) => fight(s.encounter, FIGHTERS[0]!).summary.won));
check('a solid fighter clears every small round up to chapter 5', CAMPAIGN.filter((s) => s.kind === 'minion' && s.chapter <= 5).every((s) => fight(s.encounter, FIGHTERS[1]!).summary.won));

{
  const b = BOSSES[0]!;
  let s = startFight(b);
  const seen: FightEvent[] = [];
  for (let i = 1; i <= 10; i++) {
    const step = fightRep(s, i * 2000);
    s = step.state;
    seen.push(...step.events);
  }
  check('one repetition is one damage; at half life the next phase starts with a break', s.hp === 10 && s.phase === 1 && s.status === 'rest' && seen.some((e) => e.type === 'phase' && e.restMs === 20_000));
  const rested = fightTick(s, 20_000 + 20_000).state;
  check('the break stops the fight clock', rested.status === 'fighting' && rested.clockMs === 20_000 && fightTick(s, 30_000).state.clockMs === 20_000);
  const doubled = fightRep(rested, 41_000, true);
  check('Glut: a clean repetition counts double', doubled.state.hp === 8 && doubled.events.some((e) => e.type === 'hit' && e.damage === 2));
  const early = fightRep(s, 25_000);
  check('starting again early ends the break', early.state.status === 'fighting' && early.state.hp === 9 && early.events.some((e) => e.type === 'restEnd'));
  const idle = fightTick(rested, 40_000 + 25_000 + 14_000 + 14_000);
  check('Hammerschlag: pausing past the grace costs a heart per strike', idle.events.filter((e) => e.type === 'strike').length === 3 && idle.state.status === 'lost' && idle.state.lostBy === 'hearts');
  const oneStrike = fightRep(fightTick(rested, 40_000 + 25_000).state, 66_000).state;
  check('a repetition resets the pause', oneStrike.hearts === 2 && fightTick(oneStrike, 66_000 + 24_000).state.hearts === 2);
  const slow = fightTick(startFight({ ...b, phases: [{ ...b.phases[0]!, graceMs: 1e9 }] }), 181_000);
  check('the time limit ends the fight', slow.state.status === 'lost' && slow.state.lostBy === 'time' && slow.events.some((e) => e.type === 'lost'));

  const knight = BOSSES[1]!;
  let k = startFight(knight);
  for (let i = 1; i <= 17; i++) k = fightRep(k, i * 1500).state;
  check('Rostritter: second phase reached at 45 %', k.phase === 1 && k.hp === 13);
  const healed = fightTick(k, 17 * 1500 + 20_000 + 14_000 + 6000 + 6000);
  check('Rostfraß: the boss heals during a long pause, but the phase stays', healed.state.hp === 16 && healed.state.phase === 1 && healed.events.filter((e) => e.type === 'heal').length === 3);
  const full = fightTick(startFight(BOSSES[3]!), 60_000);
  check('a full life bar has nothing to heal', full.state.hp === BOSSES[3]!.hp && full.events.every((e) => e.type !== 'heal'));

  const won = fight(b, FIGHTERS[3]!);
  check('stars: flawless and quick gives 3', won.summary.won && won.summary.stars === 3 && fightSummary(idle.state).stars === 0);

  // Progress
  let rows: CampaignRow[] = [];
  const view = () => campaignProgress(rows);
  check('at the start only the first stage is open', view()[0]!.status === 'open' && view().slice(1).every((p) => p.status === 'locked') && nextStage(rows)?.id === 'c1-m1');
  const lost = bookFight(undefined, 'c1-m1', fightSummary(idle.state), 100);
  check('a defeat is an attempt, nothing opens', !lost.firstClear && lost.row.attempts === 1 && lost.row.clearedAt === undefined);
  const first = bookFight(lost.row, 'c1-m1', { ...won.summary, stars: 2, clockMs: 30_000 }, 200);
  rows = [first.row];
  check('the first victory pays and opens the next stage', first.firstClear && first.row.clearedAt === 200 && first.row.attempts === 2 && view()[0]!.status === 'cleared' && view()[1]!.status === 'open' && nextStage(rows)?.id === 'c1-m2');
  const again = bookFight(first.row, 'c1-m1', { ...won.summary, stars: 3, clockMs: 21_000 }, 300);
  const worse = bookFight(again.row, 'c1-m1', fightSummary(idle.state), 400);
  check('replays never pay twice, best values only improve', !again.firstClear && again.row.stars === 3 && again.row.bestMs === 21_000 && again.row.clearedAt === 200 && worse.row.stars === 3 && worse.row.clearedAt === 200 && worse.row.attempts === 4);
}

// ---------------------------------------------------------------- League
console.log('\nLeague');
{
  check('ISO weeks: Monday to Sunday, the year turn follows the Thursday', isoWeekKey('2026-12-09') === '2026-W50' && isoWeekKey('2026-12-13') === '2026-W50' && isoWeekKey('2026-12-14') === '2026-W51' && isoWeekKey('2027-01-03') === '2026-W53' && isoWeekKey('2027-01-04') === '2027-W01' && isoWeekKey('2024-12-30') === '2025-W01');
  check('a week key gives its days back', weekDays('2026-W50').start === '2026-12-07' && weekDays('2026-W50').end === '2026-12-13' && weekDays('2027-W01').start === '2027-01-04' && previousWeekKey('2027-W01') === '2026-W53');
  const week = '2026-W50';
  const span = weekSpan(week);
  const set = (day: string, reps: number, exerciseId = 'pushup_std', over: Partial<SetLog> = {}): SetLog => ({ id: `${day}-${reps}-${exerciseId}`, createdAt: 1, updatedAt: 1, day: day as DayKey, at: 1, exerciseId, reps, source: 'tap', ...over });
  const sets = [set('2026-12-06', 50), set('2026-12-07', 20), set('2026-12-10', 30, 'pushup_knee'), set('2026-12-13', 12, 'pushup_std', { source: 'camera', validReps: 10 }), set('2026-12-11', 40, 'squat'), set('2026-12-14', 99)];
  check('own push-ups of the week: all push-up kinds, only that week, camera sets by valid repetitions', pushupsInWeek(sets, week) === 60);

  const bot = botById('b11')!;
  const points = Array.from({ length: 141 }, (_, i) => botWeekReps(bot, week, i / 140));
  check('a bot collects over the week: from zero, never down, with rest and training days', points[0] === 0 && points.every((p, i) => i === 0 || p >= points[i - 1]!) && points[140]! > 60 && new Set(points).size >= 4 && new Set(points).size < 100);
  check('the same week is the same on every device, another week differs', botWeekReps(bot, week, 1) === botWeekReps(botById('b11')!, week, 1) && BOTS.some((b) => botWeekReps(b, week, 1) !== botWeekReps(b, '2026-W51', 1)));
  const totals = (b: Bot) => mean(Array.from({ length: 40 }, (_, i) => botWeekReps(b, `2026-W${String(i + 1).padStart(2, '0')}`, 1)));
  check('stronger bots collect more per week', totals(botById('b40')!) > totals(botById('b25')!) * 2 && totals(botById('b25')!) > totals(botById('b11')!) * 1.5 && totals(botById('b11')!) > totals(botById('b01')!) && within(totals(botById('b11')!), 150, 320), `${Math.round(totals(botById('b01')!))} / ${Math.round(totals(botById('b11')!))} / ${Math.round(totals(botById('b40')!))}`);

  for (const tier of TIERS) {
    const field = leagueBots(tier.key);
    const own = field.filter((b) => stepForElo(b.elo) >= 0 && b.elo >= (tier.key === 'rost' ? 0 : tier.from) && (tier.to === undefined || b.elo < tier.to));
    if (field.length !== 11 || own.length < 4) check(`league ${tier.name} has 11 bots, the own tier first`, false, `${field.length} bots, ${own.length} of the tier`);
  }
  check('every league has 11 bots around the own tier', TIERS.every((t) => leagueBots(t.key).length === 11));

  const mid = localLeague({ weekKey: week, tier: 'bronze', myName: 'eisenfuchs', myReps: 150, nowMs: (span.startMs + span.endMs) / 2 });
  check('the table: 12 entries, sorted, places from 1', mid.size === 12 && mid.entries.every((e, i) => e.place === i + 1 && (i === 0 || e.reps <= mid.entries[i - 1]!.reps)) && mid.me?.name === 'eisenfuchs' && !mid.final && mid.endsInMs > 0 && mid.source === 'local');
  check('everyone but the player is marked as a bot', mid.entries.filter((e) => e.isBot).length === 11 && mid.entries.filter((e) => e.me).length === 1 && !mid.me!.isBot);
  const none = localLeague({ weekKey: week, tier: 'bronze', myName: 'x', myReps: 0, nowMs: span.endMs });
  const lots = localLeague({ weekKey: week, tier: 'bronze', myName: 'x', myReps: 5000, nowMs: span.endMs });
  check('more push-ups, better place; at the end the table is final', lots.me!.place === 1 && none.me!.place > 6 && lots.final && lots.funken === 120 && none.funken === 0);
  check('rewards by place', leagueReward(1, 12, 300) === 120 && leagueReward(2, 12, 300) === 80 && leagueReward(3, 12, 300) === 60 && leagueReward(6, 12, 300) === 25 && leagueReward(7, 12, 300) === 8 && leagueReward(1, 12, 0) === 0);
  check('a beginner in Bronze can reach the podium with a good week', localLeague({ weekKey: week, tier: 'bronze', myName: 'x', myReps: 420, nowMs: span.endMs }).me!.place <= 3);
  const local = weekResult(week, 'bronze', 5000);
  const server = weekResult(week, 'bronze', 5000, { place: 4, size: 30, reps: 4800, funken: 25 });
  check('a finished week: local table, or what the server says', local.place === 1 && local.funken === 120 && local.source === 'local' && server.place === 4 && server.size === 30 && server.funken === 25 && server.source === 'server');
  const world = rankLeague(week, 'gold', [{ id: 'p1', name: 'stahlmaus', reps: 300 }, { id: 'p2', name: 'eisenfuchs', reps: 420 }, { id: 'p3', name: 'amboss', reps: 420 }], 'p3', span.startMs + 1000);
  check('online: only real players, a tie goes to the player', world.entries.every((e) => !e.isBot) && world.me?.place === 1 && world.entries[2]!.name === 'stahlmaus' && world.source === 'server');
}

// ---------------------------------------------------------------- Rewards and titles
console.log('\nRewards');
{
  const day = (n: number) => `2026-12-${String(n).padStart(2, '0')}` as DayKey;
  const many = Array.from({ length: 12 }, () => record('win', 1000, { day: day(1) }));
  const paid = matchFunken(many);
  check(`only the first ${PAID_MATCHES_PER_DAY} duels of a day pay`, [...paid.values()].filter((v) => v > 0).length === PAID_MATCHES_PER_DAY && [...paid.values()].reduce((a, b) => a + b, 0) === PAID_MATCHES_PER_DAY * MATCH_FUNKEN.win);
  const mixed = [record('win', 1000, { day: day(2) }), record('loss', 1000, { day: day(2) }), record('draw', 1000, { day: day(3) }), record('win', 1000, { day: day(3), ranked: false }), record('loss', 1000, { day: day(3), result: { ...many[0]!.result, outcome: 'loss', me: { reps: 0, bravo: 0, score: 0 } } })];
  check('win 6, draw 4, loss 2; unrated duels and leaving at once pay nothing', [...matchFunken(mixed).values()].join(',') === '6,2,4,0,0');
  check('each new rank step pays once, a new tier pays extra', stepReward(START_STEP) === 0 && stepReward(START_STEP + 1) === 15 && stepReward(stepForElo(1200)) === 75 && rankFunken(START_STEP) === 0 && rankFunken(stepForElo(1200)) === 15 + 15 + 75 && rankFunken(TOP_STEP) > 1500);
  const rows: CampaignRow[] = [
    { id: 'c1-m1', createdAt: 1, updatedAt: 1, attempts: 1, stars: 2, clearedAt: 5 },
    { id: 'c1-boss', createdAt: 1, updatedAt: 1, attempts: 3, stars: 1, clearedAt: 9 },
    { id: 'c2-m1', createdAt: 1, updatedAt: 1, attempts: 2, stars: 0 },
  ];
  const total = arenaFunken({ matches: mixed, peakStep: START_STEP + 1, campaign: rows, weeks: [weekResult('2026-W50', 'bronze', 5000)] });
  check('the sum has four parts', total.matches === 12 && total.ranks === 15 && total.campaign === 5 + 40 && total.league === 120 && total.total === 12 + 15 + 45 + 120);
  const standing = replayStanding(Array.from({ length: 12 }, () => record('win', 1000)));
  const titles = earnedTitles(standing, rows, [weekResult('2026-W50', 'bronze', 5000)]);
  check('titles: beaten boss, reached tier, feats', titles.includes('boss1') && !titles.includes('boss2') && titles.includes('rank-silber') && !titles.includes('rank-gold') && titles.includes('wins-10') && titles.includes('streak-10') && titles.includes('league-first') && !titles.includes('wins-50'), titles.join(' '));
}

// ---------------------------------------------------------------- Nickname
console.log('\nNickname');
check('3 to 16 characters, letters, digits, dot, underscore, hyphen', nicknameIssue('eisenfuchs') === undefined && nicknameIssue('Zoë_07') === undefined && nicknameIssue('ab') === 'short' && nicknameIssue('a'.repeat(17)) === 'long');
check('no @, no reserved names, no bot names', nicknameIssue('max@mail.de') === 'chars' && nicknameIssue('Bot') === 'reserved' && nicknameIssue('Malik.B', BOTS.map((b) => b.name)) === 'reserved' && tidyNickname('  eisen  fuchs ') === 'eisen_fuchs');

// ---------------------------------------------------------------- Merge of two devices
console.log('\nMerge of two devices');
{
  const profile = (over: Partial<ArenaProfileRow>): ArenaProfileRow => ({ id: 'me', createdAt: 10, updatedAt: 10, nickname: '', leagueOptIn: false, title: '', elo: 1000, rankStep: START_STEP, peakElo: 1000, peakStep: START_STEP, games: 0, ...over });
  matchNo = 1000;
  const shared = [record('win', 1000, {}, 1000), record('loss', 1100, {}, 2000)];
  // Phone and tablet both play on after the last sync.
  const phoneOnly = [record('win', 1150, {}, 3000), record('win', 1200, {}, 5000)];
  const tabletOnly = [record('loss', 900, {}, 4000), record('win', 1000, { opponent: { kind: 'human', id: 'p-9', name: 'amboss', elo: 1000 }, serverDelta: 17 }, 6000)];
  const phoneMatches = [...shared, ...phoneOnly];
  const tabletMatches = [...shared, ...tabletOnly];
  const phone = { arenaMatches: phoneMatches, arenaProfile: [withStanding(profile({ nickname: 'eisenfuchs', updatedAt: 50 }), phoneMatches)], arenaCampaign: [] as CampaignRow[], arenaLeague: [] };
  const tablet = { arenaMatches: tabletMatches, arenaProfile: [withStanding(profile({ leagueOptIn: true, updatedAt: 80 }), tabletMatches)], arenaCampaign: [] as CampaignRow[], arenaLeague: [] };
  const a = mergeArena(phone, tablet);
  const b = mergeArena(tablet, phone);
  const all = replayStanding([...shared, ...phoneOnly, ...tabletOnly]);
  check('matches of both devices are kept, none twice', a.arenaMatches.length === 6 && new Set(a.arenaMatches.map((m) => m.id)).size === 6);
  check('Elo and rank are replayed from all matches, not taken from either device', a.arenaProfile[0]!.elo === all.elo && a.arenaProfile[0]!.games === 6 && a.arenaProfile[0]!.elo !== phone.arenaProfile[0]!.elo && a.arenaProfile[0]!.elo !== tablet.arenaProfile[0]!.elo, `phone ${phone.arenaProfile[0]!.elo}, tablet ${tablet.arenaProfile[0]!.elo}, merged ${all.elo}`);
  check('both devices arrive at the same rating', a.arenaProfile[0]!.elo === b.arenaProfile[0]!.elo && a.arenaProfile[0]!.rankStep === b.arenaProfile[0]!.rankStep && a.arenaProfile[0]!.updatedAt === b.arenaProfile[0]!.updatedAt);
  check('settings: the newer row wins, but a chosen nickname is not wiped by an empty one', a.arenaProfile[0]!.leagueOptIn === true && a.arenaProfile[0]!.nickname === 'eisenfuchs');
  check('the merged profile is newer than both, so every device takes it over', a.arenaProfile[0]!.updatedAt > 80);
  const twice = mergeArena(a, b);
  check('merging again changes nothing', JSON.stringify(twice.arenaProfile) === JSON.stringify(a.arenaProfile) && twice.arenaMatches.length === 6 && mergeArena(a, a).arenaProfile[0] === a.arenaProfile[0]);
  const late = { ...phoneOnly[0]!, serverDelta: 9, updatedAt: 1 };
  check('a copy that knows the server decision beats one that does not', mergeArena({ arenaMatches: [phoneOnly[0]!] }, { arenaMatches: [late] }).arenaMatches[0]!.serverDelta === 9 && mergeArena({ arenaMatches: [late] }, { arenaMatches: [phoneOnly[0]!] }).arenaMatches[0]!.serverDelta === 9);

  const x: CampaignRow = { id: 'c1-boss', createdAt: 5, updatedAt: 100, attempts: 4, stars: 1, clearedAt: 90, bestMs: 80_000 };
  const y: CampaignRow = { id: 'c1-boss', createdAt: 7, updatedAt: 60, attempts: 2, stars: 3, clearedAt: 55, bestMs: 61_000 };
  const z: CampaignRow = { id: 'c2-m1', createdAt: 7, updatedAt: 60, attempts: 1, stars: 0 };
  const camp = mergeCampaign([x], [y, z]);
  const boss = camp.find((r) => r.id === 'c1-boss')!;
  check('campaign: the maximum of both devices', boss.attempts === 4 && boss.stars === 3 && boss.clearedAt === 55 && boss.bestMs === 61_000 && camp.length === 2 && boss.updatedAt === 101);
  check('campaign: the same from both sides, and stable', JSON.stringify(mergeCampaign([y, z], [x]).find((r) => r.id === 'c1-boss')) === JSON.stringify(boss) && mergeCampaign(camp, [x])[0] === camp[0] && mergeCampaign([x], [x])[0] === x);
  const won = mergeCampaign([{ ...z, attempts: 3 }], [{ ...z, clearedAt: 70, stars: 2, updatedAt: 40 }])[0]!;
  check('a victory is never lost to a newer row without one', won.clearedAt === 70 && won.stars === 2 && won.attempts === 3);

  const weekA = { id: '2026-W49', createdAt: 5, updatedAt: 5, tier: 'bronze' };
  const weekB = { id: '2026-W49', createdAt: 9, updatedAt: 9, tier: 'silber', server: { place: 2, size: 40, reps: 300, funken: 80 } };
  const league = mergeArena({ arenaLeague: [weekA, { id: '2026-W48', createdAt: 1, updatedAt: 1, tier: 'bronze' }] }, { arenaLeague: [weekB] }).arenaLeague;
  check('league weeks: all are kept, the server result wins, the league joined first stays', league.length === 2 && league.find((w) => w.id === '2026-W49')!.server?.place === 2 && league.find((w) => w.id === '2026-W49')!.tier === 'bronze');

  // Through the real backup merge of the account sync.
  const backup = (arena: typeof phone, name: string): Backup => {
    const tables = emptyTables();
    tables.profile = [{ id: 'me', createdAt: 1, updatedAt: 1, name, onboardedAt: 5, trainingDays: [], equipment: [] } as never];
    Object.assign(tables, arena);
    return { app: 'stahlkoerper', schema: 1, createdAt: 1, tables, flags: {} };
  };
  const one = backup({ ...phone, arenaCampaign: [x] }, 'A');
  const two = backup({ ...tablet, arenaCampaign: [y, z] }, 'A');
  const merged = mergeBackups(one, two);
  const back = mergeBackups(two, one);
  check('the account sync carries the arena tables', merged.tables.arenaMatches.length === 6 && merged.tables.arenaProfile[0]!.elo === all.elo && merged.tables.arenaCampaign.length === 2 && merged.tables.arenaCampaign.find((r) => r.id === 'c1-boss')!.stars === 3);
  check('and both directions give the same data', sameData(merged, back) && sameData(back, merged) && !sameData(merged, one) && !sameData(merged, two));
  check('a merge of identical copies changes nothing', sameData(mergeBackups(merged, merged), merged) && sameData(mergeBackups(merged, back), merged));
  const old = backup(phone, 'A');
  delete (old.tables as Partial<typeof old.tables>).arenaMatches;
  delete (old.tables as Partial<typeof old.tables>).arenaProfile;
  delete (old.tables as Partial<typeof old.tables>).arenaCampaign;
  delete (old.tables as Partial<typeof old.tables>).arenaLeague;
  check('a copy from an older app version without arena tables loses nothing', mergeBackups(one, old).tables.arenaMatches.length === 4 && mergeBackups(one, old).tables.arenaProfile[0]!.elo === phone.arenaProfile[0]!.elo);
}

console.log(failed ? `\n${failed} check(s) FAILED` : '\nAll arena checks passed.');
if (failed) process.exit(1);
