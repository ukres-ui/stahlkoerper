/**
 * The account: name and code give an address and a key (services/crypto.ts), the data is encrypted on the
 * phone and kept in step with a copy on the sync server (services/sync-engine.ts), automatically after changes.
 */
import { effect, signal, untracked } from '@preact/signals';
import { BACKUP_SCHEMA, parseImport, type Backup } from '../domain/backup';
import { deriveIdentity, type Identity } from '../services/crypto';
import { deleteRecovery, newRecoveryKey, readRecovery, recoveryIdentity, storeRecovery } from '../services/recovery';
import { describeError, runSync, type SyncResult, type SyncState } from '../services/sync-engine';
import { DEFAULT_SYNC_URL } from '../services/sync-config';
import { applyMerged, createBackup } from './backup';
import { db } from './db';
import { appData, foods, presets, storedBadges, templates } from './store';

export interface AccountInfo {
  name: string;
  id: string;
  syncedAt?: number;
  /** A recovery key was made for this account. */
  recovery: boolean;
}

export type SyncStatus = 'idle' | 'syncing' | 'offline' | 'error';

export const account = signal<AccountInfo | undefined>(undefined);
export const syncStatus = signal<SyncStatus>('idle');
export const syncUrl = signal(DEFAULT_SYNC_URL);
/** What went wrong in the last failed attempt (no secrets), shown next to the error so it can be told apart. */
export const lastDetail = signal('');

interface Stored {
  name: string;
  identity: Identity;
  state: SyncState;
  dirty: boolean;
  /** Address of the recovery note on the server, to be able to remove it later. */
  recoveryId?: string;
}

let stored: Stored | undefined;
let applying = false;
let running: Promise<SyncResult> | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
let lastRun = 0;

const save = () => (stored ? db.meta.put({ key: 'account', value: stored }) : db.meta.delete('account'));

function show() {
  account.value = stored ? { name: stored.name, id: stored.identity.id, syncedAt: stored.state.syncedAt, recovery: !!stored.recoveryId } : undefined;
}

const parse = (text: string): Backup | undefined => {
  const parsed = parseImport(text);
  if ('error' in parsed) return undefined;
  return { app: 'stahlkoerper', schema: BACKUP_SCHEMA, createdAt: Date.now(), tables: parsed.tables, flags: parsed.flags };
};

export const serverConfigured = () => syncUrl.value.trim().length > 0;

export async function setSyncUrl(url: string) {
  syncUrl.value = url.trim();
  await db.meta.put({ key: 'syncUrl', value: syncUrl.value });
}

async function run(mode: 'sync' | 'login' | 'create', who: Stored): Promise<SyncResult> {
  const changesBefore = changes;
  const { result, state, detail } = await runSync(
    {
      url: syncUrl.value,
      id: who.identity.id,
      key: who.identity.key,
      state: who.state,
      dirty: who.dirty,
      readLocal: createBackup,
      writeLocal: async (merged) => {
        applying = true;
        try {
          await applyMerged(merged);
        } finally {
          applying = false;
        }
      },
      parse,
    },
    mode,
  );
  if (result === 'unchanged' || result === 'pushed' || result === 'pulled' || result === 'merged' || result === 'created') {
    who.state = state;
    // Changes made while the round trip was running are not covered yet.
    who.dirty = changes !== changesBefore;
  }
  lastDetail.value = detail ?? '';
  return result;
}

/** One round trip now. Several calls at once share one. */
export function syncNow(): Promise<SyncResult> {
  if (!stored || !serverConfigured()) return Promise.resolve('none');
  running ??= (async () => {
    syncStatus.value = 'syncing';
    try {
      const result = await run('sync', stored!);
      syncStatus.value = result === 'offline' ? 'offline' : result === 'error' ? 'error' : 'idle';
      lastRun = Date.now();
      await save();
      show();
      return result;
    } finally {
      running = undefined;
    }
  })();
  return running;
}

function schedule(delay: number) {
  clearTimeout(timer);
  timer = setTimeout(() => void syncNow(), delay);
}

let changes = 0;

export type AccountOutcome = 'ok' | 'exists' | 'none' | 'offline' | 'error' | 'server' | 'wrongCode';

async function enter(mode: 'create' | 'login', name: string, code: string): Promise<AccountOutcome> {
  if (!serverConfigured()) return 'server';
  let identity: Identity;
  try {
    identity = await deriveIdentity(name, code);
  } catch (error) {
    lastDetail.value = describeError(error);
    return 'error';
  }
  const candidate: Stored = { name: name.trim().replace(/\s+/g, ' '), identity, state: { version: '0' }, dirty: true };
  const result = await run(mode, candidate);
  if (result === 'exists') return 'exists';
  if (result === 'none') return 'none';
  if (result === 'offline') return 'offline';
  if (result === 'error') return 'error';
  stored = candidate;
  await save();
  show();
  syncStatus.value = 'idle';
  return 'ok';
}

export const createAccount = (name: string, code: string) => enter('create', name, code);
export const loginAccount = (name: string, code: string) => enter('login', name, code);

/**
 * Makes a new recovery key for the logged-in account. Needs the code again (it is never stored), which also proves
 * that it is the right one. An older key stops working.
 */
export async function makeRecoveryKey(name: string, code: string): Promise<{ key: string } | { error: AccountOutcome }> {
  if (!stored || !serverConfigured()) return { error: 'server' };
  let identity: Identity;
  try {
    identity = await deriveIdentity(name, code);
  } catch {
    return { error: 'error' };
  }
  if (identity.id !== stored.identity.id) return { error: 'wrongCode' };
  const options = { url: syncUrl.value };
  if (stored.recoveryId) await deleteRecovery(options, stored.recoveryId);
  const key = newRecoveryKey();
  const recovery = await recoveryIdentity(key);
  const result = await storeRecovery(options, recovery, { name: name.trim().replace(/\s+/g, ' '), code });
  if (result !== 'ok') return { error: result };
  stored.recoveryId = recovery.id;
  await save();
  show();
  return { key };
}

/** Name and code from a recovery key, then logs in with them. */
export async function recoverAccount(key: string): Promise<{ outcome: AccountOutcome; name?: string; code?: string }> {
  if (!serverConfigured()) return { outcome: 'server' };
  let found;
  try {
    found = await readRecovery({ url: syncUrl.value }, await recoveryIdentity(key));
  } catch {
    return { outcome: 'error' };
  }
  if (found.result !== 'ok') return { outcome: found.result };
  const outcome = await loginAccount(found.note.name, found.note.code);
  return { outcome, name: found.note.name, code: found.note.code };
}

export async function logout() {
  clearTimeout(timer);
  stored = undefined;
  await save();
  show();
  syncStatus.value = 'idle';
}

/** Loads a saved login and keeps the data in step: after changes, when the app comes back, after a while. */
export async function startAccount() {
  const url = (await db.meta.get('syncUrl'))?.value;
  // The address built into the app wins: an old or mistyped one saved on the phone must not break the account.
  if (!DEFAULT_SYNC_URL && typeof url === 'string' && url) syncUrl.value = url;
  const saved = (await db.meta.get('account'))?.value as Stored | undefined;
  if (saved?.identity?.id && saved.identity.key) {
    stored = { ...saved, dirty: saved.dirty ?? true };
    show();
    schedule(1500);
  }
  effect(() => {
    // Everything the app shows is read here, so any change of the data lands in this effect.
    void [appData.value, storedBadges.value, foods.value, templates.value, presets.value];
    untracked(() => {
      if (applying) return;
      changes++;
      if (!stored) return;
      stored.dirty = true;
      schedule(4000);
    });
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && stored && Date.now() - lastRun > 20_000) void syncNow();
  });
  window.addEventListener('online', () => void syncNow());
  setInterval(() => {
    if (document.visibilityState === 'visible' && stored) void syncNow();
  }, 5 * 60_000);
}
