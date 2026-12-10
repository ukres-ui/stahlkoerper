/**
 * Recovery key for the account. It is a random key (120 bits) that opens a second, tiny encrypted note on the sync
 * server which holds name and code. Whoever has the key can read name and code, so it is as secret as the code itself.
 * Same server, same rules as the data: the server only sees an address and scrambled bytes.
 */
import { SyncFailure, isConnectionReason, reasonOf, step } from './account-failure';
import { deriveIdentity, open, seal, type Identity } from './crypto';
import { call, entryUrl, isEmptyEntry, readObject, statusFailure } from './sync-http';

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const KEY_CHARS = 24;
export const RECOVERY_ITERATIONS = 20_000;

/** Like XXXX-XXXX-XXXX-XXXX-XXXX-XXXX: easy to copy by hand, no letters that look alike. */
export function newRecoveryKey(): string {
  if (typeof crypto === 'undefined' || typeof crypto.getRandomValues !== 'function') throw new SyncFailure('insecure', 'no crypto');
  const bytes = crypto.getRandomValues(new Uint8Array(15));
  let value = 0;
  let bits = 0;
  let out = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
    value &= (1 << bits) - 1;
  }
  return out.match(/.{4}/g)!.join('-');
}

/** Forgives small typing habits: case, dashes and spaces, O instead of 0, I or L instead of 1. */
export function normalizeRecoveryKey(text: string): string {
  return text
    .toUpperCase()
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1')
    .replace(/[^0-9A-Z]/g, '');
}

export function isRecoveryKey(text: string): boolean {
  const key = normalizeRecoveryKey(text);
  return key.length === KEY_CHARS && [...key].every((c) => ALPHABET.includes(c));
}

export const recoveryIdentity = (key: string): Promise<Identity> => deriveIdentity('wiederherstellung', normalizeRecoveryKey(key), RECOVERY_ITERATIONS);

export interface RecoveryNote {
  name: string;
  code: string;
}

export type RecoveryResult = 'ok' | 'none' | 'offline' | 'error';

interface Options {
  url: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  /** Gets the reason of a failure ('offline' or 'error'), so the screen can explain it. */
  onFailure?: (error: unknown) => void;
}

function failed(options: Options, error: unknown): 'offline' | 'error' {
  options.onFailure?.(error);
  return isConnectionReason(reasonOf(error)) ? 'offline' : 'error';
}

export async function storeRecovery(options: Options, identity: Identity, note: RecoveryNote): Promise<RecoveryResult> {
  try {
    const response = await call(
      entryUrl(options.url, identity.id),
      { method: 'PUT', headers: { 'If-Match': '0', 'Content-Type': 'text/plain' }, body: await seal(identity.key, JSON.stringify(note)) },
      options,
    );
    if (!response.ok) throw statusFailure(response);
    return 'ok';
  } catch (error) {
    return failed(options, error);
  }
}

export async function readRecovery(options: Options, identity: Identity): Promise<{ result: 'ok'; note: RecoveryNote } | { result: Exclude<RecoveryResult, 'ok'> }> {
  try {
    const response = await call(entryUrl(options.url, identity.id), { headers: { Accept: 'application/json' } }, options);
    if (response.status === 404) {
      if (await isEmptyEntry(response)) return { result: 'none' };
      throw new SyncFailure('answer', 'status 404, no sync server');
    }
    if (!response.ok) throw statusFailure(response);
    const body = await readObject(response);
    if (typeof body.blob !== 'string') throw new SyncFailure('answer', 'no blob');
    const note = (await step('unreadable', async () => JSON.parse(await open(identity.key, body.blob as string)) as unknown)) as Partial<RecoveryNote> | null;
    if (!note || typeof note.name !== 'string' || typeof note.code !== 'string') throw new SyncFailure('unreadable', 'no recovery note');
    return { result: 'ok', note: { name: note.name, code: note.code } };
  } catch (error) {
    return { result: failed(options, error) };
  }
}

/** Removes an older recovery note, so a lost old key stops working. */
export async function deleteRecovery(options: Options, id: string): Promise<RecoveryResult> {
  try {
    const response = await call(entryUrl(options.url, id), { method: 'DELETE' }, options);
    if (!response.ok && response.status !== 404) throw statusFailure(response);
    return 'ok';
  } catch (error) {
    return failed(options, error);
  }
}
