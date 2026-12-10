/** Checks the Glutdrache and the loot chests: growth, mood, determinism, no double pay, backup and sync. Run: npm run simulate:pet */
import { emptyTables, parseImport, type Backup } from '../src/domain/backup';
import { addDays } from '../src/domain/dates';
import {
  CHEST_TABLE,
  CHEST_TITLES,
  LOOT_SINCE,
  SWAP_FUNKEN,
  earnedChests,
  needsSwap,
  openMarker,
  openedChests,
  openedFunken,
  rollChest,
  type Chest,
} from '../src/domain/loot';
import { STAGE_XP, cleanName, growth, growthXp, moodOf, nameMarker, readPet, seenMarker, stageForXp, type Stage } from '../src/domain/pet';
import { MAX_SHIELDS_HELD, boughtShieldsByDay, computeFunken, ownedIds } from '../src/domain/shop';
import { mergeBackups } from '../src/domain/sync';
import type { DayKey, ShopEntry, ShopState } from '../src/domain/types';
import type { XpEntry, XpReason } from '../src/domain/xp';

let failed = 0;
const check = (name: string, ok: boolean, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? `  (${detail})` : ''}`);
};

const day = (n: number) => addDays(LOOT_SINCE, n);
const xp = (n: number, amount: number, reason: XpReason): XpEntry => ({ day: day(n), amount, reason });

// Growth
check('food, weight, quests and badges do not feed the dragon', growthXp([xp(0, 10, 'food'), xp(0, 5, 'weight'), xp(0, 15, 'quest'), xp(0, 100, 'badge')]) === 0);
check('sets, workouts, cardio, records, challenge and rest do', growthXp((['reps', 'workout', 'cardio', 'record', 'challenge', 'regeneration'] as const).map((r) => xp(0, 10, r))) === 60);
check('stages switch exactly at their thresholds', STAGE_XP.every((from, i) => stageForXp(from) === i + 1 && (i === 0 || stageForXp(from - 1) === i)));
const young = growth([xp(0, 100, 'workout')], 1);
check('missing XP and trainings to the hatch', young.missing === STAGE_XP[1]! - 100 && young.trainingsToGo === 1 && !young.ready, `${young.missing}/${young.trainingsToGo}`);
const jump = growth([xp(0, 5000, 'workout')], 1);
check('a lot of history waits as one ceremony per stage', jump.stage === 1 && jump.ready && jump.next === 2 && jump.ratio === 1);
check('deleting entries never shrinks the dragon', growth([], 4).stage === 4 && growth([], 4).ratio === 0);
check('the last stage has nothing left to do', growth([xp(0, 99999, 'workout')], 5).ready === false && growth([], 5).missing === 0);

// A year of three trainings a week, to see the pace
const year: XpEntry[] = [];
for (let n = 0; n < 365; n++) if ([0, 2, 4].includes(n % 7)) year.push(xp(n, 100, 'workout'));
let seen: Stage = 1;
const reached: string[] = [];
for (let n = 0; n < 365; n++) {
  const soFar = year.filter((e) => e.day <= day(n));
  while (growth(soFar, seen).ready) {
    seen = (seen + 1) as Stage;
    reached.push(`stage ${seen} on day ${n}`);
  }
}
check('three trainings a week: hatched in the first week, grown within a year', seen === 5 && Number(reached[0]!.split(' ').pop()) < 7, reached.join(', '));

// Mood
const base = { stage: 3 as Stage, trainedToday: false, restDay: false, missed: 0, hour: 17 };
check('egg stays an egg', moodOf({ ...base, stage: 1, trainedToday: true }) === 'egg');
check('happy after training, even after missed days', moodOf({ ...base, trainedToday: true, missed: 5 }) === 'happy');
check('sleepy on rest days', moodOf({ ...base, restDay: true, missed: 2 }) === 'sleepy');
check('hungry, then cold after missed days', moodOf({ ...base, missed: 1 }) === 'hungry' && moodOf({ ...base, missed: 6 }) === 'cold');
check('asleep at night', moodOf({ ...base, hour: 23 }) === 'night' && moodOf({ ...base, hour: 3 }) === 'night');

// Name and stages in the log
const petLog: ShopEntry[] = [nameMarker('  Funki  ', day(0), 1), nameMarker('Ignis', day(1), 5), seenMarker(2, day(0), 2), seenMarker(3, day(1), 3)];
check('newest name and highest stage win', readPet(petLog).name === 'Ignis' && readPet(petLog).seen === 3 && readPet([...petLog].reverse()).name === 'Ignis');
check('names are trimmed and short', cleanName('   ') === '' && cleanName('  a   b ') === 'a b' && cleanName('x'.repeat(40)).length === 14);

// Chests earned
const history: XpEntry[] = [
  xp(-10, 200, 'workout'),
  xp(0, 80, 'workout'),
  xp(0, 30, 'reps'),
  xp(1, 12, 'reps'),
  xp(2, 20, 'reps'),
  xp(3, 15, 'quest'),
  xp(3, 15, 'quest'),
  xp(3, 15, 'quest'),
  xp(4, 15, 'quest'),
  xp(4, 15, 'quest'),
  xp(0, 60, 'challenge'),
];
const chests = earnedChests(history, day(6));
const ids = chests.map((c) => c.id);
check('one welcome chest, none for older history', ids.includes('welcome') && !ids.includes(`t:${day(-10)}`));
check('one training chest per day, from 20 XP on', ids.filter((i) => i === `t:${day(0)}`).length === 1 && ids.includes(`t:${day(2)}`) && !ids.includes(`t:${day(1)}`));
check('quest chest only for all three', ids.includes(`q:${day(3)}`) && !ids.includes(`q:${day(4)}`));
check('weekly challenge gives the week chest', ids.includes(`w:${LOOT_SINCE}`));
check('nothing without training, nothing from the future', earnedChests([], day(0)).length === 0 && !earnedChests(history, day(1)).some((c) => c.day > day(1)));

// Content
const sample = Array.from({ length: 4000 }, (_, i) => `t:${addDays('2027-01-01' as DayKey, i)}`).map(rollChest);
check('same chest, same content, always', ids.every((id) => JSON.stringify(rollChest(id)) === JSON.stringify(rollChest(id))));
check('training chests stay in their range', sample.every((l) => l.funken >= CHEST_TABLE.training.min && l.funken <= CHEST_TABLE.training.max));
const share = (type: string) => sample.filter((l) => l.bonus?.type === type).length / sample.length;
check('shields and titles are rare treats', Math.abs(share('shield') - CHEST_TABLE.training.shield) < 0.02 && Math.abs(share('title') - CHEST_TABLE.training.title) < 0.01, `${share('shield')} / ${share('title')}`);

// Opening and paying
const open = (list: readonly Chest[], at: number) => list.map((c, i) => openMarker(c.id, false, day(6), at + i));
const log = open(chests, 100);
const paid = chests.reduce((sum, c) => sum + rollChest(c.id).funken, 0);
check('closed chests pay nothing', openedFunken([]) === 0);
check('opened chests pay once, on top of training', computeFunken(new Map(), new Map(), 0, 0, log).earned === paid, `${paid}`);
check('the same chest twice pays once', openedFunken([...log, ...open(chests, 500)]) === paid);
check('chest lines cost nothing', computeFunken(new Map(), new Map(), 0, 0, log).spent === 0);
check('the welcome title is owned and can be worn', ownedIds({ log, equipped: {} }).has(CHEST_TITLES[0]));
const swapped = openMarker('welcome', true, day(0), 1);
check('a taken bonus is paid in Funken instead', openedFunken([swapped]) === rollChest('welcome').funken + SWAP_FUNKEN && !ownedIds({ log: [swapped], equipped: {} }).has(CHEST_TITLES[0]));
check('swap when shields are full or the title is owned', needsSwap({ funken: 1, bonus: { type: 'shield' } }, MAX_SHIELDS_HELD, MAX_SHIELDS_HELD, new Set()) && needsSwap(rollChest('welcome'), 0, 3, new Set([CHEST_TITLES[0]])) && !needsSwap({ funken: 1 }, 9, 3, new Set()));
const shieldChest = Array.from({ length: 200 }, (_, i) => `t:${addDays(LOOT_SINCE, i)}`).find((id) => rollChest(id).bonus?.type === 'shield')!;
const shields = boughtShieldsByDay([openMarker(shieldChest, false, day(2), 1), openMarker(shieldChest, false, day(3), 9), { id: 'shield', day: day(2), at: 3 }]);
check('a chest shield counts like a bought one, once', shields.get(day(2)) === 2 && !shields.has(day(3)));

// Backup and account sync
const stamp = (shop: ShopState, updatedAt: number): Backup => {
  const tables = emptyTables();
  tables.profile = [{ id: 'me', createdAt: 1, updatedAt, onboardedAt: 1, trainingDays: [0, 2, 4], equipment: [], shop } as never];
  return { app: 'stahlkoerper', schema: 1, createdAt: updatedAt, tables, flags: {} };
};
const phone = stamp({ log: [...petLog, ...open(chests.slice(0, 2), 100)], equipped: {} }, 10);
const tablet = stamp({ log: [...open(chests.slice(1), 900), seenMarker(4, day(2), 50)], equipped: {} }, 20);
const merged = (mergeBackups(phone, tablet).tables.profile[0] as { shop: ShopState }).shop.log;
check('after a sync every chest is open once and pays once', openedChests(merged).size === chests.length && openedFunken(merged) === paid, `${openedFunken(merged)} of ${paid}`);
check('the dragon keeps name and stage over both devices', readPet(merged).name === 'Ignis' && readPet(merged).seen === 4);
const restored = parseImport(JSON.stringify(phone));
check('a backup file carries the dragon', !('error' in restored) && readPet((restored.tables.profile[0] as { shop: ShopState }).shop.log).name === 'Ignis');

console.log(failed ? `\n${failed} failed` : '\nall pet checks passed');
if (failed) process.exit(1);
