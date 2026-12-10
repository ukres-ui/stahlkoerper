/** Checks the loot chests: determinism, no double pay, backup and sync. Run: npm run simulate:loot */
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
// Lines that version 1.3.0 wrote for its pet may still be in a log: they must neither cost nor pay anything.
const leftover: ShopEntry[] = [
  { id: 'pet:name:Funki', day: day(0), at: 1 },
  { id: 'pet:seen:3', day: day(1), at: 3 },
];
const old = computeFunken(new Map(), new Map(), 0, 0, [...leftover, ...log]);
check('old pet lines are harmless', old.earned === paid && old.spent === 0 && openedChests(leftover).size === 0 && boughtShieldsByDay(leftover).size === 0);
const phone = stamp({ log: [...leftover, ...open(chests.slice(0, 2), 100)], equipped: {} }, 10);
const tablet = stamp({ log: open(chests.slice(1), 900), equipped: {} }, 20);
const merged = (mergeBackups(phone, tablet).tables.profile[0] as { shop: ShopState }).shop.log;
check('after a sync every chest is open once and pays once', openedChests(merged).size === chests.length && openedFunken(merged) === paid, `${openedFunken(merged)} of ${paid}`);
const restored = parseImport(JSON.stringify(phone));
check('a backup file carries the opened chests', !('error' in restored) && openedChests((restored.tables.profile[0] as { shop: ShopState }).shop.log).size === 2);

console.log(failed ? `\n${failed} failed` : '\nall loot checks passed');
if (failed) process.exit(1);
