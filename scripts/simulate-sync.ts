/** Checks the account: keys, encryption and the sync round trip against a fake server. Run: npm run simulate:sync */
import { emptyTables, type Backup } from '../src/domain/backup';
import { isBlank, mergeBackups, sameData } from '../src/domain/sync';
import { codeStrength, deriveIdentity, open, seal, suggestCode } from '../src/services/crypto';
import { runSync, type SyncResult, type SyncState } from '../src/services/sync-engine';
import { deleteRecovery, isRecoveryKey, newRecoveryKey, normalizeRecoveryKey, readRecovery, recoveryIdentity, storeRecovery } from '../src/services/recovery';

let failed = 0;
const check = (name: string, ok: boolean, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? `  (${detail})` : ''}`);
};

// A fake server with the same rules as server/worker.js
function fakeServer() {
  const store = new Map<string, { value: string; version: string }>();
  let counter = 0;
  let failNext = 0;
  const impl = (async (url: string, init: RequestInit = {}) => {
    if (failNext > 0) {
      failNext--;
      throw new TypeError('offline');
    }
    const id = /\/v1\/([0-9a-f]{64})$/.exec(url)?.[1];
    if (!id) return new Response('{}', { status: 404 });
    const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
    if (!init.method || init.method === 'GET') {
      const row = store.get(id);
      return row ? json({ version: row.version, updatedAt: 1, blob: row.value }) : json({ error: 'none' }, 404);
    }
    if (init.method === 'DELETE') {
      store.delete(id);
      return json({ deleted: true });
    }
    const expected = (init.headers as Record<string, string>)['If-Match'] ?? '0';
    const current = store.get(id)?.version ?? '0';
    if (expected !== current) return json({ error: 'conflict', version: current }, 409);
    const version = `t${++counter}`;
    store.set(id, { value: String(init.body), version });
    return json({ version });
  }) as unknown as typeof fetch;
  return { store, impl, failNext: (n: number) => (failNext = n) };
}

const row = (id: string, at: number, extra: Record<string, unknown> = {}) => ({ id, createdAt: at, updatedAt: at, ...extra });
function backup(rows: { sets?: unknown[]; onboarded?: boolean; name?: string }): Backup {
  const tables = emptyTables();
  tables.profile = [{ ...row('me', 1), name: rows.name ?? 'Philipp', onboardedAt: rows.onboarded === false ? undefined : 5 } as never];
  tables.sets = (rows.sets ?? []) as never;
  return { app: 'stahlkoerper', schema: 1, createdAt: 1, tables, flags: {} };
}
const parse = (text: string) => JSON.parse(text) as Backup;

class Device {
  state: SyncState = { version: '0' };
  dirty = true;
  constructor(public data: Backup, private server: ReturnType<typeof fakeServer>, public id: string, public key: CryptoKey) {}
  sync(mode: 'sync' | 'login' | 'create' = 'sync'): Promise<SyncResult> {
    return runSync(
      {
        url: 'https://sync.test',
        id: this.id,
        key: this.key,
        state: this.state,
        dirty: this.dirty,
        fetchImpl: this.server.impl,
        readLocal: async () => this.data,
        writeLocal: async (merged) => void (this.data = merged),
        parse,
      },
      mode,
    ).then(({ result, state }) => {
      if (['unchanged', 'pushed', 'pulled', 'merged', 'created'].includes(result)) {
        this.state = state;
        this.dirty = false;
      }
      return result;
    });
  }
}

const ITER = 2000; // fast for the check, the app uses 310 000
const a1 = await deriveIdentity('Philipp  M', 'Gym-App-Stahl-42', ITER);
const a2 = await deriveIdentity('philipp m', ' gym-app-stahl-42', ITER);
const b = await deriveIdentity('philipp m', 'Gym-App-Stahl-43', ITER);
const c = await deriveIdentity('anna', 'Gym-App-Stahl-42', ITER);
check('same name and code on two phones give the same address', a1.id === a2.id && /^[0-9a-f]{64}$/.test(a1.id));
check('other code or other name give another address', a1.id !== b.id && a1.id !== c.id);

const sealed = await seal(a1.key, JSON.stringify({ hello: 'wörld'.repeat(50) }));
check('seal and open round trip', JSON.parse(await open(a2.key, sealed)).hello.startsWith('wörld'));
check('sealed text hides the content', !Buffer.from(sealed, 'base64').toString('latin1').includes('wörld'));
let wrong = false;
try {
  await open(b.key, sealed);
} catch {
  wrong = true;
}
check('wrong code cannot open the data', wrong);
let tampered = false;
try {
  const bytes = Buffer.from(sealed, 'base64');
  bytes[bytes.length - 3]! ^= 1;
  await open(a1.key, bytes.toString('base64'));
} catch {
  tampered = true;
}
check('changed data is detected', tampered);
check('suggested code has 3 words and a number', /^[A-Za-zäöü]+-[A-Za-z]+-[A-Za-z]+-\d{3}$/.test(suggestCode()));
check('code strength', codeStrength('abc') === 0 && codeStrength('Gym-App-42') === 1 && codeStrength('Adler-Stahl-Wolf-421') === 2);

// Round trips
const server = fakeServer();
const phone = new Device(backup({ sets: [row('s1', 10), row('s2', 20)], name: 'Philipp' }), server, a1.id, a1.key);
check('login to nothing says none', (await phone.sync('login')) === 'none');
check('create saves the first copy', (await phone.sync('create')) === 'created' && server.store.size === 1);
check('stored copy is not readable', ![...server.store.values()][0]!.value.includes('Philipp'));
check('creating the same account again says exists', (await new Device(backup({ onboarded: false }), server, a2.id, a2.key).sync('create')) === 'exists');

const tablet = new Device(backup({ onboarded: false }), server, a2.id, a2.key);
check('blank device is blank', isBlank(tablet.data));
check('login on a blank device pulls everything', (await tablet.sync('login')) === 'pulled' && tablet.data.tables.sets.length === 2 && tablet.data.tables.profile[0]!.onboardedAt === 5);

check('nothing changed: unchanged', (await phone.sync()) === 'unchanged');
phone.data = backup({ sets: [row('s1', 10), row('s2', 20), row('s3', 30)] });
phone.dirty = true;
check('new set on the phone is pushed', (await phone.sync()) === 'pushed');
{ const r = await tablet.sync(); check('tablet picks it up', r !== 'error' && tablet.data.tables.sets.length === 3, r + ' srv' + [...server.store.values()][0]!.version); }

// Both change at once
phone.data = backup({ sets: [...phone.data.tables.sets, row('p4', 40)] });
phone.dirty = true;
tablet.data = backup({ sets: [...tablet.data.tables.sets, row('t4', 41)] });
tablet.dirty = true;
{ const r = await phone.sync(); check('phone pushes', r === 'pushed', r + ' v' + phone.state.version + ' srv' + [...server.store.values()][0]!.version); }
check('tablet merges both', (await tablet.sync()) === 'merged' && tablet.data.tables.sets.length === 5);
check('phone sees the merge', (await phone.sync()) !== 'error' && phone.data.tables.sets.length === 5);
check('both copies are the same now', sameData(phone.data, tablet.data) && (await tablet.sync()) === 'unchanged');

// The newer row wins
phone.data = backup({ sets: phone.data.tables.sets.map((s) => (s.id === 's1' ? { ...s, updatedAt: 100, reps: 99 } : s)) });
phone.dirty = true;
await phone.sync();
await tablet.sync();
check('the newer version of a row wins', (tablet.data.tables.sets.find((s) => s.id === 's1') as unknown as { reps: number }).reps === 99);

// Conflict: another device writes between the read and the write
const racing = fakeServer();
const first = new Device(backup({ sets: [row('x1', 1)] }), racing, a1.id, a1.key);
await first.sync('create');
const second = new Device(backup({ onboarded: false }), racing, a1.id, a1.key);
await second.sync('login');
first.data = backup({ sets: [row('x1', 1), row('x2', 2)] });
first.dirty = true;
const realImpl = racing.impl;
let sneaked = false;
racing.impl = (async (url: string, init?: RequestInit) => {
  if (init?.method === 'PUT' && !sneaked) {
    sneaked = true;
    second.data = backup({ sets: [row('x1', 1), row('x3', 3)] });
    second.dirty = true;
    racing.impl = realImpl;
    await second.sync();
  }
  return realImpl(url, init);
}) as typeof fetch;
const retried = await first.sync();
check('a conflicting write is retried and merged', retried === 'merged' && first.data.tables.sets.length === 3, retried);

// Offline
const offline = fakeServer();
const lonely = new Device(backup({ sets: [row('o1', 1)] }), offline, c.id, c.key);
offline.failNext(1);
check('no connection is reported as offline', (await lonely.sync('create')) === 'offline');
check('and the next try works', (await lonely.sync('create')) === 'created');

// Merging identical copies changes nothing
const x = backup({ sets: [row('m1', 1)] });
check('merging identical copies changes nothing', sameData(mergeBackups(x, structuredClone(x)), x));

// Recovery key
{
  const key = newRecoveryKey();
  check('recovery key has 6 groups of 4', /^([0-9A-HJKMNP-TV-Z]{4}-){5}[0-9A-HJKMNP-TV-Z]{4}$/.test(key), key);
  check('two keys differ', key !== newRecoveryKey());
  check('typing habits are forgiven', normalizeRecoveryKey(key.toLowerCase().replaceAll('-', ' ')) === normalizeRecoveryKey(key) && isRecoveryKey(key));
  check('wrong length is not a key', !isRecoveryKey('ABCD-EFGH') && !isRecoveryKey(''));
  check('O and 0, I and L and 1 are the same', normalizeRecoveryKey('0O1IL') === '00111');

  const srv = fakeServer();
  const opts = { url: 'https://sync.test', fetchImpl: srv.impl };
  const identity = await recoveryIdentity(key);
  check('store note', (await storeRecovery(opts, identity, { name: 'Philipp', code: 'Gym-App-42' })) === 'ok' && srv.store.size === 1);
  check('note is not readable on the server', ![...srv.store.values()][0]!.value.includes('Gym'));
  const read = await readRecovery(opts, await recoveryIdentity(key.toLowerCase()));
  check('key (typed in lower case) gives name and code back', read.result === 'ok' && read.note.name === 'Philipp' && read.note.code === 'Gym-App-42');
  const other = await readRecovery(opts, await recoveryIdentity(newRecoveryKey()));
  check('another key finds nothing', other.result === 'none');
  check('delete removes the note', (await deleteRecovery(opts, identity.id)) === 'ok' && srv.store.size === 0);
  check('old key finds nothing after the replacement', (await readRecovery(opts, identity)).result === 'none');
  srv.failNext(1);
  check('no connection while reading is reported as offline', (await readRecovery(opts, identity)).result === 'offline');
}

console.log(failed ? `\n${failed} FAILED` : '\nall sync checks passed');
process.exit(failed ? 1 : 0);
