/**
 * The sync round trip between this phone and the server copy. No browser objects here, everything it needs is
 * passed in, so `npm run simulate` can run it against a fake server.
 *
 * Server protocol (server/worker.js):
 *   GET  {url}/v1/{id}   -> 404 when nothing is stored, otherwise { version, updatedAt, blob }
 *   PUT  {url}/v1/{id}   header If-Match: <version the client knows, "0" for none>, body: the encrypted blob as text
 *                        -> { version }, or 409 { version } when somebody else wrote in between
 */
import type { Backup } from '../domain/backup';
import { isBlank, mergeBackups, sameData } from '../domain/sync';
import { SyncFailure, describeError, isConnectionReason, reasonOf, step, type FailReason } from './account-failure';
import { cryptoProblem, open, seal } from './crypto';
import { call, entryUrl, isEmptyEntry, readObject, statusFailure } from './sync-http';

export { describeError } from './account-failure';

export interface SyncState {
  /** Version token of the server copy this phone last saw ("0" when it has seen none). */
  version: string;
  syncedAt?: number;
}

export interface SyncDeps {
  url: string;
  id: string;
  key: CryptoKey;
  state: SyncState;
  /** True when the data changed since the last successful round trip. */
  dirty: boolean;
  fetchImpl?: typeof fetch;
  /** Time limit of one request, for tests. */
  timeoutMs?: number;
  readLocal: () => Promise<Backup>;
  writeLocal: (merged: Backup) => Promise<void>;
  parse: (text: string) => Backup | undefined;
}

export type SyncResult = 'unchanged' | 'pushed' | 'pulled' | 'merged' | 'created' | 'exists' | 'offline' | 'none' | 'error';

export interface SyncOutcome {
  result: SyncResult;
  state: SyncState;
  /** Technical note for 'offline' and 'error' (no secrets). */
  detail?: string;
  /** Why it failed, for 'offline' and 'error'. */
  reason?: FailReason;
}

interface Remote {
  version: string;
  blob: string;
}

const MAX_BYTES = 5_000_000;

export async function runSync(deps: SyncDeps, mode: 'sync' | 'login' | 'create' = 'sync'): Promise<SyncOutcome> {
  let state = { ...deps.state };
  const http = { fetchImpl: deps.fetchImpl, timeoutMs: deps.timeoutMs };

  try {
    // Checked before anything is sent: without Web Crypto nothing can be encrypted, and the reason is clear.
    if (cryptoProblem()) throw new SyncFailure('insecure', 'no crypto.subtle');
    const base = entryUrl(deps.url, deps.id);

    const get = async (): Promise<Remote | null> => {
      const response = await call(base, { headers: { Accept: 'application/json' } }, http);
      if (response.status === 404) {
        if (await isEmptyEntry(response)) return null;
        throw new SyncFailure('answer', 'status 404, no sync server');
      }
      if (!response.ok) throw statusFailure(response);
      const body = await readObject(response);
      if (typeof body.blob !== 'string' || !body.blob) throw new SyncFailure('answer', 'no blob');
      return { version: String(body.version ?? 'legacy'), blob: body.blob };
    };
    const put = async (data: Backup, known: string): Promise<{ version: string } | 'conflict'> => {
      const text = await step('local', () => JSON.stringify(data));
      const blob = await seal(deps.key, text);
      if (blob.length > MAX_BYTES) throw new SyncFailure('tooBig', `${blob.length} bytes`);
      const response = await call(base, { method: 'PUT', headers: { 'If-Match': known, 'Content-Type': 'text/plain' }, body: blob }, http);
      if (response.status === 409) return 'conflict';
      if (!response.ok) throw statusFailure(response);
      const body = await readObject(response);
      if (typeof body.version !== 'string' || !body.version) throw new SyncFailure('answer', 'no version');
      return { version: body.version };
    };

    for (let attempt = 0; attempt < 4; attempt++) {
      const remote = await get();
      const local = await step('local', () => deps.readLocal());
      if (!remote) {
        // Logging in to something that does not exist is an error, saving for the first time is not.
        if (mode === 'login') return { result: 'none', state };
        const done = await put(local, '0');
        if (done === 'conflict') continue;
        state = { version: done.version, syncedAt: Date.now() };
        return { result: 'created', state };
      }
      // Creating an account that is already there is not a creation: the person should log in instead.
      if (mode === 'create') return { result: 'exists', state };
      const theirs = deps.parse(await open(deps.key, remote.blob));
      if (!theirs) throw new SyncFailure('unreadable', 'server copy unreadable');

      if (remote.version === state.version && mode === 'sync') {
        if (!deps.dirty) return { result: 'unchanged', state: { ...state, syncedAt: Date.now() } };
        if (sameData(local, theirs)) return { result: 'unchanged', state: { ...state, syncedAt: Date.now() } };
        const done = await put(local, remote.version);
        if (done === 'conflict') continue;
        state = { version: done.version, syncedAt: Date.now() };
        return { result: 'pushed', state };
      }

      // The server copy is newer (or this is a fresh login): combine both, keep everything.
      const merged = mergeBackups(local, theirs);
      if (!sameData(merged, local)) await step('storage', () => deps.writeLocal(merged));
      if (sameData(merged, theirs)) {
        state = { version: remote.version, syncedAt: Date.now() };
        return { result: isBlank(local) ? 'pulled' : 'merged', state };
      }
      const done = await put(merged, remote.version);
      if (done === 'conflict') continue;
      state = { version: done.version, syncedAt: Date.now() };
      return { result: 'merged', state };
    }
    throw new SyncFailure('conflict', 'too many conflicts');
  } catch (error) {
    const reason = reasonOf(error);
    // "No connection" is retried quietly later, everything else is a real error.
    return { result: isConnectionReason(reason) ? 'offline' : 'error', state, detail: describeError(error), reason };
  }
}
