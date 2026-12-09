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
import { open, seal } from './crypto';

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
  readLocal: () => Promise<Backup>;
  writeLocal: (merged: Backup) => Promise<void>;
  parse: (text: string) => Backup | undefined;
}

export type SyncResult = 'unchanged' | 'pushed' | 'pulled' | 'merged' | 'created' | 'exists' | 'offline' | 'none' | 'error';

interface Remote {
  version: string;
  blob: string;
}

const MAX_BYTES = 5_000_000;

/** Short, secret-free description of what went wrong, so a failure can be told apart from the next one. */
export const describeError = (error: unknown): string => (error instanceof Error ? `${error.name}: ${error.message}`.slice(0, 120) : 'unknown');

export async function runSync(deps: SyncDeps, mode: 'sync' | 'login' | 'create' = 'sync'): Promise<{ result: SyncResult; state: SyncState; detail?: string }> {
  const request = deps.fetchImpl ?? fetch;
  const base = `${deps.url.replace(/\/+$/, '')}/v1/${deps.id}`;
  let state = { ...deps.state };

  const get = async (): Promise<Remote | null> => {
    const response = await request(base, { headers: { Accept: 'application/json' } });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`server ${response.status}`);
    return (await response.json()) as Remote;
  };
  const put = async (data: Backup, known: string): Promise<{ version: string } | 'conflict'> => {
    const blob = await seal(deps.key, JSON.stringify(data));
    if (blob.length > MAX_BYTES) throw new Error('too big');
    const response = await request(base, { method: 'PUT', headers: { 'If-Match': known, 'Content-Type': 'text/plain' }, body: blob });
    if (response.status === 409) return 'conflict';
    if (!response.ok) throw new Error(`server ${response.status}`);
    return (await response.json()) as { version: string };
  };

  try {
    for (let attempt = 0; attempt < 4; attempt++) {
      const remote = await get();
      const local = await deps.readLocal();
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
      if (!theirs) return { result: 'error', state, detail: 'server copy unreadable' };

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
      if (!sameData(merged, local)) await deps.writeLocal(merged);
      if (sameData(merged, theirs)) {
        state = { version: remote.version, syncedAt: Date.now() };
        return { result: isBlank(local) ? 'pulled' : 'merged', state };
      }
      const done = await put(merged, remote.version);
      if (done === 'conflict') continue;
      state = { version: done.version, syncedAt: Date.now() };
      return { result: 'merged', state };
    }
    return { result: 'error', state, detail: 'too many conflicts' };
  } catch (error) {
    // A failed request is "no connection" for the user, a bad blob is a real error.
    const offline = error instanceof TypeError || (typeof navigator !== 'undefined' && navigator.onLine === false);
    return { result: offline ? 'offline' : 'error', state, detail: describeError(error) };
  }
}
