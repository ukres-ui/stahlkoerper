/**
 * Recovery key for the account. It is a random key (120 bits) that opens a second, tiny encrypted note on the sync
 * server which holds name and code. Whoever has the key can read name and code, so it is as secret as the code itself.
 * Same server, same rules as the data: the server only sees an address and scrambled bytes.
 */
import { deriveIdentity, open, seal, type Identity } from './crypto';

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const KEY_CHARS = 24;
export const RECOVERY_ITERATIONS = 20_000;

/** Like XXXX-XXXX-XXXX-XXXX-XXXX-XXXX: easy to copy by hand, no letters that look alike. */
export function newRecoveryKey(): string {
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
}

const address = (url: string, id: string) => `${url.replace(/\/+$/, '')}/v1/${id}`;
const failed = (error: unknown): 'offline' | 'error' => (error instanceof TypeError ? 'offline' : 'error');

export async function storeRecovery(options: Options, identity: Identity, note: RecoveryNote): Promise<RecoveryResult> {
  const request = options.fetchImpl ?? fetch;
  try {
    const response = await request(address(options.url, identity.id), {
      method: 'PUT',
      headers: { 'If-Match': '0', 'Content-Type': 'text/plain' },
      body: await seal(identity.key, JSON.stringify(note)),
    });
    return response.ok ? 'ok' : 'error';
  } catch (error) {
    return failed(error);
  }
}

export async function readRecovery(options: Options, identity: Identity): Promise<{ result: 'ok'; note: RecoveryNote } | { result: Exclude<RecoveryResult, 'ok'> }> {
  const request = options.fetchImpl ?? fetch;
  try {
    const response = await request(address(options.url, identity.id), { headers: { Accept: 'application/json' } });
    if (response.status === 404) return { result: 'none' };
    if (!response.ok) return { result: 'error' };
    const body = (await response.json()) as { blob: string };
    const note = JSON.parse(await open(identity.key, body.blob)) as Partial<RecoveryNote>;
    if (typeof note.name !== 'string' || typeof note.code !== 'string') return { result: 'error' };
    return { result: 'ok', note: { name: note.name, code: note.code } };
  } catch (error) {
    return { result: failed(error) };
  }
}

/** Removes an older recovery note, so a lost old key stops working. */
export async function deleteRecovery(options: Options, id: string): Promise<RecoveryResult> {
  const request = options.fetchImpl ?? fetch;
  try {
    const response = await request(address(options.url, id), { method: 'DELETE' });
    return response.ok || response.status === 404 ? 'ok' : 'error';
  } catch (error) {
    return failed(error);
  }
}
