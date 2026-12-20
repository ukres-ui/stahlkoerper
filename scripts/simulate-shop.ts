/** Checks Funken, flame levels, the shop rules, shields in the streak, the merge of purchases, recipes, goals and the collection. Run: npm run simulate:shop */
import { readFileSync } from 'node:fs';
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
  ownedIds,
  tierFor,
} from '../src/domain/shop';
import { LOOK_BENCHES, collection, forgedItems, isForged, lookItems, recipes, shopItems } from '../src/domain/shop-collection';
import { NO_WISH, currentWish, daysToEarn, funkenPerDay, pickGoal, wishMarker } from '../src/domain/shop-goal';
import { shopV3 } from '../src/i18n/shop.v3.de';
import type { DayKey, ShopSlot, ShopState } from '../src/domain/types';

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
// The same look bought on two phones at different times: both lines stay, but the look is paid only once.
const goldPrice = ITEMS.find((i) => i.id === 'accent-gold')!.price;
const twice = mergeShop({ log: [{ id: 'accent-gold', day: day(1), at: 11 }], equipped: {} }, { log: [{ id: 'accent-gold', day: day(2), at: 12 }], equipped: {} })!;
check('a look bought on both phones is paid once', twice.log.length === 2 && computeFunken(xp, streakDays, 30, 30, twice.log).spent === goldPrice);
check('shields bought twice are paid twice', computeFunken(xp, streakDays, 30, 30, [{ id: 'shield', day: day(1), at: 1 }, { id: 'shield', day: day(1), at: 2 }]).spent === shield.price * 2);
check('nothing on both sides stays nothing', mergeShop(undefined, undefined) === undefined);

// ---------------------------------------------------------------------------------------------------------------------
// The shop of the first version: ids and prices are frozen, because the balance of every saved purchase log is computed
// from them. New things may be added, these 21 never change.
const FROZEN: Record<string, number> = {
  shield: 60,
  'accent-steel': 120, 'accent-mint': 120, 'accent-violet': 120, 'accent-rose': 120, 'accent-gold': 300,
  'flame-blue': 200, 'flame-green': 200, 'flame-violet': 200, 'flame-white': 350,
  'confetti-sparks': 100, 'confetti-stars': 150, 'confetti-hearts': 150, 'confetti-gold': 250,
  'title-smith': 80, 'title-ironfist': 150, 'title-unstoppable': 300, 'title-legend': 600,
  'sound-arcade': 150, 'sound-soft': 150, 'sound-forge': 200,
};
check('all 21 old ids still exist with their old price', Object.entries(FROZEN).every(([id, price]) => ITEMS.find((i) => i.id === id)?.price === price));
check('old things keep their slot (shield none, others by prefix)', Object.keys(FROZEN).every((id) => { const item = ITEMS.find((i) => i.id === id)!; return id === 'shield' ? !item.slot : item.slot === id.slice(0, id.indexOf('-')); }));
check('old things are no recipes', Object.keys(FROZEN).every((id) => !ITEMS.find((i) => i.id === id)!.requires));
const oldLog = Object.keys(FROZEN).map((id, i) => ({ id, day: day(1), at: i + 1 }));
const oldSpent = computeFunken(xp, streakDays, 30, 30, oldLog).spent;
check('a log of the old shop is still worth the same (sum of the frozen prices)', oldSpent === Object.values(FROZEN).reduce((a, b) => a + b, 0), `${oldSpent}`);
check('ids are unique and prefixed by their kind', new Set(ITEMS.map((i) => i.id)).size === ITEMS.length && ITEMS.every((i) => !i.slot || i.id.startsWith(`${i.slot}-`)));

// Recipes
const forged = forgedItems();
check('there are recipes, all with exactly two ingredients', forged.length >= 6 && forged.every((i) => i.requires?.length === 2));
check('ingredients exist, are plain looks of the same kind and differ', forged.every((i) => { const [a, b] = i.requires!.map((id) => ITEMS.find((x) => x.id === id)); return !!a && !!b && a !== b && a.slot === i.slot && b.slot === i.slot && !isForged(a) && !isForged(b); }));
check('every recipe pays less than the sum of its ingredients (forging is a reward, not a tax)', forged.every((i) => i.price < i.requires!.reduce((n, id) => n + ITEMS.find((x) => x.id === id)!.price, 0)));
check('the shop never lists a forged thing', LOOK_BENCHES.every((b) => shopItems(b).every((i) => !isForged(i))) && shopItems('shield').length === 1);
const indigo = forged.find((i) => i.id === 'accent-indigo')!;
check('a recipe is locked without its ingredients, however rich the player is', canBuy(undefined, indigo.id, 99999, 0) === 'locked');
const oneOnly: ShopState = { log: [{ id: 'accent-steel', day: day(1), at: 1 }], equipped: {} };
check('one ingredient is not enough', canBuy(oneOnly, indigo.id, 99999, 0) === 'locked');
const both: ShopState = { log: [{ id: 'accent-steel', day: day(1), at: 1 }, { id: 'accent-violet', day: day(1), at: 2 }], equipped: {} };
check('both ingredients and enough Funken: ok', canBuy(both, indigo.id, indigo.price, 0) === 'ok');
check('both ingredients, too few Funken: poor', canBuy(both, indigo.id, indigo.price - 1, 0) === 'poor');
const after: ShopState = { log: [...both.log, { id: indigo.id, day: day(2), at: 3 }], equipped: { accent: indigo.id } };
check('a forged thing cannot be forged twice and stays worn', canBuy(after, indigo.id, 99999, 0) === 'owned' && equippedId(after, 'accent') === indigo.id);
check('the ingredients stay owned after forging', ownedIds(after).has('accent-steel') && ownedIds(after).has('accent-violet'));
check('forging costs its price once (the log line is an ordinary purchase)', computeFunken(xp, streakDays, 30, 30, after.log).spent === 120 + 120 + indigo.price);
const states = recipes(after, 100);
check('recipe states: done, ready, poor and locked are told apart', states.find((r) => r.item.id === indigo.id)!.state === 'done' && recipes(both, 9999).find((r) => r.item.id === indigo.id)!.state === 'ready' && recipes(both, 5).find((r) => r.item.id === indigo.id)!.state === 'poor' && recipes(undefined, 9999).every((r) => r.state === 'locked'));
check('recipes list ready ones first and finished ones last', (() => { const l = recipes(after, 9999); return l.at(-1)!.state === 'done' && l[0]!.state !== 'done'; })());
check('equipping a forged thing from another phone is kept by the merge', mergeShop(after, oneOnly)!.equipped.accent === indigo.id && mergeShop(after, oneOnly)!.log.length === 3);

// The goal (a free line in the log, like the loot chests)
const w1 = wishMarker('accent-gold', day(1), 10);
check('a wish line costs nothing and is no purchase', computeFunken(xp, streakDays, 30, 30, [w1]).spent === 0 && !ownedIds({ log: [w1], equipped: {} }).has('accent-gold'));
check('the wish is read from the newest line', currentWish({ log: [w1, wishMarker('flame-white', day(1), 20)], equipped: {} })?.id === 'flame-white');
check('the wish can be cleared by a newer line', currentWish({ log: [w1, wishMarker(undefined, day(1), 20)], equipped: {} }) === undefined && wishMarker(undefined, day(1), 1).id === `wish:${NO_WISH}`);
check('an owned or unknown wish counts as none', currentWish({ log: [w1, { id: 'accent-gold', day: day(1), at: 11 }], equipped: {} }) === undefined && currentWish({ log: [{ id: 'wish:nope', day: day(1), at: 1 }], equipped: {} }) === undefined);
check('the wish of two phones merges, the newer one wins', currentWish(mergeShop({ log: [wishMarker('title-legend', day(2), 30)], equipped: {} }, { log: [w1], equipped: {} }))?.id === 'title-legend');
check('a wish does not disturb the shield count or the chest markers', boughtShieldsByDay([w1, { id: 'chest:welcome', day: day(1), at: 3 }]).size === 0);
const goalNone = pickGoal(undefined, 0)!;
check('without a wish the goal is the cheapest look that is out of reach', goalNone.source === 'next' && goalNone.item.id === 'title-rookie' && goalNone.missing === 50 && goalNone.ratio === 0);
check('the goal never suggests a recipe by itself', ![0, 50, 100, 500, 2000].some((b) => isForged(pickGoal(oneOnly, b)?.item ?? { id: '', price: 0 })));
check('goal progress is balance over price', pickGoal(undefined, 25)!.ratio === 0.5);
const rich = pickGoal(undefined, 99999)!;
check('with everything affordable the goal is the most valuable look', rich.source === 'ready' && rich.missing === 0 && rich.item.id === 'title-legend', rich.item.id);
check('a wished recipe shows what is missing', pickGoal({ log: [wishMarker('accent-indigo', day(1), 5)], equipped: {} }, 50)!.blockedBy.length === 2);
const everything: ShopState = { log: ITEMS.filter((i) => i.slot).map((i, n) => ({ id: i.id, day: day(1), at: n + 1 })), equipped: {} };
check('with every look owned there is no goal and the collection is complete', pickGoal(everything, 0) === undefined && collection(everything).owned === collection(everything).total);
const perDay = new Map<DayKey, number>([[day(0), 14], [day(-1), 14], [day(-2), 14]]);
check('pace is Funken per day over two weeks, days off count as zero', funkenPerDay(perDay, day(0)) === 3, `${funkenPerDay(perDay, day(0))}`);
check('days to earn round up and stay silent without a pace', daysToEarn(7, 3) === 3 && daysToEarn(0, 3) === undefined && daysToEarn(100, 0.4) === undefined);

// The collection
const looks = ITEMS.filter((i) => i.slot);
const count = collection(undefined);
check('the collection counts every look once and starts empty', count.total === looks.length && count.owned === 0 && count.benches.reduce((n, b) => n + b.total, 0) === looks.length);
check('every kind has several things', LOOK_BENCHES.every((b) => lookItems(b).length >= 3));
check('shop things plus forged things are all the looks', LOOK_BENCHES.reduce((n, b) => n + shopItems(b).length, 0) + forged.length === looks.length);
const some = collection({ log: [{ id: 'accent-mint', day: day(1), at: 1 }, { id: 'title-smith', day: day(1), at: 2 }, { id: 'chest:welcome', day: day(1), at: 3 }], equipped: {} });
check('owned looks are counted per kind, markers are not', some.owned === 2 && some.benches.find((b) => b.bench === 'accent')!.owned === 1 && some.benches.find((b) => b.bench === 'title')!.owned === 1);

// Texts and colours: everything sold has a name, a colour and a rule that paints the app with it
const css = readFileSync('src/ui/design/shop.css', 'utf8');
check('every thing has a name', ITEMS.every((i) => !!shopV3.names[i.id]));
check('every kind has a hint', (['shield', ...LOOK_BENCHES] as const).every((b) => !!shopV3.benchHint[b] && !!shopV3.bench[b] && !!shopV3.benchPlural[b]));
const accents = ITEMS.filter((i) => i.slot === 'accent').map((i) => i.id.slice(7));
const flames = ITEMS.filter((i) => i.slot === 'flame').map((i) => i.id.slice(6));
check('every app colour has a swatch and a rule for the root', accents.every((n) => css.includes(`[data-ac='${n}']`) && css.includes(`:root[data-accent='${n}'][data-theme]`)), accents.filter((n) => !css.includes(`[data-ac='${n}']`) || !css.includes(`:root[data-accent='${n}']`)).join());
check('every flame colour has a swatch and a rule for the root', flames.every((n) => css.includes(`[data-fl='${n}']`) && css.includes(`:root[data-flame='${n}']`)), flames.filter((n) => !css.includes(`[data-fl='${n}']`) || !css.includes(`:root[data-flame='${n}']`)).join());
check('the colour a thing paints with is the id without its kind (what effects.ts puts on the root)', ([['accent', 'accent-indigo', 'indigo'], ['flame', 'flame-royal', 'royal']] as const).every(([slot, id, name]) => equippedId({ log: [{ id, day: day(1), at: 1 }], equipped: { [slot]: id } as Partial<Record<ShopSlot, string>> }, slot).replace(`${slot}-`, '') === name));
check('the streak flame on Heute is painted with the flame colour', css.includes('.hd-streak svg') && css.includes('.hd-streak.lit'));

const profileBackup = (shopState: ShopState, at: number): Backup => {
  const tables = emptyTables();
  tables.profile = [{ id: 'me', createdAt: 1, updatedAt: at, name: 'Alex', onboardedAt: 5, shop: shopState } as never];
  tables.sets = [{ id: `s${at}`, createdAt: at, updatedAt: at } as never];
  return { app: 'stahlkoerper', schema: 1, createdAt: 1, tables, flags: {} };
};
const result = mergeBackups(profileBackup(a, 10), profileBackup(b, 20));
const outShop = (result.tables.profile[0] as { shop?: ShopState }).shop;
check('the sync merge keeps the purchases of the older profile too', outShop?.log.length === 3 && outShop.equipped.accent === 'accent-mint');

console.log(failed ? `\n${failed} FAILED` : '\nall shop checks passed');
process.exit(failed ? 1 : 0);
