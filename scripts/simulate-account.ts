/**
 * Plays "create an account" and "log in" against a fake server in broken surroundings, the way an older iPhone
 * or a strange network behaves: no CompressionStream, no Web Crypto, no AbortController, a server address without
 * https, a web page answering instead of the server, a request that never comes back.
 * Run: npm run simulate:account
 */
import { gzipSync, deflateRawSync, constants } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { compareVersions, isNewVersion, versionsSince } from '../src/app/versions';
import { versions } from '../src/i18n/versionen.de';
import { emptyTables, type Backup } from '../src/domain/backup';
import { accountErrors } from '../src/i18n/account-errors.de';
import { SyncFailure, describeError, type FailReason } from '../src/services/account-failure';
import { FORMAT_GZIP, FORMAT_PLAIN, cryptoProblem, deriveIdentity, deriveSecrets, fromBase64, importDataKey, open, seal, toBase64 } from '../src/services/crypto';
import { gunzip, inflate } from '../src/services/inflate';
import { newRecoveryKey, readRecovery, recoveryIdentity, storeRecovery } from '../src/services/recovery';
import { runSync, type SyncOutcome, type SyncState } from '../src/services/sync-engine';
import { call, entryUrl, normalizeServerUrl } from '../src/services/sync-http';

let failed = 0;
const check = (name: string, ok: boolean, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? `  (${detail})` : ''}`);
};
const reasonThrown = async (run: () => unknown): Promise<FailReason | 'none' | 'other'> => {
  try {
    await run();
    return 'none';
  } catch (error) {
    return error instanceof SyncFailure ? error.reason : 'other';
  }
};

/** Takes a global away for the time of `run` (the surroundings of an older phone), then puts it back. */
async function without<T>(names: string[], run: () => Promise<T>): Promise<T> {
  const g = globalThis as Record<string, unknown>;
  const kept = names.map((name) => Object.getOwnPropertyDescriptor(globalThis, name));
  for (const name of names) Object.defineProperty(globalThis, name, { value: undefined, configurable: true, writable: true });
  try {
    return await run();
  } finally {
    names.forEach((name, i) => {
      if (kept[i]) Object.defineProperty(globalThis, name, kept[i]!);
      else delete g[name];
    });
  }
}
async function withGlobal<T>(name: string, value: unknown, run: () => Promise<T>): Promise<T> {
  const kept = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  try {
    return await run();
  } finally {
    if (kept) Object.defineProperty(globalThis, name, kept);
    else delete (globalThis as Record<string, unknown>)[name];
  }
}

// ---- A fake server with the rules of server/worker.js, that also notes what arrived ----
interface Hit {
  method: string;
  url: string;
  headers: Record<string, string>;
}
function fakeServer() {
  const store = new Map<string, { value: string; version: string }>();
  const hits: Hit[] = [];
  let counter = 0;
  const impl = (async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET';
    const headers = (init.headers ?? {}) as Record<string, string>;
    hits.push({ method, url, headers });
    const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
    const id = /^https:\/\/sync\.test\/v1\/([0-9a-f]{64})$/.exec(url)?.[1];
    if (!id) return json({ error: 'not found' }, 404);
    if (method === 'GET') {
      const row = store.get(id);
      return row ? json({ version: row.version, updatedAt: 1, blob: row.value }) : json({ error: 'none' }, 404);
    }
    if (method === 'DELETE') {
      store.delete(id);
      return json({ deleted: true });
    }
    const body = String(init.body);
    if (!/^[A-Za-z0-9+/=]+$/.test(body)) return json({ error: 'bad body' }, 400);
    const expected = headers['If-Match'] ?? '0';
    const current = store.get(id)?.version ?? '0';
    if (expected !== current) return json({ error: 'conflict', version: current }, 409);
    const version = `t${++counter}`;
    store.set(id, { value: body, version });
    return json({ version });
  }) as unknown as typeof fetch;
  return { store, hits, impl };
}

function backup(sets = 3): Backup {
  const tables = emptyTables();
  tables.profile = [{ id: 'me', createdAt: 1, updatedAt: 1, name: 'Testperson', onboardedAt: 5 } as never];
  tables.sets = Array.from({ length: sets }, (_, i) => ({ id: `s${i}`, createdAt: 10 + i, updatedAt: 10 + i, day: '2026-01-01', exerciseId: 'pushup', reps: 10 + i, source: 'manual' })) as never;
  return { app: 'stahlkoerper', schema: 1, createdAt: 1, tables, flags: {} };
}
const parse = (text: string) => JSON.parse(text) as Backup;

interface Phone {
  data: Backup;
  state: SyncState;
  wrote: number;
}
const phone = (data = backup()): Phone => ({ data, state: { version: '0' }, wrote: 0 });

async function enter(
  mode: 'create' | 'login' | 'sync',
  who: { id: string; key: CryptoKey },
  device: Phone,
  options: { url?: string; fetchImpl: typeof fetch; timeoutMs?: number; readLocal?: () => Promise<Backup> },
): Promise<SyncOutcome> {
  const outcome = await runSync(
    {
      url: options.url ?? 'https://sync.test',
      id: who.id,
      key: who.key,
      state: device.state,
      dirty: true,
      fetchImpl: options.fetchImpl,
      timeoutMs: options.timeoutMs,
      readLocal: options.readLocal ?? (async () => device.data),
      writeLocal: async (merged) => {
        device.data = merged;
        device.wrote++;
      },
      parse,
    },
    mode,
  );
  if (!outcome.reason) device.state = outcome.state;
  return outcome;
}

const ITER = 1000;
const NO_STREAMS = ['CompressionStream', 'DecompressionStream'];

// ---- 1. Server address ----
check('address: built-in one stays', normalizeServerUrl('https://stahlkoerper-sync.stahlkoerper.workers.dev') === 'https://stahlkoerper-sync.stahlkoerper.workers.dev');
check('address: missing https:// is added', normalizeServerUrl('sync.example.workers.dev') === 'https://sync.example.workers.dev');
check('address: http becomes https', normalizeServerUrl('http://sync.example.workers.dev/') === 'https://sync.example.workers.dev');
check('address: slashes and spaces go', normalizeServerUrl('  https://sync.example.workers.dev///  ') === 'https://sync.example.workers.dev');
check('address: // in front', normalizeServerUrl('//sync.example.workers.dev') === 'https://sync.example.workers.dev');
check('address: localhost may stay http', normalizeServerUrl('http://localhost:8787') === 'http://localhost:8787');
check('address: a path is kept', normalizeServerUrl('https://example.org/sync/') === 'https://example.org/sync');
check('address: empty is refused', (await reasonThrown(() => normalizeServerUrl('   '))) === 'address');
check('address: a word is refused', (await reasonThrown(() => normalizeServerUrl('server'))) === 'address');
check('address: other schemes are refused', (await reasonThrown(() => normalizeServerUrl('ftp://sync.example.org'))) === 'address' && (await reasonThrown(() => normalizeServerUrl('javascript://x.y'))) === 'address');
check('address: an entry needs a real id', (await reasonThrown(() => entryUrl('https://sync.test', '../evil'))) === 'crypto' && entryUrl('sync.test/', 'a'.repeat(64)) === `https://sync.test/v1/${'a'.repeat(64)}`);

// ---- 2. Base64 of big buffers ----
const big = new Uint8Array(1_300_003);
for (let i = 0; i < big.length; i++) big[i] = (i * 31 + (i >> 8)) & 255;
const bigText = toBase64(big);
const bigBack = fromBase64(bigText);
check('base64: 1.3 MB round trip, same as Node', bigBack.length === big.length && bigBack.every((b, i) => b === big[i]) && bigText === Buffer.from(big).toString('base64'));
check('base64: empty', toBase64(new Uint8Array(0)) === '' && fromBase64('').length === 0);

// ---- 3. The script gunzip against Node's zlib ----
const encoder = new TextEncoder();
const sample = encoder.encode(JSON.stringify(backup(400)));
const noise = new Uint8Array(70_000);
for (let i = 0; i < noise.length; i++) noise[i] = Math.floor(Math.random() * 256);
const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => v === b[i]);
check('gunzip: JSON, dynamic codes', same(gunzip(gzipSync(sample)), sample), `${gzipSync(sample).length} -> ${sample.length} bytes`);
check('gunzip: fixed codes', same(inflate(deflateRawSync(sample, { strategy: constants.Z_FIXED })), sample));
check('gunzip: stored blocks (noise, level 0)', same(gunzip(gzipSync(noise, { level: 0 })), noise) && same(gunzip(gzipSync(noise)), noise));
check('gunzip: empty and tiny', gunzip(gzipSync(new Uint8Array(0))).length === 0 && same(gunzip(gzipSync(encoder.encode('a'))), encoder.encode('a')));
const long = encoder.encode('Stahl '.repeat(200_000));
check('gunzip: long runs (overlapping copies)', same(gunzip(gzipSync(long)), long));
const cut = gzipSync(sample).subarray(0, 200);
check('gunzip: damaged data throws', (await reasonThrown(() => gunzip(cut))) === 'other' && (await reasonThrown(() => gunzip(sample))) === 'other');
const stream = new CompressionStream('gzip');
void (async () => {
  const w = stream.writable.getWriter();
  await w.write(sample);
  await w.close();
})();
const fromStream = new Uint8Array(await new Response(stream.readable).arrayBuffer());
check('gunzip: reads what CompressionStream writes', same(gunzip(fromStream), sample));

// ---- 4. Keys and sealing, with and without CompressionStream ----
const who = await deriveIdentity('Testperson', 'Hammer-Wolf-Eisen-123', ITER);
const secrets = await deriveSecrets(' testperson ', 'hammer-wolf-eisen-123', ITER);
check('keys: same on every phone, raw key gives the same key', secrets.id === who.id && secrets.keyBytes.length === 32);
const text = JSON.stringify(backup(200));
const packed = await seal(who.key, text);
check('seal: packed with gzip when the browser can', fromBase64(packed)[0] === FORMAT_GZIP && (await open(who.key, packed)) === text, `${packed.length} characters`);
const plain = await without(NO_STREAMS, () => seal(who.key, text));
check('seal: without CompressionStream it stays unpacked', fromBase64(plain)[0] === FORMAT_PLAIN && plain.length > packed.length, `${plain.length} characters`);
check('open: new phone reads what an old phone saved', (await open(who.key, plain)) === text);
check('open: old phone reads what a new phone saved (script gunzip)', (await without(NO_STREAMS, () => open(who.key, packed))) === text);
check('open: old phone reads its own', (await without(NO_STREAMS, () => open(who.key, plain))) === text);
const rawKey = await importDataKey(secrets.keyBytes);
check('open: a key stored as plain bytes opens the same data', (await open(rawKey, packed)) === text);
const brokenStream = class {
  constructor() {
    throw new Error('not here');
  }
};
const viaBroken = await withGlobal('CompressionStream', brokenStream, () => seal(who.key, text));
check('seal: a CompressionStream that throws falls back to unpacked', fromBase64(viaBroken)[0] === FORMAT_PLAIN && (await open(who.key, viaBroken)) === text);
const viaBrokenOpen = await withGlobal('DecompressionStream', brokenStream, () => open(who.key, packed));
check('open: a DecompressionStream that throws falls back to the script', viaBrokenOpen === text);
const other = await deriveIdentity('Testperson', 'anderer-code-999', ITER);
check('open: wrong key is "unreadable"', (await reasonThrown(() => open(other.key, packed))) === 'unreadable');
check('open: rubbish is "unreadable"', (await reasonThrown(() => open(who.key, '%%%'))) === 'unreadable' && (await reasonThrown(() => open(who.key, 'AAAA'))) === 'unreadable');
const strange = fromBase64(packed);
strange[0] = 7;
check('open: unknown format byte is "unreadable"', (await reasonThrown(() => open(who.key, toBase64(strange)))) === 'unreadable');

// ---- 5. Create and log in on a normal phone ----
{
  const server = fakeServer();
  const a = phone();
  const created = await enter('create', who, a, { fetchImpl: server.impl });
  check('create: works', created.result === 'created' && server.store.size === 1, server.hits.map((h) => h.method).join(' '));
  const put = server.hits.find((h) => h.method === 'PUT');
  const allowed = ['content-type', 'if-match', 'accept'];
  check(
    'create: only headers the server allows (CORS)',
    server.hits.every((h) => Object.keys(h.headers).every((k) => allowed.includes(k.toLowerCase()))) && put?.headers['Content-Type'] === 'text/plain' && put.headers['If-Match'] === '0',
  );
  check('create: a second time says "exists"', (await enter('create', who, phone(), { fetchImpl: server.impl })).result === 'exists');
  const b = phone(backup(0));
  const login = await enter('login', who, b, { fetchImpl: server.impl });
  check('login: second phone gets the data', (login.result === 'pulled' || login.result === 'merged') && b.data.tables.sets.length === 3, login.result);
  check('login: unknown account says "none"', (await enter('login', other, phone(), { fetchImpl: server.impl })).result === 'none');
}

// ---- 6. The same on a phone without CompressionStream, and mixed with a new phone ----
{
  const server = fakeServer();
  const oldPhone = phone();
  const created = await without(NO_STREAMS, () => enter('create', who, oldPhone, { fetchImpl: server.impl }));
  const stored = [...server.store.values()][0]?.value ?? '';
  check('old iPhone: create works without CompressionStream', created.result === 'created' && fromBase64(stored)[0] === FORMAT_PLAIN);
  const newPhone = phone(backup(0));
  const login = await enter('login', who, newPhone, { fetchImpl: server.impl });
  check('old iPhone: a new phone logs in to that account', (login.result === 'pulled' || login.result === 'merged') && newPhone.data.tables.sets.length === 3, login.result);
  newPhone.data.tables.sets.push({ id: 'extra', createdAt: 99, updatedAt: 99, day: '2026-01-02', exerciseId: 'pushup', reps: 42, source: 'manual' } as never);
  const pushed = await enter('sync', who, newPhone, { fetchImpl: server.impl });
  check('old iPhone: the new phone saves packed', pushed.result === 'pushed' && fromBase64([...server.store.values()][0]!.value)[0] === FORMAT_GZIP, pushed.result);
  const back = await without(NO_STREAMS, () => enter('sync', who, oldPhone, { fetchImpl: server.impl }));
  check('old iPhone: reads the packed copy and gets the new set', back.result === 'merged' && oldPhone.data.tables.sets.length === 4, `${back.result} ${back.detail ?? ''}`);
}

// ---- 7. Broken surroundings: every one gets its own reason, and nothing hangs ----
{
  const server = fakeServer();
  const noCrypto = await withGlobal('crypto', {}, async () => ({
    problem: cryptoProblem(),
    derive: await reasonThrown(() => deriveIdentity('a', 'b', ITER)),
    sync: await enter('create', who, phone(), { fetchImpl: server.impl }),
    key: await reasonThrown(() => newRecoveryKey()),
  }));
  check('no Web Crypto: reason "insecure", nothing is sent', noCrypto.problem === 'insecure' && noCrypto.derive === 'insecure' && noCrypto.sync.reason === 'insecure' && noCrypto.sync.result === 'error' && noCrypto.key === 'insecure' && server.hits.length === 0);
  const noCryptoAtAll = await without(['crypto'], () => reasonThrown(() => deriveIdentity('a', 'b', ITER)));
  check('no crypto object at all: reason "insecure"', noCryptoAtAll === 'insecure');

  const noScheme = await enter('create', who, phone(), { url: 'sync.test/', fetchImpl: server.impl });
  check('address without https: is repaired and reaches the server', noScheme.result === 'created' && server.hits.every((h) => h.url.startsWith('https://sync.test/v1/')));
  const badAddress = await enter('create', other, phone(), { url: 'kein server', fetchImpl: server.impl });
  check('address that is none: reason "address"', badAddress.reason === 'address' && badAddress.result === 'error');
  const emptyAddress = await enter('create', other, phone(), { url: '', fetchImpl: server.impl });
  check('empty address: reason "address"', emptyAddress.reason === 'address');

  const thrower = (async () => {
    throw new TypeError('Load failed');
  }) as unknown as typeof fetch;
  const blocked = await enter('create', other, phone(), { fetchImpl: thrower });
  check('request blocked while online: "unreachable", counts as no connection', blocked.reason === 'unreachable' && blocked.result === 'offline', blocked.detail);
  const offline = await withGlobal('navigator', { onLine: false }, () => enter('create', other, phone(), { fetchImpl: thrower }));
  check('phone offline: reason "offline"', offline.reason === 'offline' && offline.result === 'offline');

  const never = (() => new Promise<Response>(() => undefined)) as unknown as typeof fetch;
  const started = Date.now();
  const slow = await enter('create', other, phone(), { fetchImpl: never, timeoutMs: 60 });
  check('server never answers: "timeout" instead of waiting forever', slow.reason === 'timeout' && slow.result === 'offline' && Date.now() - started < 2000, `${Date.now() - started} ms`);
  const slowNoAbort = await without(['AbortController'], () => enter('create', other, phone(), { fetchImpl: never, timeoutMs: 60 }));
  check('the same without AbortController', slowNoAbort.reason === 'timeout');
  let aborted = false;
  const abortable = ((_: string, init: RequestInit) =>
    new Promise<Response>((_resolve, reject) => init.signal?.addEventListener('abort', () => ((aborted = true), reject(new DOMException('aborted', 'AbortError')))))) as unknown as typeof fetch;
  const cancelled = await enter('create', other, phone(), { fetchImpl: abortable, timeoutMs: 60 });
  check('a timed out request is really cancelled', cancelled.reason === 'timeout' && aborted);

  const page = (status: number) => (async () => new Response('<!doctype html><title>Seite</title>', { status, headers: { 'Content-Type': 'text/html' } })) as unknown as typeof fetch;
  const webPage404 = await enter('create', other, phone(), { fetchImpl: page(404) });
  check('a web page answers 404 (wrong address): "answer", not "create it"', webPage404.reason === 'answer' && webPage404.result === 'error', webPage404.detail);
  const portal = await enter('login', other, phone(), { fetchImpl: page(200) });
  check('a WLAN login page answers 200: "answer"', portal.reason === 'answer');
  const status = async (code: number) => (await enter('create', other, phone(), { fetchImpl: (async () => new Response('{"error":"x"}', { status: code })) as unknown as typeof fetch })).reason;
  check('status 403 is "origin", 500 is "server", 413 is "tooBig"', (await status(403)) === 'origin' && (await status(500)) === 'server' && (await status(413)) === 'tooBig' && (await status(503)) === 'server');
  let step405 = 0;
  const pages = (async () => (step405++ === 0 ? new Response('{"error":"none"}', { status: 404 }) : new Response('', { status: 405 }))) as unknown as typeof fetch;
  check('PUT refused with 405 (a plain web server): "answer"', (await enter('create', other, phone(), { fetchImpl: pages })).reason === 'answer');
  const noVersion = (async (_: string, init: RequestInit = {}) => (init.method === 'PUT' ? new Response('{}', { status: 200 }) : new Response('{"error":"none"}', { status: 404 }))) as unknown as typeof fetch;
  check('PUT answered without a version: "answer"', (await enter('create', other, phone(), { fetchImpl: noVersion })).reason === 'answer');

  const hitsBefore = server.hits.length;
  const localBroken = await enter('create', other, phone(), {
    fetchImpl: server.impl,
    readLocal: async () => {
      throw new DOMException('The database connection is closing', 'InvalidStateError');
    },
  });
  check('local database cannot be read: "local", nothing is written to the server', localBroken.reason === 'local' && !server.hits.slice(hitsBefore).some((h) => h.method === 'PUT'), localBroken.detail);
  const cyclic = backup();
  (cyclic.flags as Record<string, unknown>).self = cyclic;
  check('data that cannot be turned into text: "local"', (await enter('create', other, phone(cyclic), { fetchImpl: server.impl })).reason === 'local');

  // A copy on the server that this key cannot open.
  const foreign = fakeServer();
  foreign.store.set(who.id, { value: await seal(other.key, text), version: 't9' });
  const wrong = await enter('login', who, phone(), { fetchImpl: foreign.impl });
  check('server copy cannot be opened: "unreadable"', wrong.reason === 'unreadable' && wrong.result === 'error');

  const noFetch = await without(['fetch'], () => reasonThrown(() => call('https://sync.test/v1/x', {})));
  check('no fetch at all: "unreachable"', noFetch === 'unreachable');
}

// ---- 8. Recovery key in the same surroundings ----
{
  const server = fakeServer();
  const key = newRecoveryKey();
  const identity = await recoveryIdentity(key);
  const noteIn = { name: 'Testperson', code: 'Hammer-Wolf-Eisen-123' };
  const stored = await without(NO_STREAMS, () => storeRecovery({ url: 'sync.test', fetchImpl: server.impl }, identity, noteIn));
  const read = await readRecovery({ url: 'https://sync.test/', fetchImpl: server.impl }, identity);
  check('recovery: stored on an old phone, read on a new one', stored === 'ok' && read.result === 'ok' && read.note.code === noteIn.code);
  const reasons: string[] = [];
  const failedRead = await readRecovery(
    { url: 'https://sync.test', fetchImpl: (async () => new Response('<html>', { status: 404 })) as unknown as typeof fetch, onFailure: (e) => reasons.push(describeError(e)) },
    identity,
  );
  check('recovery: a web page instead of the server is an error with a reason, not "no such key"', failedRead.result === 'error' && reasons[0]?.startsWith('answer') === true, reasons[0]);
  const unknown = await readRecovery({ url: 'https://sync.test', fetchImpl: server.impl }, await recoveryIdentity(newRecoveryKey()));
  check('recovery: unknown key says "none"', unknown.result === 'none');
}

// ---- 9. Every reason has a German text ----
const reasons: FailReason[] = ['insecure', 'crypto', 'address', 'offline', 'unreachable', 'timeout', 'origin', 'server', 'answer', 'unreadable', 'local', 'storage', 'tooBig', 'conflict', 'unknown'];
const texts = new Set(reasons.map((r) => accountErrors.reasons[r]));
check('every reason has its own text', reasons.every((r) => accountErrors.reasons[r].length > 20) && texts.size >= reasons.length - 1);

// ---- 10. The news sheet opens after every update, also a fix, but never for the same or an older version ----
check('news sheet: every newer version opens it', isNewVersion('2.0.0', '2.0.1') && isNewVersion('2.0.1', '2.1.0') && isNewVersion('1.4.0', '2.0.1') && isNewVersion('2.0.9', '2.0.10'));
check('news sheet: same or older version stays quiet', !isNewVersion('2.0.1', '2.0.1') && !isNewVersion('2.1.0', '2.0.1') && !isNewVersion('2.0.10', '2.0.9'));
check('versions compare as numbers', compareVersions('2.0.10', '2.0.9') > 0 && compareVersions('2.0', '2.0.0') === 0 && compareVersions('1.4.0', '2.0.0') < 0);
check('news: only the versions after the seen one, newest first', versionsSince('2.0.0', '2.1.0').map((v) => v.id).join() === '2.1.0,2.0.1');
check('news: a long jump shows only the newest two', versionsSince('1.0.0', '2.1.0').length === 2 && versionsSince('1.0.0', '2.1.0', 99).length >= 8);
check('version overview: the newest entry is the version in package.json (add an entry with every release)', versions[0]?.id === (JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }).version);
check('news: nothing for the same version or a rollback', versionsSince('2.1.0', '2.1.0').length === 0 && versionsSince('2.1.0', '2.0.1').length === 0);

console.log(failed ? `\n${failed} check(s) failed` : '\nAll checks passed');
process.exit(failed ? 1 : 0);
