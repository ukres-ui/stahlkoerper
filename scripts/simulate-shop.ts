/** Checks Funken, flame levels, the shop rules, shields in the streak and the merge of purchases. Run: npm run simulate:shop */
import { emptyTables, type Backup } from '../src/domain/backup';
import { addDays } from '../src/domain/dates';
import { mergeBackups } from '../src/domain/sync';
import { computeStreak } from '../src/domain/streak';
import {
  ITEMS,
  MAX_SHIELDS_HELD,
  MILESTONE_BONUS,
  TIERS,
  boughtShieldsByDay,
  canBuy,
  computeFunken,
  computeWeekStreak,
  equippedId,
  mergeShop,
  nextTier,
  tierFor,
} from '../src/domain/shop';
import type { DayKey, ShopState } from '../src/domain/types';

let failed = 0;
const check = (name: string, ok: boolean, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? `  (${detail})` : ''}`);
};

// Flame levels
check('streak 0 to 2 is Glut', tierFor(0).id === 'ember' && tierFor(2).id === 'ember');
check('3 days is Flamme, 6 still Flamme', tierFor(3).id === 'flame' && tierFor(6).id === 'flame');
check('7, 14, 30, 60 switch the level', tierFor(7).id === 'fire' && tierFor(14).id === 'blaze' && tierFor(30).id === 'whitehot' && tierFor(60).id === 'forge' && tierFor(400).id === 'forge');
check('next level is shown, none above the top', nextTier(5)?.id === 'fire' && nextTier(60) === undefined);
check('multipliers only grow', TIERS.every((t, i) => i === 0 || t.mult > TIERS[i - 1]!.mult && t.from > TIERS[i - 1]!.from));
check('every tier start is a bonus milestone', TIERS.slice(1).every((t) => MILESTONE_BONUS.some(([d]) => d === t.from)));

// Funken
const day = (n: number) => addDays('2026-03-02' as DayKey, n);
const xp = new Map<DayKey, number>([[day(0), 80], [day(1), 80], [day(2), 79]]);
const streakDays = new Map<DayKey, number>([[day(0), 0], [day(1), 7], [day(2), 30]]);
const earned = computeFunken(xp, streakDays, 30, 30, []);
check('80 XP on the first day give 10 Funken', earned.byDay.get(day(0)) === 10);
check('the same effort at streak 7 pays more (x1.25 = 12)', earned.byDay.get(day(1)) === 12);
check('streak 30 pays x1.75 and rounds down (79 XP -> 17)', earned.byDay.get(day(2)) === 17);
const bonus = MILESTONE_BONUS.filter(([d]) => d <= 30).reduce((s, [, b]) => s + b, 0);
check('milestones up to the longest streak pay once', earned.milestoneBonus === bonus && earned.earned === 10 + 12 + 17 + bonus, `${earned.earned}`);
const shield = ITEMS.find((i) => i.id === 'shield')!;
const spent = computeFunken(xp, streakDays, 30, 30, [{ id: 'shield', day: day(3), at: 1 }, { id: 'shield', day: day(4), at: 2 }]);
check('purchases reduce the balance, never below zero', spent.spent === shield.price * 2 && spent.balance === Math.max(0, spent.earned - spent.spent));
check('nothing is earned without XP', computeFunken(new Map(), new Map(), 0, 0, []).balance === 0);

// Shop rules
const shop: ShopState = { log: [{ id: 'accent-mint', day: day(1), at: 5 }], equipped: { accent: 'accent-mint' } };
check('buying works with enough Funken', canBuy(undefined, 'shield', shield.price, 0) === 'ok');
check('too few Funken', canBuy(undefined, 'shield', shield.price - 1, 0) === 'poor');
check('a look cannot be bought twice', canBuy(shop, 'accent-mint', 9999, 0) === 'owned');
check('shields are capped at three', canBuy(undefined, 'shield', 9999, MAX_SHIELDS_HELD) === 'maxShields' && canBuy(undefined, 'shield', 9999, MAX_SHIELDS_HELD - 1) === 'ok');
check('unknown items are refused', canBuy(undefined, 'nope', 9999, 0) === 'unknown');
check('equipped look is returned, default otherwise', equippedId(shop, 'accent') === 'accent-mint' && equippedId(shop, 'flame') === 'default' && equippedId(undefined, 'sound') === 'default');
check('an equipped look that is not owned falls back to default', equippedId({ log: [], equipped: { accent: 'accent-gold' } }, 'accent') === 'default');
check('every item has a unique id and a price', new Set(ITEMS.map((i) => i.id)).size === ITEMS.length && ITEMS.every((i) => i.price > 0));

// Shields from the shop in the streak
const plan = {
  trainingDaysHistory: [{ from: day(-30), days: [0, 1, 2, 3, 4, 5, 6] as never }],
  vacations: [],
  overrides: {},
  programStart: day(-30),
};
const active = new Set<DayKey>([day(0), day(1), day(2), day(5)]);
const base = { activeDays: active, trainingDays: active, plan, today: day(5) };
const without = computeStreak(base);
check('without a bought shield two missed days break the streak', without.current === 1, `${without.current}`);
const withShield = computeStreak({ ...base, boughtShields: boughtShieldsByDay([{ id: 'shield', day: day(1), at: 1 }]) });
check('a bought shield carries the streak over both days', withShield.current === 4 && withShield.shields === 0, `${withShield.current}/${withShield.shields}`);
const late = computeStreak({ ...base, boughtShields: boughtShieldsByDay([{ id: 'shield', day: day(5), at: 1 }]) });
check('a shield bought after the break does not repair it', late.current === 1 && late.shields === 1, `${late.current}/${late.shields}`);
check('three shields at most come from weeks, two', computeStreak({ ...base, activeDays: new Set(Array.from({ length: 30 }, (_, i) => day(i - 25))), trainingDays: new Set(Array.from({ length: 30 }, (_, i) => day(i - 25))) }).shields === 2);

// Week streak
const trained = new Set<DayKey>();
for (let w = 0; w < 4; w++) for (const d of [0, 2, 4]) trained.add(addDays(day(0), -28 + w * 7 + d));
const weeks = computeWeekStreak(trained, plan, day(0));
check('four good weeks in a row', weeks.current === 4, `${weeks.current}`);
trained.delete(addDays(day(0), -14));
trained.delete(addDays(day(0), -12));
const broken = computeWeekStreak(trained, plan, day(0));
check('a weak week breaks it, the longest is kept', broken.current === 1 && broken.longest === 2, `${broken.current}/${broken.longest}`);
check('the running week never breaks it', computeWeekStreak(new Set(), plan, day(0)).current === 0);

// Merge of purchases across two phones
const a: ShopState = { log: [{ id: 'accent-mint', day: day(1), at: 5 }], equipped: { accent: 'accent-mint' } };
const b: ShopState = { log: [{ id: 'flame-blue', day: day(2), at: 9 }, { id: 'shield', day: day(2), at: 8 }], equipped: { flame: 'flame-blue' } };
const merged = mergeShop(b, a)!;
check('purchases of both phones are kept', merged.log.length === 3 && merged.log.map((e) => e.id).join() === 'accent-mint,shield,flame-blue');
check('equipment of both phones is kept', merged.equipped.accent === 'accent-mint' && merged.equipped.flame === 'flame-blue');
check('same purchase on both phones counts once', mergeShop(a, a)!.log.length === 1);
check('nothing on both sides stays nothing', mergeShop(undefined, undefined) === undefined);

const profileBackup = (shopState: ShopState, at: number): Backup => {
  const tables = emptyTables();
  tables.profile = [{ id: 'me', createdAt: 1, updatedAt: at, name: 'Philipp', onboardedAt: 5, shop: shopState } as never];
  tables.sets = [{ id: `s${at}`, createdAt: at, updatedAt: at } as never];
  return { app: 'stahlkoerper', schema: 1, createdAt: 1, tables, flags: {} };
};
const result = mergeBackups(profileBackup(a, 10), profileBackup(b, 20));
const outShop = (result.tables.profile[0] as { shop?: ShopState }).shop;
check('the sync merge keeps the purchases of the older profile too', outShop?.log.length === 3 && outShop.equipped.accent === 'accent-mint');

console.log(failed ? `\n${failed} FAILED` : '\nall shop checks passed');
process.exit(failed ? 1 : 0);
