/**
 * The account: name and code give an address and a key (services/crypto.ts), the data is encrypted on the
 * phone and kept in step with a copy on the sync server (services/sync-engine.ts), automatically after changes.
 */
import { effect, signal, untracked } from '@preact/signals';
import { BACKUP_SCHEMA, parseImport, type Backup } from '../domain/backup';
import { describeError, isConnectionReason, reasonOf, type FailReason } from '../services/account-failure';
import { deriveSecrets, fromBase64, importDataKey, toBase64, type Identity } from '../services/crypto';
import { deleteRecovery, newRecoveryKey, readRecovery, recoveryIdentity, storeRecovery } from '../services/recovery';
import { runSync, type SyncResult, type SyncState } from '../services/sync-engine';
import { DEFAULT_SYNC_URL } from '../services/sync-config';
import { normalizeServerUrl } from '../services/sync-http';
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
/** Why the last attempt failed, for a text the user understands (i18n/account-errors.de.ts). */
export const lastReason = signal<FailReason | undefined>(undefined);
/** False when the login works but this phone could not store it: it is gone after the app is closed. */
export const loginSaved = signal(true);

function note(error: unknown): 'offline' | 'error' {
  const reason = reasonOf(error);
  lastReason.value = reason;
  lastDetail.value = describeError(error);
  return isConnectionReason(reason) ? 'offline' : 'error';
}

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

/** The raw key, only in memory and only as a way out for storages that cannot keep a CryptoKey. */
let keyBytes: Uint8Array | undefined;
let storeRawKey = false;

async function save(): Promise<void> {
  if (!stored) {
    await db.meta.delete('account');
    return;
  }
  if (!storeRawKey) {
    try {
      await db.meta.put({ key: 'account', value: stored });
      return;
    } catch (error) {
      // Some browsers refuse to put a CryptoKey into the database. The key then goes in as plain bytes.
      if (!keyBytes) throw error;
      storeRawKey = true;
    }
  }
  if (!keyBytes) throw new Error('no key to store');
  await db.meta.put({ key: 'account', value: { ...stored, identity: { id: stored.identity.id, raw: toBase64(keyBytes) } } });
}

/** Saves the login and remembers whether that worked. Never throws: the account itself is fine either way. */
async function persist(): Promise<void> {
  try {
    await save();
    loginSaved.value = true;
  } catch (error) {
    loginSaved.value = false;
    lastDetail.value = `storage: ${describeError(error)}`;
  }
}

function show() {
  account.value = stored ? { name: stored.name, id: stored.identity.id, syncedAt: stored.state.syncedAt, recovery: !!stored.recoveryId } : undefined;
}

const parse = (text: string): Backup | undefined => {
  const parsed = parseImport(text);
  if ('error' in parsed) return undefined;
  return { app: 'stahlkoerper', schema: BACKUP_SCHEMA, createdAt: Date.now(), tables: parsed.tables, flags: parsed.flags };
};

export const serverConfigured = () => syncUrl.value.trim().length > 0;

/** Stores the address as typed, repaired where possible (missing https://). Empty means: the built-in one. */
export async function setSyncUrl(url: string) {
  let value = url.trim();
  try {
    value = value ? normalizeServerUrl(value) : DEFAULT_SYNC_URL;
  } catch {
    /* kept as typed: using it then says clearly that the address is wrong */
  }
  syncUrl.value = value;
  try {
    await db.meta.put({ key: 'syncUrl', value });
  } catch {
    /* the address still works until the app is closed */
  }
}

async function run(mode: 'sync' | 'login' | 'create', who: Stored): Promise<SyncResult> {
  const changesBefore = changes;
  const { result, state, detail, reason } = await runSync(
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
  lastReason.value = reason;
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
      await persist();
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
  lastDetail.value = '';
  lastReason.value = undefined;
  if (!serverConfigured()) return 'server';
  try {
    const secrets = await deriveSecrets(name, code);
    const identity: Identity = { id: secrets.id, key: await importDataKey(secrets.keyBytes) };
    const candidate: Stored = { name: name.trim().replace(/\s+/g, ' '), identity, state: { version: '0' }, dirty: true };
    const result = await run(mode, candidate);
    if (result === 'exists') return 'exists';
    if (result === 'none') return 'none';
    if (result === 'offline') return 'offline';
    if (result === 'error') return 'error';
    stored = candidate;
    keyBytes = secrets.keyBytes;
    storeRawKey = false;
    await persist();
    show();
    syncStatus.value = 'idle';
    return 'ok';
  } catch (error) {
    // Nothing in here may leave the screen waiting forever: every failure ends as a result with a reason.
    return note(error);
  }
}

export const createAccount = (name: string, code: string) => enter('create', name, code);
export const loginAccount = (name: string, code: string) => enter('login', name, code);

/**
 * Makes a new recovery key for the logged-in account. Needs the code again (it is never stored), which also proves
 * that it is the right one. An older key stops working.
 */
export async function makeRecoveryKey(name: string, code: string): Promise<{ key: string } | { error: AccountOutcome }> {
  if (!stored || !serverConfigured()) return { error: 'server' };
  lastDetail.value = '';
  lastReason.value = undefined;
  try {
    const secrets = await deriveSecrets(name, code);
    if (secrets.id !== stored.identity.id) return { error: 'wrongCode' };
    const options = { url: syncUrl.value, onFailure: note };
    const key = newRecoveryKey();
    const recovery = await recoveryIdentity(key);
    // The new note first: if saving it fails, the key that exists keeps working.
    const result = await storeRecovery(options, recovery, { name: name.trim().replace(/\s+/g, ' '), code });
    if (result !== 'ok') return { error: result };
    const old = stored.recoveryId;
    stored.recoveryId = recovery.id;
    await persist();
    show();
    // Best effort: an old note that cannot be removed right now must not block the new key.
    if (old && old !== recovery.id) await deleteRecovery({ url: syncUrl.value }, old);
    return { key };
  } catch (error) {
    return { error: note(error) };
  }
}

/** Name and code from a recovery key, then logs in with them. */
export async function recoverAccount(key: string): Promise<{ outcome: AccountOutcome; name?: string; code?: string }> {
  if (!serverConfigured()) return { outcome: 'server' };
  lastDetail.value = '';
  lastReason.value = undefined;
  try {
    const found = await readRecovery({ url: syncUrl.value, onFailure: note }, await recoveryIdentity(key));
    if (found.result !== 'ok') return { outcome: found.result };
    const outcome = await loginAccount(found.note.name, found.note.code);
    return { outcome, name: found.note.name, code: found.note.code };
  } catch (error) {
    return { outcome: note(error) };
  }
}

export async function logout() {
  clearTimeout(timer);
  stored = undefined;
  keyBytes = undefined;
  storeRawKey = false;
  loginSaved.value = true;
  try {
    await save();
  } catch {
    /* logged out in memory; a storage that cannot be written has nothing saved anyway */
  }
  show();
  syncStatus.value = 'idle';
}

/** Loads a saved login and keeps the data in step: after changes, when the app comes back, after a while. */
export async function startAccount() {
  const url = (await db.meta.get('syncUrl'))?.value;
  // The address built into the app wins: an old or mistyped one saved on the phone must not break the account.
  if (!DEFAULT_SYNC_URL && typeof url === 'string' && url) {
    try {
      syncUrl.value = normalizeServerUrl(url);
    } catch {
      syncUrl.value = url;
    }
  }
  const saved = (await db.meta.get('account'))?.value as (Omit<Stored, 'identity'> & { identity?: { id?: string; key?: CryptoKey; raw?: string } }) | undefined;
  if (saved?.identity?.id) {
    let key = saved.identity.key;
    if (!key && typeof saved.identity.raw === 'string') {
      // Stored as plain bytes because this phone cannot keep a CryptoKey (see save).
      try {
        keyBytes = fromBase64(saved.identity.raw);
        key = await importDataKey(keyBytes);
        storeRawKey = true;
      } catch (error) {
        note(error);
      }
    }
    if (key) {
      stored = { ...saved, identity: { id: saved.identity.id, key }, dirty: saved.dirty ?? true };
      show();
      schedule(1500);
    }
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
